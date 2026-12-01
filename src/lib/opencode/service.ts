/**
 * Business logic for conversations and agent tasks.
 *
 * The service is the only place that combines OpenCode data with the
 * ownership store, so every authorization decision is made in one spot.
 */

import type {
  ChatMessage,
  ChatStatus,
  ConversationSummary,
  ToolActivity,
} from "@/lib/chat-types";
import { OpenCodeClient } from "./client";
import { getConfig, type OpenCodeConfig } from "./config";
import { resolveAllowedDirectory } from "./directory";
import { AppError, isAppError } from "./errors";
import { getConversationStore, type Conversation, type ConversationStore } from "./store";
import type { ActiveSessions, OpenCodeMessage, OpenCodeSession } from "./types";

const NEW_CONVERSATION_TITLE = "گفتگوی جدید";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Derives a short conversation title from the first prompt. */
export function titleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  return clean.length > 64 ? `${clean.slice(0, 63)}…` : clean;
}

/**
 * Running state comes from `/api/session/active`; the final outcome comes from
 * the session itself. An idle session is NOT treated as a success.
 */
export function deriveStatus(active: boolean, info?: OpenCodeSession): ChatStatus {
  if (active) return "running";
  switch (info?.outcome) {
    case "succeeded":
      return "completed";
    case "failed":
      return "error";
    case "interrupted":
      return "aborted";
    default:
      return "idle";
  }
}

export function toConversationSummary(conversation: Conversation): ConversationSummary {
  return {
    sessionId: conversation.sessionId,
    title: conversation.title,
    directory: conversation.directory,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    status: conversation.lastStatus,
    lastOutcome: conversation.lastOutcome,
    lastError: conversation.lastError,
  };
}

function assistantText(content: unknown[] | undefined): string {
  if (!content) return "";
  return content
    .flatMap((part): string[] => {
      if (!isRecord(part) || part.type !== "text") return [];
      const text = str(part.text);
      return text ? [text] : [];
    })
    .join("\n\n");
}

function assistantTools(content: unknown[] | undefined): ToolActivity[] {
  if (!content) return [];
  return content.flatMap((part): ToolActivity[] => {
    if (!isRecord(part) || part.type !== "tool") return [];
    const id = str(part.id);
    if (!id) return [];
    const state = isRecord(part.state) ? part.state : {};
    const rawStatus = str(state.status) ?? "running";
    const status: ToolActivity["status"] =
      rawStatus === "completed"
        ? "success"
        : rawStatus === "error"
          ? "failed"
          : rawStatus === "streaming"
            ? "started"
            : "running";
    return [
      {
        id,
        ...(str(part.name) ? { name: str(part.name) } : {}),
        status,
        ...(state.input === undefined ? {} : { input: state.input }),
        ...(isRecord(state.error) && str(state.error.message)
          ? { error: str(state.error.message) }
          : {}),
      },
    ];
  });
}

/** Flattens OpenCode messages into the UI's user/assistant view. */
export function mapMessages(list: OpenCodeMessage[]): ChatMessage[] {
  const messages: ChatMessage[] = [];

  for (const message of list) {
    const createdAt = message.time?.created ?? Date.now();

    if (message.type === "user") {
      messages.push({
        id: message.id,
        role: "user",
        text: message.text ?? "",
        tools: [],
        createdAt,
        status: "completed",
      });
      continue;
    }

    if (message.type !== "assistant") continue;

    const tools = assistantTools(message.content);
    const text = assistantText(message.content);
    const completed = message.time?.completed !== undefined;
    const failed = Boolean(message.error);
    const status: ChatMessage["status"] = failed
      ? "failed"
      : completed
        ? "completed"
        : "streaming";

    // Tool-only assistant turns are still useful (the agent is working).
    if (!text && tools.length === 0) continue;

    messages.push({
      id: message.id,
      role: "assistant",
      text,
      tools,
      createdAt,
      status,
      ...(failed && message.error?.message ? { error: message.error.message } : {}),
    });
  }

  return messages.sort((a, b) => a.createdAt - b.createdAt);
}

export class ChatService {
  private readonly client: OpenCodeClient;
  private readonly store: ConversationStore;
  private readonly config: OpenCodeConfig;

  constructor(
    client: OpenCodeClient = new OpenCodeClient(),
    store: ConversationStore = getConversationStore(),
    config: OpenCodeConfig = getConfig(),
  ) {
    this.client = client;
    this.store = store;
    this.config = config;
  }

  /** Only returns conversations owned by `userId`. */
  requireConversation(userId: string, sessionId: string): Conversation {
    const conversation = this.store.get(userId, sessionId);
    if (!conversation) {
      // Deliberately identical to "does not exist" to avoid leaking ids.
      throw new AppError("session_not_found");
    }
    return conversation;
  }

  async list(userId: string): Promise<ConversationSummary[]> {
    const conversations = this.store.list(userId);

    // Merge live state in a single call. If OpenCode is down we still return
    // the stored list so the UI can show history and an offline state.
    let active: ActiveSessions = {};
    try {
      active = await this.client.activeSessions();
    } catch {
      active = {};
    }

    return conversations.map((conversation) => {
      const isActive = Boolean(active[conversation.sessionId]);
      const status: ChatStatus | "unknown" = isActive
        ? "running"
        : conversation.lastStatus === "running"
          ? "idle"
          : conversation.lastStatus;
      return { ...toConversationSummary(conversation), status };
    });
  }

  async create(
    userId: string,
    input: { directory?: string | null; title?: string | null } = {},
  ): Promise<ConversationSummary> {
    const directory = await resolveAllowedDirectory(input.directory, this.config);
    const session = await this.client.createSession({
      directory,
      ...(input.title ? { title: input.title } : {}),
      ...(this.config.model ? { model: this.config.model } : {}),
    });

    const conversation = this.store.create({
      userId,
      sessionId: session.id,
      directory,
      title: input.title || NEW_CONVERSATION_TITLE,
    });

    return toConversationSummary(conversation);
  }

  async get(userId: string, sessionId: string): Promise<ConversationSummary> {
    return toConversationSummary(this.requireConversation(userId, sessionId));
  }

  async remove(userId: string, sessionId: string): Promise<{ deleted: true }> {
    this.requireConversation(userId, sessionId);
    try {
      await this.client.deleteSession(sessionId);
    } catch (error) {
      // Already gone upstream is fine; anything else is a real failure.
      if (!(isAppError(error) && error.code === "session_not_found")) throw error;
    }
    this.store.delete(userId, sessionId);
    return { deleted: true };
  }

  /**
   * Creates or reuses a conversation and queues the prompt.
   * Returns as soon as OpenCode has queued the message; output arrives over
   * the event stream.
   */
  async chat(
    userId: string,
    input: { sessionId?: string | null; prompt: string; directory?: string | null },
  ): Promise<{
    sessionId: string;
    status: "queued";
    messageId?: string;
    conversation: ConversationSummary;
  }> {
    let conversation: Conversation;

    if (input.sessionId) {
      conversation = this.requireConversation(userId, input.sessionId);
      // A directory supplied with an existing session is ignored on purpose:
      // the session is pinned to the directory it was created in.
      if (conversation.title === NEW_CONVERSATION_TITLE) {
        const renamed = this.store.update(userId, conversation.sessionId, {
          title: titleFromPrompt(input.prompt),
          touch: false,
        });
        if (renamed) conversation = renamed;
      }
    } else {
      const directory = await resolveAllowedDirectory(input.directory, this.config);
      const session = await this.client.createSession({
        directory,
        title: titleFromPrompt(input.prompt),
        ...(this.config.model ? { model: this.config.model } : {}),
      });
      conversation = this.store.create({
        userId,
        sessionId: session.id,
        directory,
        title: titleFromPrompt(input.prompt),
      });
    }

    let messageId: string | undefined;
    try {
      const result = await this.client.prompt(conversation.sessionId, input.prompt);
      messageId = result.messageId;
    } catch (error) {
      if (isAppError(error)) {
        if (error.code === "session_busy") {
          this.store.update(userId, conversation.sessionId, { status: "running" });
        }
        if (error.code === "session_not_found") {
          // Stale mapping: the upstream session vanished.
          this.store.delete(userId, conversation.sessionId);
        }
      }
      throw error;
    }

    const updated =
      this.store.update(userId, conversation.sessionId, {
        status: "running",
        outcome: null,
        error: null,
      }) ?? conversation;

    return {
      sessionId: conversation.sessionId,
      status: "queued",
      ...(messageId ? { messageId } : {}),
      conversation: toConversationSummary(updated),
    };
  }

  async messages(
    userId: string,
    sessionId: string,
    options: { limit?: number; order?: "asc" | "desc" } = {},
  ): Promise<ChatMessage[]> {
    this.requireConversation(userId, sessionId);
    const list = await this.client.messages(sessionId, {
      order: options.order ?? "asc",
      limit: options.limit ?? 100,
    });
    return mapMessages(list);
  }

  async status(
    userId: string,
    sessionId: string,
  ): Promise<{
    sessionId: string;
    status: ChatStatus;
    outcome?: string;
    updatedAt?: number;
  }> {
    this.requireConversation(userId, sessionId);

    const [info, active] = await Promise.all([
      this.client.getSession(sessionId),
      this.client.activeSessions().catch(() => ({}) as ActiveSessions),
    ]);

    const status = deriveStatus(Boolean(active[sessionId]), info);

    // Persist for the conversation list (best effort; never fails the request).
    try {
      this.store.update(userId, sessionId, {
        status,
        outcome: info.outcome ?? null,
        touch: false,
      });
    } catch {
      // Ignore persistence issues here.
    }

    return {
      sessionId,
      status,
      ...(info.outcome ? { outcome: info.outcome } : {}),
      ...(info.time?.updated ? { updatedAt: info.time.updated } : {}),
    };
  }

  async abort(
    userId: string,
    sessionId: string,
  ): Promise<{ aborted: boolean; status: ChatStatus }> {
    this.requireConversation(userId, sessionId);
    const result = await this.client.interrupt(sessionId);
    const status: ChatStatus = result.interrupted ? "aborted" : "idle";
    this.store.update(userId, sessionId, { status });
    return { aborted: result.interrupted, status };
  }

  async health(): Promise<{ reachable: true; version?: string; latencyMs: number }> {
    const started = Date.now();
    const info = await this.client.info();
    return {
      reachable: true,
      ...(info.version ? { version: info.version } : {}),
      latencyMs: Date.now() - started,
    };
  }
}

/** Factory used by route handlers (cheap, stateless). */
export function getChatService(): ChatService {
  return new ChatService();
}

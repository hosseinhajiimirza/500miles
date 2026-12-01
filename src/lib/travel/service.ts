/**
 * Travel assistant orchestration:
 *   guard → model ⇄ live tools → streamed answer → persistence.
 *
 * The model never sees raw provider credentials and cannot touch the
 * filesystem; the only side effects are outbound HTTP calls from the vetted
 * tool runner.
 */

import type { ChatMessage, ChatStatus, ConversationSummary, ToolActivity } from "@/lib/chat-types";
import { AppError, isAppError } from "@/lib/opencode/errors";
import { getTravelConfig, type TravelConfig } from "./config";
import { OpenAICompatibleModel } from "./model";
import {
  GUARD_PROMPT,
  JAILBREAK_FA,
  OFF_TOPIC_FA,
  buildSystemPrompt,
  parseGuardResult,
  todayFa,
  type GuardResult,
} from "./prompt";
import { getTravelStore, newMessageId, type TravelConversation, type TravelMessage, type TravelMessageStatus, TravelStore } from "./store";
import { createToolRunner } from "./tools";
import type { ChatModel, ModelMessage, ToolRunner, TravelEvent } from "./types";

type Emit = (event: TravelEvent) => void;

function safeEmit(emit: Emit, event: TravelEvent): void {
  try {
    emit(event);
  } catch {
    // The client disconnected; persistence still completes.
  }
}

export function titleFromPrompt(prompt: string): string {
  const clean = prompt.replace(/\s+/g, " ").trim();
  if (!clean) return "برنامهٔ سفر";
  return clean.length > 60 ? `${clean.slice(0, 59)}…` : clean;
}

function conversationStatus(status: TravelConversation["status"]): ChatStatus | "unknown" {
  // A stale "running" row (e.g. after a restart) must not look like an active task.
  return status === "running" ? "idle" : status;
}

export function toConversationSummary(conversation: TravelConversation): ConversationSummary {
  return {
    sessionId: conversation.id,
    title: conversation.title,
    directory: "",
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    status: conversationStatus(conversation.status),
  };
}

export function toChatMessage(message: TravelMessage): ChatMessage {
  return {
    id: message.id,
    role: message.role,
    text: message.content,
    tools: message.tools,
    createdAt: message.createdAt,
    status: message.status,
  };
}

type Dependencies = {
  model: ChatModel;
  guardModel: ChatModel;
  tools: ToolRunner;
  store: TravelStore;
  config: TravelConfig;
};

export class TravelService {
  private readonly deps: Dependencies;
  private readonly store: TravelStore;
  private readonly config: TravelConfig;

  constructor(deps: Dependencies) {
    this.deps = deps;
    this.store = deps.store;
    this.config = deps.config;
  }

  list(userId: string): ConversationSummary[] {
    return this.store.listConversations(userId).map(toConversationSummary);
  }

  messages(userId: string, conversationId: string, limit = 200): ChatMessage[] {
    if (!this.store.getConversation(userId, conversationId)) {
      throw new AppError("session_not_found");
    }
    return this.store.listMessages(userId, conversationId, limit).map(toChatMessage);
  }

  remove(userId: string, conversationId: string): { deleted: true } {
    if (!this.store.deleteConversation(userId, conversationId)) {
      throw new AppError("session_not_found");
    }
    return { deleted: true };
  }

  private async classify(
    prompt: string,
    signal?: AbortSignal,
    sessionId?: string,
  ): Promise<GuardResult> {
    try {
      const raw = await this.deps.guardModel.completeJson({
        messages: [
          { role: "system", content: GUARD_PROMPT },
          { role: "user", content: prompt.slice(0, 2_000) },
        ],
        signal,
        maxTokens: 300,
        ...(sessionId ? { sessionId } : {}),
      });
      if (!raw.trim()) {
        console.warn(
          "[travel:guard] empty classifier output; failing open",
          JSON.stringify({ model: this.deps.guardModel.model }),
        );
      }
      return parseGuardResult(raw);
    } catch (error) {
      if (signal?.aborted) throw error;
      // Missing key / provider down should surface as an error, not as a
      // silent off-topic refusal. Malformed classification fails open; the
      // main system prompt still enforces the travel domain.
      if (
        isAppError(error) &&
        (error.code === "assistant_auth_failed" || error.code === "assistant_unavailable")
      ) {
        throw error;
      }
      console.warn(
        "[travel:guard] classification failed; failing open",
        JSON.stringify({
          code: isAppError(error) ? error.code : "unknown",
          message: error instanceof Error ? error.message : String(error),
        }),
      );
      return { scope: "travel" };
    }
  }

  async run(options: {
    userId: string;
    sessionId?: string | null;
    prompt: string;
    signal?: AbortSignal;
    emit: Emit;
    requestId?: string;
  }): Promise<void> {
    const { userId, prompt, signal, emit } = options;
    const requestId = options.requestId ?? "";
    const startedAt = Date.now();

    let conversation: TravelConversation | null = null;
    if (options.sessionId) {
      conversation = this.store.getConversation(userId, options.sessionId);
      if (!conversation) throw new AppError("session_not_found");
    }
    conversation ??= this.store.createConversation(userId, titleFromPrompt(prompt));

    const conversationId = conversation.id;
    console.info(
      "[travel:start]",
      JSON.stringify({
        requestId,
        conversationId,
        model: this.deps.model.model,
        hasWebSearch: this.config.tavilyApiKey !== null,
      }),
    );
    safeEmit(emit, {
      type: "meta",
      sessionId: conversationId,
      title: conversation.title,
      at: Date.now(),
    });

    this.store.appendMessage({
      conversationId,
      userId,
      role: "user",
      content: prompt,
    });
    this.store.touch(userId, conversationId, { status: "running" });

    const assistantId = newMessageId();
    let text = "";
    const trace: ToolActivity[] = [];
    let status: TravelMessageStatus = "completed";
    let writingAnnounced = false;
    let thinkingAnnounced = false;
    const failedSignatures = new Set<string>();
    let duplicateFailures = 0;
    let toolsDisabled = false;

    const onDelta = (delta: string) => {
      if (!delta) return;
      text += delta;
      if (!writingAnnounced) {
        writingAnnounced = true;
        safeEmit(emit, { type: "status", status: "writing", at: Date.now() });
      }
      safeEmit(emit, {
        type: "text-delta",
        messageId: assistantId,
        delta,
        at: Date.now(),
      });
    };

    try {
      thinkingAnnounced = true;
      safeEmit(emit, { type: "status", status: "thinking", at: Date.now() });

      const guard = await this.classify(prompt, signal, conversationId);
      console.info(
        "[travel:guard]",
        JSON.stringify({
          requestId,
          conversationId,
          scope: guard.scope,
          reason: guard.reason ?? null,
        }),
      );
      if (guard.scope !== "travel") {
        const refusal = guard.scope === "jailbreak" ? JAILBREAK_FA : OFF_TOPIC_FA;
        safeEmit(emit, { type: "guard", message: refusal, at: Date.now() });
        onDelta(refusal);
        return;
      }

      const history = this.store.listMessages(
        userId,
        conversationId,
        this.config.maxHistoryMessages,
      );
      const messages: ModelMessage[] = [
        {
          role: "system",
          content: buildSystemPrompt({
            todayFa: todayFa(),
            hasWebSearch: this.config.tavilyApiKey !== null,
          }),
        },
        ...history.map(
          (message): ModelMessage => ({
            role: message.role,
            content: message.content.slice(0, 4_000),
          }),
        ),
      ];

      for (let round = 0; round <= this.config.maxToolRounds; round += 1) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

        const allowTools =
          !toolsDisabled && round < this.config.maxToolRounds && this.deps.tools.specs.length > 0;
        const result = await this.deps.model.stream({
          messages,
          tools: allowTools ? this.deps.tools.specs : [],
          toolChoice: allowTools ? "auto" : "none",
          signal,
          onDelta,
          sessionId: conversationId,
        });

        if (result.toolCalls.length === 0) break;

        messages.push(
          OpenAICompatibleModel.toAssistantMessage(result.text, result.toolCalls),
        );

        for (const call of result.toolCalls) {
          if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

          const label = this.deps.tools.label(call.name);
          const signature = `${call.name}:${call.arguments}`;
          const duplicate = failedSignatures.has(signature);
          safeEmit(emit, {
            type: "tool",
            toolId: call.id,
            messageId: assistantId,
            name: call.name,
            label,
            status: "started",
            at: Date.now(),
          });
          safeEmit(emit, { type: "status", status: "searching", at: Date.now() });

          const outcome = duplicate
            ? {
                ok: false,
                summary:
                  "این ابزار با همین ورودی قبلاً ناموفق بود؛ دوباره تلاش نکن و با داده‌های موجود ادامه بده.",
              }
            : await this.deps.tools.run(call.name, call.arguments, signal);
          if (duplicate) {
            duplicateFailures += 1;
            if (duplicateFailures >= 2) toolsDisabled = true;
          } else if (!outcome.ok) {
            failedSignatures.add(signature);
          }
          if (!outcome.ok) {
            console.warn(
              "[travel:tool]",
              JSON.stringify({
                requestId,
                conversationId,
                tool: call.name,
                duplicate,
                error: outcome.summary.slice(0, 300),
              }),
            );
          }

          safeEmit(emit, {
            type: "tool",
            toolId: call.id,
            messageId: assistantId,
            name: call.name,
            label,
            status: outcome.ok ? "success" : "failed",
            ...(outcome.ok ? {} : { summary: outcome.summary }),
            at: Date.now(),
          });

          trace.push({
            id: call.id,
            name: call.name,
            label,
            status: outcome.ok ? "success" : "failed",
            ...(outcome.ok ? {} : { error: outcome.summary }),
          });

          messages.push({
            role: "tool",
            tool_call_id: call.id,
            content: outcome.summary.slice(0, 8_000),
          });
        }
      }

      // Tool-only rounds can end without prose; force a final answer.
      if (!text.trim()) {
        const final = await this.deps.model.stream({
          messages,
          tools: [],
          toolChoice: "none",
          signal,
          onDelta,
          sessionId: conversationId,
        });
        if (!text.trim() && final.text) {
          text = final.text;
        }
      }
    } catch (error) {
      const aborted =
        signal?.aborted ||
        (isAppError(error) && error.status === 499) ||
        (error instanceof DOMException && error.name === "AbortError");

      if (aborted) {
        status = "aborted";
      } else {
        status = "failed";
        const details = isAppError(error) ? error.details : null;
        const upstreamStatus =
          typeof details === "object" &&
          details !== null &&
          "upstreamStatus" in details &&
          typeof (details as Record<string, unknown>).upstreamStatus === "number"
            ? ((details as Record<string, unknown>).upstreamStatus as number)
            : undefined;
        console.error(
          "[travel:error]",
          JSON.stringify({
            requestId,
            conversationId,
            code: isAppError(error) ? error.code : "assistant_error",
            status: isAppError(error) ? error.status : null,
            message: error instanceof Error ? error.message : String(error),
            details: details ?? null,
          }),
        );
        safeEmit(emit, {
          type: "error",
          code: isAppError(error) ? error.code : "assistant_error",
          message: isAppError(error)
            ? error.message
            : "تولید پاسخ ناموفق بود. دوباره تلاش کن.",
          ...(requestId ? { requestId } : {}),
          ...(upstreamStatus ? { upstreamStatus } : {}),
          at: Date.now(),
        });
        if (!text.trim()) {
          text = "متأسفم، تولید پاسخ ناموفق بود. لطفاً دوباره تلاش کن.";
          onDelta(text);
        }
        if (!thinkingAnnounced) {
          safeEmit(emit, { type: "status", status: "thinking", at: Date.now() });
        }
      }
    } finally {
      const conversationStatus =
        status === "completed" ? "completed" : status === "aborted" ? "aborted" : "error";

      let savedId = "";
      if (text.trim() || trace.length > 0) {
        try {
          this.store.appendMessage({
            id: assistantId,
            conversationId,
            userId,
            role: "assistant",
            content: text.trim(),
            tools: trace,
            status,
          });
          savedId = assistantId;
        } catch {
          // Persistence failure must not break the stream teardown.
        }
      }

      try {
        this.store.touch(userId, conversationId, { status: conversationStatus });
      } catch {
        // Ignore.
      }

      safeEmit(emit, {
        type: "done",
        messageId: savedId,
        status: status === "failed" ? "error" : status,
        at: Date.now(),
      });

      console.info(
        "[travel:done]",
        JSON.stringify({
          requestId,
          conversationId,
          status,
          textChars: text.length,
          tools: trace.length,
          ms: Date.now() - startedAt,
        }),
      );
    }
  }
}

/** Store-only helpers so history works even when the model is unconfigured. */

export function listConversations(userId: string): ConversationSummary[] {
  return getTravelStore().listConversations(userId).map(toConversationSummary);
}

export function listTravelMessages(
  userId: string,
  conversationId: string,
  limit = 200,
): ChatMessage[] {
  const store = getTravelStore();
  if (!store.getConversation(userId, conversationId)) {
    throw new AppError("session_not_found");
  }
  return store.listMessages(userId, conversationId, limit).map(toChatMessage);
}

export function deleteConversation(userId: string, conversationId: string): { deleted: true } {
  if (!getTravelStore().deleteConversation(userId, conversationId)) {
    throw new AppError("session_not_found");
  }
  return { deleted: true };
}

/** Builds a service from environment configuration. */
export function createTravelService(config: TravelConfig = getTravelConfig()): TravelService {
  if (!config.apiKey) {
    throw new AppError("assistant_unavailable", {
      message:
        "دستیار سفر پیکربندی نشده است. OPENCODE_API_KEY را روی سرور تنظیم کنید.",
    });
  }

  const model = new OpenAICompatibleModel({
    baseUrl: config.inferenceUrl,
    apiKey: config.apiKey,
    model: config.model,
    timeoutMs: config.requestTimeoutMs,
    userAgent: config.userAgent,
  });

  const guardModel =
    config.guardModel === config.model
      ? model
      : new OpenAICompatibleModel({
          baseUrl: config.inferenceUrl,
          apiKey: config.apiKey,
          model: config.guardModel,
          timeoutMs: Math.min(config.requestTimeoutMs, 15_000),
          userAgent: config.userAgent,
        });

  return new TravelService({
    model,
    guardModel,
    tools: createToolRunner(config),
    store: getTravelStore(),
    config,
  });
}

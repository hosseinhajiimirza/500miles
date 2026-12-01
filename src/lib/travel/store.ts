/**
 * Persistence for travel conversations and messages (SQLite via `node:sqlite`).
 *
 * Separate database from the optional coding-agent mode so the two features
 * never share rows. Ownership is always enforced by `(user_id, conversation)`.
 */

import { DatabaseSync } from "node:sqlite";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { ToolActivity } from "@/lib/chat-types";
import { getConfig } from "@/lib/opencode/config";

export type TravelConversationStatus =
  | "idle"
  | "running"
  | "completed"
  | "aborted"
  | "error";

export type TravelMessageStatus = "completed" | "failed" | "aborted";

export type TravelConversation = {
  id: string;
  userId: string;
  title: string;
  status: TravelConversationStatus;
  createdAt: number;
  updatedAt: number;
};

export type TravelMessage = {
  id: string;
  conversationId: string;
  userId: string;
  role: "user" | "assistant";
  content: string;
  tools: ToolActivity[];
  status: TravelMessageStatus;
  createdAt: number;
};

type ConversationRow = {
  id: string;
  user_id: string;
  title: string;
  status: string;
  created_at: number;
  updated_at: number;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  user_id: string;
  role: string;
  content: string;
  tools: string;
  status: string;
  created_at: number;
};

const CONVERSATION_STATUSES: TravelConversationStatus[] = [
  "idle",
  "running",
  "completed",
  "aborted",
  "error",
];

function randomId(prefix: string): string {
  return `${prefix}_${randomBytes(16).toString("base64url")}`;
}

export function newMessageId(): string {
  return randomId("msg");
}

function toConversation(row: ConversationRow): TravelConversation {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    status: CONVERSATION_STATUSES.includes(row.status as TravelConversationStatus)
      ? (row.status as TravelConversationStatus)
      : "idle",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function parseTools(raw: string): ToolActivity[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item): ToolActivity[] => {
      if (typeof item !== "object" || item === null) return [];
      const record = item as Record<string, unknown>;
      if (typeof record.id !== "string" || typeof record.status !== "string") return [];
      const status = record.status;
      if (!["started", "running", "success", "failed"].includes(status)) return [];
      return [
        {
          id: record.id,
          status: status as ToolActivity["status"],
          ...(typeof record.name === "string" ? { name: record.name } : {}),
          ...(typeof record.label === "string" ? { label: record.label } : {}),
          ...(typeof record.error === "string" ? { error: record.error } : {}),
        },
      ];
    });
  } catch {
    return [];
  }
}

function toMessage(row: MessageRow): TravelMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    userId: row.user_id,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    tools: parseTools(row.tools),
    status:
      row.status === "failed" || row.status === "aborted"
        ? row.status
        : "completed",
    createdAt: row.created_at,
  };
}

export class TravelStore {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA busy_timeout = 5000");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS travel_conversations (
        id          TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL,
        title       TEXT NOT NULL,
        status      TEXT NOT NULL DEFAULT 'idle',
        created_at  INTEGER NOT NULL,
        updated_at  INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_travel_conversations_user
        ON travel_conversations (user_id, updated_at DESC);

      CREATE TABLE IF NOT EXISTS travel_messages (
        id              TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        user_id         TEXT NOT NULL,
        role            TEXT NOT NULL,
        content         TEXT NOT NULL,
        tools           TEXT NOT NULL DEFAULT '[]',
        status          TEXT NOT NULL DEFAULT 'completed',
        created_at      INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_travel_messages_conversation
        ON travel_messages (conversation_id, created_at);
    `);
  }

  createConversation(userId: string, title: string): TravelConversation {
    const id = randomId("conv");
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO travel_conversations (id, user_id, title, status, created_at, updated_at)
         VALUES (?, ?, ?, 'idle', ?, ?)`,
      )
      .run(id, userId, title, now, now);
    const created = this.getConversation(userId, id);
    if (!created) throw new Error("Failed to persist conversation");
    return created;
  }

  getConversation(userId: string, id: string): TravelConversation | null {
    const row = this.db
      .prepare(
        `SELECT * FROM travel_conversations WHERE id = ? AND user_id = ?`,
      )
      .get(id, userId) as ConversationRow | undefined;
    return row ? toConversation(row) : null;
  }

  listConversations(userId: string, limit = 100): TravelConversation[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM travel_conversations WHERE user_id = ?
         ORDER BY updated_at DESC LIMIT ?`,
      )
      .all(userId, Math.min(200, Math.max(1, limit))) as ConversationRow[];
    return rows.map(toConversation);
  }

  touch(
    userId: string,
    id: string,
    patch: { status?: TravelConversationStatus; title?: string; bump?: boolean } = {},
  ): TravelConversation | null {
    const existing = this.getConversation(userId, id);
    if (!existing) return null;
    this.db
      .prepare(
        `UPDATE travel_conversations
            SET title = ?, status = ?, updated_at = ?
          WHERE id = ? AND user_id = ?`,
      )
      .run(
        patch.title ?? existing.title,
        patch.status ?? existing.status,
        patch.bump === false ? existing.updatedAt : Date.now(),
        id,
        userId,
      );
    return this.getConversation(userId, id);
  }

  appendMessage(input: {
    id?: string;
    conversationId: string;
    userId: string;
    role: "user" | "assistant";
    content: string;
    tools?: ToolActivity[];
    status?: TravelMessageStatus;
  }): TravelMessage {
    if (!this.getConversation(input.userId, input.conversationId)) {
      throw new Error("Conversation not found");
    }
    const id = input.id ?? newMessageId();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO travel_messages
           (id, conversation_id, user_id, role, content, tools, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.conversationId,
        input.userId,
        input.role,
        input.content,
        JSON.stringify(input.tools ?? []),
        input.status ?? "completed",
        now,
      );
    return {
      id,
      conversationId: input.conversationId,
      userId: input.userId,
      role: input.role,
      content: input.content,
      tools: input.tools ?? [],
      status: input.status ?? "completed",
      createdAt: now,
    };
  }

  /** Latest `limit` messages, returned oldest-first. */
  listMessages(userId: string, conversationId: string, limit = 100): TravelMessage[] {
    if (!this.getConversation(userId, conversationId)) return [];
    const rows = this.db
      .prepare(
        `SELECT * FROM travel_messages
          WHERE conversation_id = ? AND user_id = ?
          ORDER BY created_at DESC, rowid DESC
          LIMIT ?`,
      )
      .all(conversationId, userId, Math.min(200, Math.max(1, limit))) as MessageRow[];
    return rows.map(toMessage).reverse();
  }

  deleteConversation(userId: string, id: string): boolean {
    if (!this.getConversation(userId, id)) return false;
    this.db
      .prepare(`DELETE FROM travel_messages WHERE conversation_id = ? AND user_id = ?`)
      .run(id, userId);
    this.db
      .prepare(`DELETE FROM travel_conversations WHERE id = ? AND user_id = ?`)
      .run(id, userId);
    return true;
  }

  close(): void {
    this.db.close();
  }
}

const globalKey = "__milesTravelStore" as const;
type GlobalWithStore = typeof globalThis & {
  [globalKey]?: { path: string; store: TravelStore };
};

export function getTravelStore(): TravelStore {
  const scope = globalThis as GlobalWithStore;
  const databasePath = path.resolve(getConfig().dataDir, "travel.sqlite");
  if (scope[globalKey]?.path !== databasePath) {
    scope[globalKey] = { path: databasePath, store: new TravelStore(databasePath) };
  }
  return scope[globalKey].store;
}

/** Test-only hook. */
export function resetTravelStore(): void {
  const scope = globalThis as GlobalWithStore;
  scope[globalKey]?.store.close();
  delete scope[globalKey];
}

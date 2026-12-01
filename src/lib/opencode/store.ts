/**
 * Conversation ownership store (SQLite, via Node's built-in `node:sqlite`).
 *
 * OpenCode keeps the message history; this store only keeps the mapping
 * between an application user and an OpenCode session, plus display metadata.
 * That mapping is the single source of truth for authorization: a session id
 * that is not listed for the current user is reported as not found.
 */

import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { getConfig } from "./config";

export type ConversationStatus =
  | "running"
  | "retrying"
  | "idle"
  | "completed"
  | "aborted"
  | "error"
  | "unknown";

export type Conversation = {
  sessionId: string;
  userId: string;
  directory: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  lastStatus: ConversationStatus;
  lastOutcome: string | null;
  lastError: string | null;
};

type Row = {
  session_id: string;
  user_id: string;
  directory: string;
  title: string;
  created_at: number;
  updated_at: number;
  last_status: string;
  last_outcome: string | null;
  last_error: string | null;
};

const STATUSES: ConversationStatus[] = [
  "running",
  "retrying",
  "idle",
  "completed",
  "aborted",
  "error",
  "unknown",
];

function toStatus(value: string): ConversationStatus {
  return STATUSES.includes(value as ConversationStatus)
    ? (value as ConversationStatus)
    : "unknown";
}

function toConversation(row: Row): Conversation {
  return {
    sessionId: row.session_id,
    userId: row.user_id,
    directory: row.directory,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastStatus: toStatus(row.last_status),
    lastOutcome: row.last_outcome,
    lastError: row.last_error,
  };
}

export class ConversationStore {
  private readonly db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ":memory:") {
      mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA busy_timeout = 5000");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS conversations (
        session_id  TEXT PRIMARY KEY,
        user_id     TEXT NOT NULL,
        directory   TEXT NOT NULL,
        title       TEXT NOT NULL,
        created_at  INTEGER NOT NULL,
        updated_at  INTEGER NOT NULL,
        last_status TEXT NOT NULL DEFAULT 'idle',
        last_outcome TEXT,
        last_error  TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_conversations_user
        ON conversations (user_id, updated_at DESC);
    `);
  }

  create(input: {
    userId: string;
    sessionId: string;
    directory: string;
    title: string;
  }): Conversation {
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO conversations
           (session_id, user_id, directory, title, created_at, updated_at, last_status)
         VALUES (?, ?, ?, ?, ?, ?, 'idle')
         ON CONFLICT(session_id) DO NOTHING`,
      )
      .run(input.sessionId, input.userId, input.directory, input.title, now, now);

    const created = this.get(input.userId, input.sessionId);
    if (!created) throw new Error("Failed to persist conversation");
    return created;
  }

  /** Returns null for unknown sessions *and* for other users' sessions. */
  get(userId: string, sessionId: string): Conversation | null {
    const row = this.db
      .prepare(
        `SELECT * FROM conversations WHERE session_id = ? AND user_id = ?`,
      )
      .get(sessionId, userId) as Row | undefined;
    return row ? toConversation(row) : null;
  }

  list(userId: string): Conversation[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200`,
      )
      .all(userId) as Row[];
    return rows.map(toConversation);
  }

  update(
    userId: string,
    sessionId: string,
    patch: {
      title?: string;
      status?: ConversationStatus;
      outcome?: string | null;
      error?: string | null;
      touch?: boolean;
    },
  ): Conversation | null {
    const existing = this.get(userId, sessionId);
    if (!existing) return null;

    this.db
      .prepare(
        `UPDATE conversations
            SET title = ?, last_status = ?, last_outcome = ?, last_error = ?, updated_at = ?
          WHERE session_id = ? AND user_id = ?`,
      )
      .run(
        patch.title ?? existing.title,
        patch.status ?? existing.lastStatus,
        patch.outcome === undefined ? existing.lastOutcome : patch.outcome,
        patch.error === undefined ? existing.lastError : patch.error,
        patch.touch === false ? existing.updatedAt : Date.now(),
        sessionId,
        userId,
      );

    return this.get(userId, sessionId);
  }

  delete(userId: string, sessionId: string): boolean {
    const result = this.db
      .prepare(`DELETE FROM conversations WHERE session_id = ? AND user_id = ?`)
      .run(sessionId, userId);
    return Number(result.changes) > 0;
  }

  close(): void {
    this.db.close();
  }
}

const globalKey = "__milesConversationStore" as const;
type GlobalWithStore = typeof globalThis & {
  [globalKey]?: { path: string; store: ConversationStore };
};

/** Shared store that survives dev hot reloads. */
export function getConversationStore(): ConversationStore {
  const scope = globalThis as GlobalWithStore;
  const databasePath = path.resolve(getConfig().dataDir, "chat.sqlite");
  if (scope[globalKey]?.path !== databasePath) {
    scope[globalKey] = {
      path: databasePath,
      store: new ConversationStore(databasePath),
    };
  }
  return scope[globalKey].store;
}

/** Test-only hook. */
export function resetConversationStore(): void {
  const scope = globalThis as GlobalWithStore;
  scope[globalKey]?.store.close();
  delete scope[globalKey];
}

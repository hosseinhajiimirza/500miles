/**
 * Types shared by the streaming backend and the chat UI.
 * This module must stay free of Node-only imports so the client bundle can
 * consume it.
 */

export type ChatStatus =
  | "idle"
  | "running"
  | "retrying"
  | "completed"
  | "aborted"
  | "error";

export type ToolActivity = {
  id: string;
  name?: string;
  /** Human-friendly Persian label for the tool (travel mode). */
  label?: string;
  status: "started" | "running" | "success" | "failed";
  input?: unknown;
  error?: string;
};

export type ChatEvent =
  | { type: "ready"; status: ChatStatus; at: number }
  | { type: "connection"; state: "connected" | "disconnected"; message?: string; at: number }
  | { type: "status"; status: ChatStatus; at: number }
  | { type: "text-start"; messageId: string; ordinal: number; at: number }
  | { type: "text-delta"; messageId: string; delta: string; at: number }
  | { type: "text-end"; messageId: string; text: string; at: number }
  | { type: "reasoning-delta"; messageId: string; delta: string; at: number }
  | {
      type: "tool";
      toolId: string;
      messageId?: string;
      name?: string;
      status: ToolActivity["status"];
      input?: unknown;
      error?: string;
      at: number;
    }
  | { type: "retry"; attempt?: number; message?: string; at: number }
  | { type: "error"; message: string; at: number };

export type HubEvent = ChatEvent | { type: "heartbeat"; at: number };

export type ConversationSummary = {
  sessionId: string;
  title: string;
  directory: string;
  createdAt: number;
  updatedAt: number;
  status: ChatStatus | "unknown";
  lastOutcome?: string | null;
  lastError?: string | null;
};

export type ChatMessageStatus = "streaming" | "completed" | "failed" | "aborted";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  tools: ToolActivity[];
  createdAt: number;
  status: ChatMessageStatus;
  error?: string;
};

export type ApiErrorBody = {
  error: { code: string; message: string; details?: unknown };
  requestId?: string;
};

export type ChatRequest = {
  sessionId?: string | null;
  prompt: string;
  directory?: string;
};

export type ChatResponse = {
  sessionId: string;
  status: "queued";
  messageId?: string;
  conversation: ConversationSummary;
};

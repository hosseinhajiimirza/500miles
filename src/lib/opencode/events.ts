/**
 * Maps OpenCode V2 events onto the small, stable protocol consumed by the UI.
 *
 * We intentionally forward only session-scoped, user-meaningful events and
 * drop internal ones (compaction, snapshots, file watching, ...). Unknown
 * future event types are ignored rather than breaking the stream.
 */

import type { ChatEvent, ChatStatus } from "@/lib/chat-types";
import type { OpenCodeEvent } from "./types";

function str(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function errorMessage(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (typeof value === "object" && value !== null) {
    const message = (value as Record<string, unknown>).message;
    if (typeof message === "string") return message;
  }
  return undefined;
}

function statusEvent(status: ChatStatus, at: number): ChatEvent {
  return { type: "status", status, at };
}

export function mapOpenCodeEvent(event: OpenCodeEvent): ChatEvent | null {
  const at = event.created ?? Date.now();
  const data = event.data ?? {};

  switch (event.type) {
    case "session.execution.started":
      return statusEvent("running", at);
    case "session.execution.succeeded":
      return statusEvent("completed", at);
    case "session.execution.interrupted":
      return statusEvent("aborted", at);
    case "session.execution.failed":
      return {
        type: "error",
        message: errorMessage(data.error) ?? "The agent execution failed.",
        at,
      };
    case "session.status": {
      const status = data.status;
      if (typeof status !== "object" || status === null) return null;
      const kind = (status as Record<string, unknown>).type;
      if (kind === "busy") return statusEvent("running", at);
      if (kind === "idle") return statusEvent("idle", at);
      if (kind === "retry") {
        return {
          type: "retry",
          attempt: num((status as Record<string, unknown>).attempt),
          message: str((status as Record<string, unknown>).message),
          at,
        };
      }
      return null;
    }
    case "session.idle":
      return statusEvent("idle", at);
    case "session.text.started":
      return {
        type: "text-start",
        messageId: str(data.assistantMessageID) ?? "",
        ordinal: num(data.ordinal) ?? 0,
        at,
      };
    case "session.text.delta": {
      const messageId = str(data.assistantMessageID);
      const delta = str(data.delta);
      if (!messageId || delta === undefined) return null;
      return { type: "text-delta", messageId, delta, at };
    }
    case "session.text.ended": {
      const messageId = str(data.assistantMessageID);
      if (!messageId) return null;
      return {
        type: "text-end",
        messageId,
        text: str(data.text) ?? "",
        at,
      };
    }
    case "session.reasoning.delta": {
      const messageId = str(data.assistantMessageID);
      const delta = str(data.delta);
      if (!messageId || delta === undefined) return null;
      return { type: "reasoning-delta", messageId, delta, at };
    }
    case "session.tool.called": {
      const toolId = str(data.id);
      if (!toolId) return null;
      return {
        type: "tool",
        toolId,
        messageId: str(data.assistantMessageID),
        name: str(data.name),
        status: "started",
        input: data.input,
        at,
      };
    }
    case "session.tool.progress": {
      const toolId = str(data.id);
      if (!toolId) return null;
      return {
        type: "tool",
        toolId,
        messageId: str(data.assistantMessageID),
        status: "running",
        at,
      };
    }
    case "session.tool.success": {
      const toolId = str(data.id);
      if (!toolId) return null;
      return {
        type: "tool",
        toolId,
        messageId: str(data.assistantMessageID),
        status: "success",
        at,
      };
    }
    case "session.tool.failed": {
      const toolId = str(data.id);
      if (!toolId) return null;
      return {
        type: "tool",
        toolId,
        messageId: str(data.assistantMessageID),
        status: "failed",
        error: errorMessage(data.error) ?? "Tool execution failed.",
        at,
      };
    }
    case "session.retry.scheduled": {
      // The retry payload is not part of the public schema; only signal it.
      return { type: "retry", at };
    }
    default:
      return null;
  }
}

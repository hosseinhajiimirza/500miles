import { describe, expect, it } from "vitest";
import { mapOpenCodeEvent } from "./events";

describe("mapOpenCodeEvent", () => {
  it("maps execution lifecycle to status events", () => {
    expect(
      mapOpenCodeEvent({ type: "session.execution.started", created: 1, data: { sessionID: "s" } }),
    ).toMatchObject({ type: "status", status: "running" });

    expect(
      mapOpenCodeEvent({ type: "session.execution.succeeded", created: 2, data: { sessionID: "s" } }),
    ).toMatchObject({ type: "status", status: "completed" });

    expect(
      mapOpenCodeEvent({
        type: "session.execution.interrupted",
        created: 3,
        data: { sessionID: "s", reason: "user" },
      }),
    ).toMatchObject({ type: "status", status: "aborted" });
  });

  it("turns failures into error events with the upstream message", () => {
    expect(
      mapOpenCodeEvent({
        type: "session.execution.failed",
        created: 4,
        data: { sessionID: "s", error: { type: "unknown", message: "provider exploded" } },
      }),
    ).toEqual({ type: "error", message: "provider exploded", at: 4 });
  });

  it("maps session.status variants", () => {
    expect(
      mapOpenCodeEvent({ type: "session.status", data: { sessionID: "s", status: { type: "busy" } } }),
    ).toMatchObject({ type: "status", status: "running" });

    expect(
      mapOpenCodeEvent({ type: "session.status", data: { sessionID: "s", status: { type: "idle" } } }),
    ).toMatchObject({ type: "status", status: "idle" });

    expect(
      mapOpenCodeEvent({
        type: "session.status",
        data: {
          sessionID: "s",
          status: { type: "retry", attempt: 2, message: "rate limited", next: 5 },
        },
      }),
    ).toMatchObject({ type: "retry", attempt: 2, message: "rate limited" });
  });

  it("maps text lifecycle", () => {
    expect(
      mapOpenCodeEvent({
        type: "session.text.started",
        created: 5,
        data: { sessionID: "s", assistantMessageID: "m1", ordinal: 0 },
      }),
    ).toEqual({ type: "text-start", messageId: "m1", ordinal: 0, at: 5 });

    expect(
      mapOpenCodeEvent({
        type: "session.text.delta",
        created: 6,
        data: { sessionID: "s", assistantMessageID: "m1", ordinal: 0, delta: "سلام" },
      }),
    ).toEqual({ type: "text-delta", messageId: "m1", delta: "سلام", at: 6 });

    expect(
      mapOpenCodeEvent({
        type: "session.text.ended",
        created: 7,
        data: { sessionID: "s", assistantMessageID: "m1", ordinal: 0, text: "سلام دنیا" },
      }),
    ).toEqual({ type: "text-end", messageId: "m1", text: "سلام دنیا", at: 7 });
  });

  it("keeps the assistant message id on tool events", () => {
    expect(
      mapOpenCodeEvent({
        type: "session.tool.called",
        created: 8,
        data: {
          sessionID: "s",
          assistantMessageID: "m1",
          id: "tool_1",
          input: { command: "ls" },
          executed: true,
        },
      }),
    ).toMatchObject({
      type: "tool",
      toolId: "tool_1",
      messageId: "m1",
      status: "started",
      input: { command: "ls" },
    });

    expect(
      mapOpenCodeEvent({
        type: "session.tool.failed",
        created: 9,
        data: {
          sessionID: "s",
          assistantMessageID: "m1",
          id: "tool_1",
          error: { type: "x", message: "boom" },
        },
      }),
    ).toMatchObject({ type: "tool", status: "failed", error: "boom" });
  });

  it("drops malformed or unrelated events", () => {
    expect(
      mapOpenCodeEvent({ type: "session.text.delta", data: { sessionID: "s" } }),
    ).toBeNull();
    expect(mapOpenCodeEvent({ type: "filesystem.changed", data: {} })).toBeNull();
    expect(mapOpenCodeEvent({ type: "something.new", data: {} })).toBeNull();
  });
});

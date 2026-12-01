import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { realpath } from "node:fs/promises";
import os from "node:os";
import { ChatService, deriveStatus, mapMessages, titleFromPrompt } from "./service";
import { ConversationStore } from "./store";
import { AppError, isAppError } from "./errors";
import type { OpenCodeClient } from "./client";
import type { OpenCodeSession } from "./types";
import { makeConfig } from "./tests/helpers";

type FakeClient = {
  createSession: ReturnType<typeof vi.fn>;
  prompt: ReturnType<typeof vi.fn>;
  messages: ReturnType<typeof vi.fn>;
  getSession: ReturnType<typeof vi.fn>;
  activeSessions: ReturnType<typeof vi.fn>;
  deleteSession: ReturnType<typeof vi.fn>;
  interrupt: ReturnType<typeof vi.fn>;
  info: ReturnType<typeof vi.fn>;
};

function fakeClient(overrides: Partial<FakeClient> = {}): FakeClient {
  let sequence = 0;
  return {
    createSession: vi.fn(async ({ directory }: { directory: string }) => {
      sequence += 1;
      return {
        id: `ses_${sequence}`,
        title: "t",
        location: { directory },
      };
    }),
    prompt: vi.fn(async () => ({ messageId: "msg_in" })),
    messages: vi.fn(async () => []),
    getSession: vi.fn(async () => ({ id: "ses_1" }) as OpenCodeSession),
    activeSessions: vi.fn(async () => ({})),
    deleteSession: vi.fn(async () => undefined),
    interrupt: vi.fn(async () => ({ interrupted: true })),
    info: vi.fn(async () => ({ version: "2.2.6" })),
    ...overrides,
  };
}

let store: ConversationStore;

beforeEach(() => {
  store = new ConversationStore(":memory:");
});

afterEach(() => {
  store.close();
});

function buildService(client: FakeClient) {
  return new ChatService(
    client as unknown as OpenCodeClient,
    store,
    makeConfig({ defaultDirectory: os.tmpdir(), allowedDirectories: [os.tmpdir()] }),
  );
}

describe("deriveStatus", () => {
  const base: OpenCodeSession = { id: "s" };

  it("reports running while the session is active", () => {
    expect(deriveStatus(true, { ...base, outcome: "succeeded" })).toBe("running");
  });

  it("never treats a plain idle session as success", () => {
    expect(deriveStatus(false, base)).toBe("idle");
  });

  it("maps the final outcome", () => {
    expect(deriveStatus(false, { ...base, outcome: "succeeded" })).toBe("completed");
    expect(deriveStatus(false, { ...base, outcome: "failed" })).toBe("error");
    expect(deriveStatus(false, { ...base, outcome: "interrupted" })).toBe("aborted");
  });
});

describe("mapMessages", () => {
  it("flattens user and assistant messages with tool activity", () => {
    const mapped = mapMessages([
      { id: "m1", type: "user", text: "hello", time: { created: 1 } },
      { id: "m2", type: "system", time: { created: 2 } },
      {
        id: "m3",
        type: "assistant",
        time: { created: 3, completed: 4 },
        content: [
          { type: "text", text: "working" },
          {
            type: "tool",
            id: "t1",
            name: "bash",
            state: { status: "completed", input: { command: "ls" }, content: [] },
          },
          {
            type: "tool",
            id: "t2",
            name: "edit",
            state: { status: "error", error: { type: "x", message: "nope" } },
          },
        ],
      },
    ]);

    expect(mapped.map((message) => message.id)).toEqual(["m1", "m3"]);
    expect(mapped[1]?.text).toBe("working");
    expect(mapped[1]?.status).toBe("completed");
    expect(mapped[1]?.tools.map((tool) => tool.status)).toEqual(["success", "failed"]);
    expect(mapped[1]?.tools[1]?.error).toBe("nope");
  });

  it("keeps a tool-only assistant turn and marks failures", () => {
    const mapped = mapMessages([
      {
        id: "m1",
        type: "assistant",
        time: { created: 1 },
        error: { type: "x", message: "boom" },
        content: [{ type: "tool", id: "t1", name: "bash", state: { status: "running" } }],
      },
    ]);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]?.status).toBe("failed");
    expect(mapped[0]?.error).toBe("boom");
  });
});

describe("ChatService", () => {
  it("creates a conversation and enforces ownership", async () => {
    const client = fakeClient();
    const service = buildService(client);

    const conversation = await service.create("usr_a");
    expect(conversation.sessionId).toBe("ses_1");
    expect(conversation.directory).toBe(await realpath(os.tmpdir()));

    await expect(service.get("usr_a", "ses_1")).resolves.toMatchObject({
      sessionId: "ses_1",
    });
    await expect(service.get("usr_b", "ses_1")).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "session_not_found",
    );
  });

  it("creates a session on the first prompt and reuses it afterwards", async () => {
    const client = fakeClient();
    const service = buildService(client);

    const first = await service.chat("usr_a", {
      sessionId: null,
      prompt: "Create a REST API",
    });
    expect(first.sessionId).toBe("ses_1");
    expect(first.status).toBe("queued");
    expect(first.messageId).toBe("msg_in");
    expect(client.createSession).toHaveBeenCalledTimes(1);
    expect(client.prompt).toHaveBeenCalledWith("ses_1", "Create a REST API");
    expect(store.get("usr_a", "ses_1")?.lastStatus).toBe("running");
    expect(store.get("usr_a", "ses_1")?.title).toBe("Create a REST API");

    await service.chat("usr_a", { sessionId: "ses_1", prompt: "Now add tests" });
    expect(client.createSession).toHaveBeenCalledTimes(1);
    expect(client.prompt).toHaveBeenCalledTimes(2);
  });

  it("refuses to prompt another user's session", async () => {
    const client = fakeClient();
    const service = buildService(client);
    await service.create("usr_a");

    await expect(
      service.chat("usr_b", { sessionId: "ses_1", prompt: "hijack" }),
    ).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "session_not_found",
    );
    expect(client.prompt).not.toHaveBeenCalled();
  });

  it("marks the conversation busy when OpenCode rejects a prompt", async () => {
    const client = fakeClient({
      prompt: vi.fn(async () => {
        throw new AppError("session_busy");
      }),
    });
    const service = buildService(client);

    await expect(service.chat("usr_a", { sessionId: null, prompt: "hello" })).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "session_busy",
    );
    expect(store.get("usr_a", "ses_1")?.lastStatus).toBe("running");
  });

  it("reports status from active sessions and the real outcome", async () => {
    const client = fakeClient({
      getSession: vi.fn(async () => ({ id: "ses_1", outcome: "succeeded" })),
      activeSessions: vi.fn(async () => ({ ses_1: { type: "running" } })),
    });
    const service = buildService(client);
    await service.create("usr_a");

    await expect(service.status("usr_a", "ses_1")).resolves.toMatchObject({
      status: "running",
      outcome: "succeeded",
    });
    expect(store.get("usr_a", "ses_1")?.lastStatus).toBe("running");

    client.activeSessions.mockResolvedValueOnce({});
    await expect(service.status("usr_a", "ses_1")).resolves.toMatchObject({
      status: "completed",
    });
    expect(store.get("usr_a", "ses_1")?.lastStatus).toBe("completed");
  });

  it("aborts a running task and records the result", async () => {
    const client = fakeClient();
    const service = buildService(client);
    await service.create("usr_a");

    await expect(service.abort("usr_a", "ses_1")).resolves.toEqual({
      aborted: true,
      status: "aborted",
    });
    expect(store.get("usr_a", "ses_1")?.lastStatus).toBe("aborted");
  });

  it("tolerates deleting a session that already vanished upstream", async () => {
    const client = fakeClient({
      deleteSession: vi.fn(async () => {
        throw new AppError("session_not_found");
      }),
    });
    const service = buildService(client);
    await service.create("usr_a");

    await expect(service.remove("usr_a", "ses_1")).resolves.toEqual({ deleted: true });
    expect(store.get("usr_a", "ses_1")).toBeNull();
  });

  it("merges live status into the conversation list", async () => {
    const client = fakeClient();
    const service = buildService(client);
    await service.create("usr_a", { title: "one" });
    await service.create("usr_a", { title: "two" });

    client.activeSessions.mockResolvedValueOnce({ ses_1: { type: "running" } });
    const list = await service.list("usr_a");
    expect(list).toHaveLength(2);
    expect(list.find((item) => item.sessionId === "ses_1")?.status).toBe("running");
  });

  it("keeps listing conversations when OpenCode is offline", async () => {
    const client = fakeClient({
      activeSessions: vi.fn(async () => {
        throw new AppError("opencode_unavailable");
      }),
    });
    const service = buildService(client);
    await service.create("usr_a");

    const list = await service.list("usr_a");
    expect(list).toHaveLength(1);
    expect(list[0]?.status).toBe("idle");
  });

  it("returns message history for the owner only", async () => {
    const client = fakeClient({
      messages: vi.fn(async () => [
        { id: "m1", type: "user", text: "hi", time: { created: 1 } },
        {
          id: "m2",
          type: "assistant",
          time: { created: 2, completed: 3 },
          content: [{ type: "text", text: "hello" }],
        },
      ]),
    });
    const service = buildService(client);
    await service.create("usr_a");

    const messages = await service.messages("usr_a", "ses_1");
    expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);

    await expect(service.messages("usr_b", "ses_1")).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "session_not_found",
    );
  });
});

describe("titleFromPrompt", () => {
  it("normalizes whitespace and truncates long prompts", () => {
    expect(titleFromPrompt("  hello \n world  ")).toBe("hello world");
    const long = "x".repeat(100);
    expect(titleFromPrompt(long).length).toBeLessThanOrEqual(64);
    expect(titleFromPrompt(long).endsWith("…")).toBe(true);
  });
});

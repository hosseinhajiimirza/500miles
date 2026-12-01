import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TravelStore } from "./store";

let store: TravelStore;

beforeEach(() => {
  store = new TravelStore(":memory:");
});

afterEach(() => {
  store.close();
});

describe("TravelStore", () => {
  it("creates and lists conversations for one user", () => {
    const first = store.createConversation("usr_a", "سفر به گیلان");
    const second = store.createConversation("usr_a", "هوای رشت");
    store.createConversation("usr_b", "سفر دیگر");

    const list = store.listConversations("usr_a");
    expect(list.map((item) => item.id).sort()).toEqual([first.id, second.id].sort());
    expect(store.listConversations("usr_b")).toHaveLength(1);
    expect(first.status).toBe("idle");
  });

  it("never returns another user's conversation or messages", () => {
    const conversation = store.createConversation("usr_a", "t");
    store.appendMessage({
      conversationId: conversation.id,
      userId: "usr_a",
      role: "user",
      content: "سلام",
    });

    expect(store.getConversation("usr_b", conversation.id)).toBeNull();
    expect(store.listMessages("usr_b", conversation.id)).toEqual([]);
    expect(store.deleteConversation("usr_b", conversation.id)).toBe(false);
  });

  it("stores messages in order and keeps tool activity", () => {
    const conversation = store.createConversation("usr_a", "t");
    store.appendMessage({
      conversationId: conversation.id,
      userId: "usr_a",
      role: "user",
      content: "برنامه بده",
    });
    store.appendMessage({
      conversationId: conversation.id,
      userId: "usr_a",
      role: "assistant",
      content: "برنامه...",
      status: "completed",
      tools: [
        {
          id: "call_1",
          name: "get_weather",
          label: "آب‌وهوا",
          status: "success",
        },
      ],
    });

    const messages = store.listMessages("usr_a", conversation.id);
    expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(messages[1]?.tools).toEqual([
      { id: "call_1", name: "get_weather", label: "آب‌وهوا", status: "success" },
    ]);
  });

  it("returns only the latest N messages", () => {
    const conversation = store.createConversation("usr_a", "t");
    for (let index = 0; index < 5; index += 1) {
      store.appendMessage({
        conversationId: conversation.id,
        userId: "usr_a",
        role: "user",
        content: `m${index}`,
      });
    }
    const messages = store.listMessages("usr_a", conversation.id, 2);
    expect(messages.map((message) => message.content)).toEqual(["m3", "m4"]);
  });

  it("updates status and title", () => {
    const conversation = store.createConversation("usr_a", "t");
    const updated = store.touch("usr_a", conversation.id, {
      status: "completed",
      title: "سفر رشت",
    });
    expect(updated?.status).toBe("completed");
    expect(updated?.title).toBe("سفر رشت");
    expect(store.touch("usr_b", conversation.id, { status: "error" })).toBeNull();
  });

  it("deletes messages with the conversation", () => {
    const conversation = store.createConversation("usr_a", "t");
    store.appendMessage({
      conversationId: conversation.id,
      userId: "usr_a",
      role: "user",
      content: "x",
    });
    expect(store.deleteConversation("usr_a", conversation.id)).toBe(true);
    expect(store.getConversation("usr_a", conversation.id)).toBeNull();
    expect(store.listMessages("usr_a", conversation.id)).toEqual([]);
  });
});

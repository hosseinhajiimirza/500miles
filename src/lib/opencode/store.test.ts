import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ConversationStore } from "./store";

let store: ConversationStore;

beforeEach(() => {
  store = new ConversationStore(":memory:");
});

afterEach(() => {
  store.close();
});

function create(userId = "usr_a", sessionId = "ses_1") {
  return store.create({
    userId,
    sessionId,
    directory: "/workspace",
    title: "First conversation",
  });
}

describe("ConversationStore", () => {
  it("stores and retrieves a conversation for its owner", () => {
    const created = create();
    expect(created.sessionId).toBe("ses_1");
    expect(created.lastStatus).toBe("idle");
    expect(store.get("usr_a", "ses_1")?.title).toBe("First conversation");
  });

  it("never returns another user's conversation", () => {
    create("usr_a", "ses_1");
    expect(store.get("usr_b", "ses_1")).toBeNull();
    expect(store.list("usr_b")).toEqual([]);
  });

  it("lists only the owner's conversations, newest first", async () => {
    create("usr_a", "ses_1");
    await new Promise((resolve) => setTimeout(resolve, 2));
    store.create({
      userId: "usr_a",
      sessionId: "ses_2",
      directory: "/workspace",
      title: "Second",
    });
    create("usr_b", "ses_3");

    const list = store.list("usr_a");
    expect(list.map((item) => item.sessionId)).toEqual(["ses_2", "ses_1"]);
    expect(list[0]?.title).toBe("Second");
  });

  it("updates status, outcome and title", () => {
    create();
    const updated = store.update("usr_a", "ses_1", {
      status: "completed",
      outcome: "succeeded",
      title: "Renamed",
    });
    expect(updated?.lastStatus).toBe("completed");
    expect(updated?.lastOutcome).toBe("succeeded");
    expect(updated?.title).toBe("Renamed");
  });

  it("does not update other users' rows", () => {
    create("usr_a", "ses_1");
    expect(store.update("usr_b", "ses_1", { status: "completed" })).toBeNull();
  });

  it("keeps updatedAt when touch is false", () => {
    const created = create();
    store.update("usr_a", "ses_1", { status: "running", touch: false });
    expect(store.get("usr_a", "ses_1")?.updatedAt).toBe(created.updatedAt);
  });

  it("deletes only for the owner", () => {
    create("usr_a", "ses_1");
    expect(store.delete("usr_b", "ses_1")).toBe(false);
    expect(store.delete("usr_a", "ses_1")).toBe(true);
    expect(store.get("usr_a", "ses_1")).toBeNull();
  });

  it("is idempotent when inserting the same session twice", () => {
    const first = create();
    const second = create();
    expect(second.createdAt).toBe(first.createdAt);
    expect(store.list("usr_a")).toHaveLength(1);
  });
});

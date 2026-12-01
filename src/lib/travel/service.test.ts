import { describe, expect, it, vi } from "vitest";
import type { ChatModel, ToolRunner, TravelEvent } from "./types";
import { TravelService, titleFromPrompt } from "./service";
import { TravelStore } from "./store";
import { makeTravelConfig } from "./tests/helpers";
import { AppError } from "@/lib/opencode/errors";

type Round = { text?: string; toolCalls?: { id: string; name: string; arguments: string }[] };

function fakeModel(rounds: Round[], guard = '{"scope":"travel"}'): ChatModel {
  let index = 0;
  return {
    model: "fake-model",
    completeJson: vi.fn(async () => guard),
    stream: vi.fn(async ({ onDelta }) => {
      const round = rounds[Math.min(index, rounds.length - 1)] ?? {};
      index += 1;
      if (round.text) onDelta?.(round.text);
      return { text: round.text ?? "", toolCalls: round.toolCalls ?? [] };
    }),
  };
}

function fakeTools(): ToolRunner {
  return {
    specs: [
      {
        type: "function",
        function: { name: "get_weather", description: "weather", parameters: {} },
      },
    ],
    label: () => "آب‌وهوا",
    run: vi.fn(async () => ({ ok: true, summary: "هوا: بارانی، ۱۲ درجه" })),
  };
}

function makeService(model: ChatModel, tools = fakeTools()) {
  const store = new TravelStore(":memory:");
  const service = new TravelService({
    model,
    guardModel: model,
    tools,
    store,
    config: makeTravelConfig(),
  });
  return { service, store };
}

async function run(
  service: TravelService,
  prompt: string,
  options: { userId?: string; sessionId?: string | null } = {},
): Promise<TravelEvent[]> {
  const events: TravelEvent[] = [];
  await service.run({
    userId: options.userId ?? "usr_a",
    sessionId: options.sessionId ?? null,
    prompt,
    emit: (event) => events.push(event),
  });
  return events;
}

describe("TravelService", () => {
  it("runs tools and streams a completed answer", async () => {
    const tools = fakeTools();
    const model = fakeModel([
      { toolCalls: [{ id: "call_1", name: "get_weather", arguments: '{"place":"رشت"}' }] },
      { text: "برنامهٔ دو روزهٔ رشت آماده است." },
    ]);
    const { service, store } = makeService(model, tools);

    const events = await run(service, "یک برنامهٔ ۲ روزه برای رشت بده");

    expect(events[0]?.type).toBe("meta");
    expect(events.some((event) => event.type === "tool" && event.status === "started")).toBe(
      true,
    );
    expect(events.some((event) => event.type === "tool" && event.status === "success")).toBe(
      true,
    );
    expect(
      events.filter((event) => event.type === "text-delta").map((event) => event.delta).join(""),
    ).toContain("برنامهٔ دو روزه");
    expect(events.at(-1)).toMatchObject({ type: "done", status: "completed" });

    expect(tools.run).toHaveBeenCalledWith(
      "get_weather",
      '{"place":"رشت"}',
      undefined,
    );

    const meta = events.find((event) => event.type === "meta");
    const sessionId = meta && meta.type === "meta" ? meta.sessionId : "";
    const messages = store.listMessages("usr_a", sessionId);
    expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(messages[1]?.tools[0]).toMatchObject({ name: "get_weather", status: "success" });
    expect(store.getConversation("usr_a", sessionId)?.status).toBe("completed");
  });

  it("refuses off-topic requests without calling the model twice", async () => {
    const model = fakeModel([{ text: "نباید اجرا شود" }], '{"scope":"off_topic"}');
    const { service, store } = makeService(model);

    const events = await run(service, "یک تابع پایتون برای من بنویس");

    expect(events.some((event) => event.type === "guard")).toBe(true);
    expect(model.stream).not.toHaveBeenCalled();
    expect(
      events.filter((event) => event.type === "text-delta").map((event) => event.delta).join(""),
    ).toContain("راهنمای سفر");

    const meta = events.find((event) => event.type === "meta");
    const sessionId = meta && meta.type === "meta" ? meta.sessionId : "";
    expect(store.listMessages("usr_a", sessionId)).toHaveLength(2);
    expect(events.at(-1)).toMatchObject({ type: "done", status: "completed" });
  });

  it("keeps partial text when the run is aborted", async () => {
    const model: ChatModel = {
      model: "fake",
      completeJson: vi.fn(async () => '{"scope":"travel"}'),
      stream: vi.fn(async ({ onDelta }) => {
        onDelta?.("نیمهٔ پاسخ");
        throw new DOMException("Aborted", "AbortError");
      }),
    };
    const { service, store } = makeService(model);

    const events = await run(service, "برنامه بده");
    expect(events.at(-1)).toMatchObject({ type: "done", status: "aborted" });

    const meta = events.find((event) => event.type === "meta");
    const sessionId = meta && meta.type === "meta" ? meta.sessionId : "";
    const messages = store.listMessages("usr_a", sessionId);
    expect(messages[1]?.content).toBe("نیمهٔ پاسخ");
    expect(messages[1]?.status).toBe("aborted");
    expect(store.getConversation("usr_a", sessionId)?.status).toBe("aborted");
  });

  it("enforces ownership of conversations", async () => {
    const { service, store } = makeService(fakeModel([{ text: "پاسخ" }]));
    const events = await run(service, "سفر به رشت");
    const meta = events.find((event) => event.type === "meta");
    const sessionId = meta && meta.type === "meta" ? meta.sessionId : "";

    expect(service.list("usr_b")).toEqual([]);
    expect(() => service.messages("usr_b", sessionId)).toThrowError();
    expect(() => service.remove("usr_b", sessionId)).toThrowError(AppError);

    expect(service.list("usr_a")).toHaveLength(1);
    expect(service.messages("usr_a", sessionId).map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(service.remove("usr_a", sessionId)).toEqual({ deleted: true });
    expect(store.listConversations("usr_a")).toEqual([]);
  });

  it("reuses an existing conversation for follow-up questions", async () => {
    const { service } = makeService(fakeModel([{ text: "پاسخ اول" }, { text: "پاسخ دوم" }]));
    const first = await run(service, "سفر به رشت");
    const meta = first.find((event) => event.type === "meta");
    const sessionId = meta && meta.type === "meta" ? meta.sessionId : "";

    const second = await run(service, "و لاهیجان؟", { sessionId });
    const secondMeta = second.find((event) => event.type === "meta");
    expect(secondMeta && secondMeta.type === "meta" ? secondMeta.sessionId : "").toBe(
      sessionId,
    );
    expect(service.messages("usr_a", sessionId).map((message) => message.text)).toEqual([
      "سفر به رشت",
      "پاسخ اول",
      "و لاهیجان؟",
      "پاسخ دوم",
    ]);
  });
});

describe("titleFromPrompt", () => {
  it("normalizes and truncates titles", () => {
    expect(titleFromPrompt("  سفر   به رشت ")).toBe("سفر به رشت");
    expect(titleFromPrompt("x".repeat(90)).length).toBeLessThanOrEqual(60);
  });
});

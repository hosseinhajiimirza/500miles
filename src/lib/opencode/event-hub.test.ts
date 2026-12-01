import { afterEach, describe, expect, it, vi } from "vitest";
import { EventHub } from "./event-hub";
import type { HubEvent } from "@/lib/chat-types";
import type { OpenCodeEvent } from "./types";

type FakeSource = {
  client: { events: (signal: AbortSignal) => AsyncGenerator<OpenCodeEvent> };
  calls: () => number;
};

function makeSource(script: (signal: AbortSignal) => AsyncGenerator<OpenCodeEvent>): FakeSource {
  let calls = 0;
  return {
    client: {
      events: (signal: AbortSignal) => {
        calls += 1;
        return script(signal);
      },
    },
    calls: () => calls,
  };
}

/** Emits a few session events, then stays open until aborted. */
function streamingSource(): FakeSource {
  return makeSource(async function* (signal) {
    yield { type: "server.connected", data: {} };
    yield {
      type: "session.text.delta",
      created: 1,
      data: { sessionID: "ses_a", assistantMessageID: "m1", ordinal: 0, delta: "A" },
    };
    yield {
      type: "session.text.delta",
      created: 2,
      data: { sessionID: "ses_b", assistantMessageID: "m2", ordinal: 0, delta: "B" },
    };
    await new Promise<void>((resolve) => {
      if (signal.aborted) resolve();
      else signal.addEventListener("abort", () => resolve(), { once: true });
    });
  });
}

let hub: EventHub | null = null;

afterEach(() => {
  hub?.reset();
  hub = null;
});

describe("EventHub", () => {
  it("opens exactly one upstream connection for many subscribers", async () => {
    const source = streamingSource();
    hub = new EventHub(source.client, { graceMs: 0, heartbeatMs: 0 });

    const a: HubEvent[] = [];
    const b: HubEvent[] = [];
    hub.subscribe({ sessionId: "ses_a", send: (event) => a.push(event) });
    hub.subscribe({ sessionId: "ses_b", send: (event) => b.push(event) });

    await vi.waitFor(() => expect(source.calls()).toBe(1));
    await vi.waitFor(() =>
      expect(a.some((event) => event.type === "text-delta")).toBe(true),
    );
    await vi.waitFor(() =>
      expect(b.some((event) => event.type === "text-delta")).toBe(true),
    );
    expect(source.calls()).toBe(1);
    expect(hub.subscriberCount).toBe(2);
  });

  it("filters events by session id", async () => {
    const source = streamingSource();
    hub = new EventHub(source.client, { graceMs: 0, heartbeatMs: 0 });

    const a: HubEvent[] = [];
    hub.subscribe({ sessionId: "ses_a", send: (event) => a.push(event) });

    await vi.waitFor(() =>
      expect(a.some((event) => event.type === "text-delta")).toBe(true),
    );
    const deltas = a.filter(
      (event): event is Extract<HubEvent, { type: "text-delta" }> =>
        event.type === "text-delta",
    );
    expect(deltas).toHaveLength(1);
    expect(deltas[0]?.delta).toBe("A");
  });

  it("unsubscribes and closes the upstream after the grace period", async () => {
    const source = streamingSource();
    hub = new EventHub(source.client, { graceMs: 5, heartbeatMs: 0 });

    const received: HubEvent[] = [];
    const unsubscribe = hub.subscribe({
      sessionId: "ses_a",
      send: (event) => received.push(event),
    });

    await vi.waitFor(() => expect(source.calls()).toBe(1));
    unsubscribe();
    expect(hub.subscriberCount).toBe(0);

    await vi.waitFor(() => expect(hub?.subscriberCount).toBe(0));
  });

  it("reconnects after the upstream stream fails", async () => {
    let attempts = 0;
    const source = makeSource(async function* () {
      attempts += 1;
      yield { type: "server.connected", data: {} };
      if (attempts === 1) throw new Error("stream reset");
      await new Promise<void>(() => undefined);
    });

    hub = new EventHub(source.client, {
      graceMs: 0,
      heartbeatMs: 0,
      reconnectBaseMs: 5,
      reconnectMaxMs: 10,
    });
    hub.subscribe({ sessionId: "ses_a", send: () => undefined });

    await vi.waitFor(() => expect(source.calls()).toBeGreaterThanOrEqual(2), {
      timeout: 1_000,
    });
  });

  it("forwards heartbeats to subscribers", async () => {
    const source = streamingSource();
    hub = new EventHub(source.client, { graceMs: 0, heartbeatMs: 10 });

    const received: HubEvent[] = [];
    hub.subscribe({ sessionId: "ses_a", send: (event) => received.push(event) });

    await vi.waitFor(() =>
      expect(received.some((event) => event.type === "heartbeat")).toBe(true),
    );
  });

  it("drops a subscriber whose stream throws", async () => {
    const source = streamingSource();
    hub = new EventHub(source.client, { graceMs: 0, heartbeatMs: 0 });

    const good: HubEvent[] = [];
    hub.subscribe({
      sessionId: "ses_a",
      send: () => {
        throw new Error("closed");
      },
    });
    hub.subscribe({ sessionId: "ses_a", send: (event) => good.push(event) });

    await vi.waitFor(() => expect(hub?.subscriberCount).toBe(1));
    await vi.waitFor(() =>
      expect(good.some((event) => event.type === "text-delta")).toBe(true),
    );
  });
});

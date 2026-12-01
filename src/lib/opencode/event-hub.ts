/**
 * A single shared upstream connection to the OpenCode global event stream,
 * fanned out to any number of SSE subscribers.
 *
 * Why: OpenCode's `/api/event` stream is global, so opening one connection per
 * browser tab would duplicate traffic and load. The hub keeps exactly one
 * connection per server process, filters by session id, reconnects with
 * exponential backoff, and closes the upstream shortly after the last
 * subscriber leaves.
 */

import type { HubEvent } from "@/lib/chat-types";
import { OpenCodeClient } from "./client";
import { isAppError } from "./errors";
import { mapOpenCodeEvent } from "./events";
import type { OpenCodeEvent } from "./types";

export type HubSubscriber = {
  sessionId: string;
  send: (event: HubEvent) => void;
};

type Options = {
  graceMs?: number;
  heartbeatMs?: number;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
};

export class EventHub {
  private readonly client: Pick<OpenCodeClient, "events">;
  private readonly graceMs: number;
  private readonly heartbeatMs: number;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;

  private readonly subscribers = new Set<HubSubscriber>();
  private controller: AbortController | null = null;
  private loop: Promise<void> | null = null;
  private graceTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryResolve: (() => void) | null = null;
  private attempts = 0;

  /** Number of upstream connections opened so far (observability + tests). */
  upstreamConnections = 0;

  constructor(client: Pick<OpenCodeClient, "events">, options: Options = {}) {
    this.client = client;
    this.graceMs = options.graceMs ?? 30_000;
    this.heartbeatMs = options.heartbeatMs ?? 15_000;
    this.reconnectBaseMs = options.reconnectBaseMs ?? 1_000;
    this.reconnectMaxMs = options.reconnectMaxMs ?? 30_000;
  }

  get subscriberCount(): number {
    return this.subscribers.size;
  }

  /** Registers a subscriber; returns the unsubscribe function. */
  subscribe(subscriber: HubSubscriber): () => void {
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
    this.subscribers.add(subscriber);
    this.ensureLoop();
    return () => this.unsubscribe(subscriber);
  }

  private unsubscribe(subscriber: HubSubscriber): void {
    this.subscribers.delete(subscriber);
    if (this.subscribers.size === 0 && !this.graceTimer) {
      this.graceTimer = setTimeout(() => {
        this.graceTimer = null;
        this.stop();
      }, this.graceMs);
    }
  }

  private ensureLoop(): void {
    if (this.loop || this.subscribers.size === 0) return;
    this.loop = this.run().finally(() => {
      this.loop = null;
      // A subscriber may have arrived while the loop was shutting down.
      if (this.subscribers.size > 0) this.ensureLoop();
    });
  }

  private async run(): Promise<void> {
    this.startHeartbeat();
    try {
      while (this.subscribers.size > 0) {
        const controller = new AbortController();
        this.controller = controller;
        this.upstreamConnections += 1;

        try {
          for await (const event of this.client.events(controller.signal)) {
            if (controller.signal.aborted) return;
            this.attempts = 0;
            this.dispatch(event);
          }
          if (!controller.signal.aborted) {
            this.broadcast({
              type: "connection",
              state: "disconnected",
              message: "The OpenCode event stream ended.",
              at: Date.now(),
            });
          }
        } catch (error) {
          if (controller.signal.aborted) return;
          this.broadcast({
            type: "connection",
            state: "disconnected",
            message: isAppError(error) ? error.message : "The event stream failed.",
            at: Date.now(),
          });
        } finally {
          if (this.controller === controller) this.controller = null;
        }

        if (this.subscribers.size === 0) break;

        const delay = Math.min(
          this.reconnectMaxMs,
          this.reconnectBaseMs * 2 ** Math.min(this.attempts, 5),
        );
        this.attempts += 1;
        await this.sleep(delay);
      }
    } finally {
      this.stopHeartbeat();
    }
  }

  private dispatch(event: OpenCodeEvent): void {
    const sessionId =
      typeof event.data?.sessionID === "string" ? event.data.sessionID : null;

    if (!sessionId) {
      if (event.type === "server.connected") {
        this.broadcast({
          type: "connection",
          state: "connected",
          at: event.created ?? Date.now(),
        });
      }
      return;
    }

    const mapped = mapOpenCodeEvent(event);
    if (!mapped) return;
    this.broadcast(mapped, sessionId);
  }

  private broadcast(event: HubEvent, sessionId?: string): void {
    for (const subscriber of [...this.subscribers]) {
      if (sessionId && subscriber.sessionId !== sessionId) continue;
      try {
        subscriber.send(event);
      } catch {
        // The stream is gone (client disconnected); drop the subscriber.
        this.unsubscribe(subscriber);
      }
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer || this.heartbeatMs <= 0) return;
    this.heartbeatTimer = setInterval(() => {
      this.broadcast({ type: "heartbeat", at: Date.now() });
    }, this.heartbeatMs);
    // Do not keep the Node process alive just for the heartbeat.
    this.heartbeatTimer.unref?.();
  }

  private stopHeartbeat(): void {
    if (!this.heartbeatTimer) return;
    clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => {
      this.retryResolve = resolve;
      this.retryTimer = setTimeout(() => {
        this.retryTimer = null;
        this.retryResolve = null;
        resolve();
      }, ms);
      this.retryTimer.unref?.();
    });
  }

  private stopRetryWait(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const resolve = this.retryResolve;
    this.retryResolve = null;
    resolve?.();
  }

  /** Closes the upstream connection immediately (grace period expired). */
  stop(): void {
    this.stopRetryWait();
    this.stopHeartbeat();
    this.controller?.abort();
    this.controller = null;
    this.attempts = 0;
  }

  /** Test-only: force-close and forget subscribers. */
  reset(): void {
    this.stop();
    this.subscribers.clear();
    if (this.graceTimer) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
  }
}

const globalKey = "__milesEventHub" as const;
type GlobalWithHub = typeof globalThis & { [globalKey]?: EventHub };

export function getEventHub(): EventHub {
  const scope = globalThis as GlobalWithHub;
  scope[globalKey] ??= new EventHub(new OpenCodeClient());
  return scope[globalKey];
}

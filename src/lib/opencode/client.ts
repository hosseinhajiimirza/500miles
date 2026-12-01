/**
 * Reusable OpenCode HTTP client.
 *
 * - native `fetch` only (no SDK, no extra dependencies)
 * - optional HTTP Basic auth, credentials never leave the server
 * - per-request timeouts, merged with an optional caller signal
 * - consistent AppError mapping for connection, auth, timeout and upstream errors
 * - defensive response validation (tolerates additive API changes)
 */

import { getConfig, type OpenCodeConfig, type OpenCodeModelRef } from "./config";
import { AppError } from "./errors";
import { parseSSE } from "./sse";
import type {
  ActiveSessions,
  OpenCodeEvent,
  OpenCodeMessage,
  OpenCodeSession,
  ServerInfo,
} from "./types";

type FetchLike = typeof fetch;

type RequestOptions = {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === "string" ? value : undefined;
}

/** Some endpoints wrap payloads in `{ data }`, others return them directly. */
function unwrap(payload: unknown): unknown {
  if (isRecord(payload) && "data" in payload) return payload.data;
  return payload;
}

function invalidResponse(detail: string): AppError {
  return new AppError("invalid_response", { details: { detail } });
}

export class OpenCodeClient {
  private readonly config: OpenCodeConfig;
  private readonly fetchImpl: FetchLike;

  constructor(config: OpenCodeConfig = getConfig(), fetchImpl: FetchLike = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      accept: "application/json",
      ...(this.config.authorization ? { authorization: this.config.authorization } : {}),
      ...extra,
    };
  }

  private buildSignal(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
    const timeout = AbortSignal.timeout(timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  private mapFetchError(error: unknown, signal: AbortSignal | undefined): AppError {
    if (error instanceof AppError) return error;
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError") {
      return new AppError("opencode_timeout");
    }
    if (name === "AbortError") {
      if (signal?.aborted) {
        // The caller went away; not an upstream failure.
        return new AppError("upstream_error", {
          status: 499,
          message: "The request was cancelled.",
        });
      }
      return new AppError("opencode_timeout");
    }
    return new AppError("opencode_unavailable");
  }

  /**
   * Performs one JSON request. `204 No Content` resolves to undefined.
   * Upstream bodies are parsed but never forwarded to the browser.
   */
  async request<T = unknown>(pathname: string, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", body, signal, timeoutMs = this.config.requestTimeoutMs } = options;
    const url = `${this.config.baseUrl}${pathname}`;
    const controller = this.buildSignal(signal, timeoutMs);

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method,
        headers: this.headers(
          body === undefined ? undefined : { "content-type": "application/json" },
        ),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller,
        cache: "no-store",
      });
    } catch (error) {
      throw this.mapFetchError(error, signal);
    }

    if (response.status === 204) {
      await response.body?.cancel().catch(() => undefined);
      return undefined as T;
    }

    const text = await response.text().catch(() => "");

    if (!response.ok) {
      // Never surface the raw body: it may contain provider details.
      const status = response.status;
      if (status === 401 || status === 403) {
        throw new AppError("opencode_auth_failed", {
          details: { upstreamStatus: status },
        });
      }
      if (status === 404) {
        throw new AppError("session_not_found");
      }
      if (status === 409) {
        throw new AppError("session_busy");
      }
      if (status === 429) {
        const retryAfter = Number.parseInt(response.headers.get("retry-after") ?? "", 10);
        throw new AppError("upstream_error", {
          message: "The OpenCode server is rate limiting requests.",
          status: 429,
          retryAfterSeconds: Number.isFinite(retryAfter) ? retryAfter : 30,
        });
      }
      throw new AppError("upstream_error", {
        status: status >= 500 ? 502 : 400,
        details: { upstreamStatus: status },
      });
    }

    if (text.trim() === "") return undefined as T;

    try {
      return JSON.parse(text) as T;
    } catch {
      throw invalidResponse("response was not valid JSON");
    }
  }

  /** Liveness probe; defaults to the configured request timeout. */
  async info(timeoutMs = this.config.requestTimeoutMs): Promise<ServerInfo> {
    const payload = await this.request<unknown>("/api/info", { timeoutMs });
    if (!isRecord(payload)) throw invalidResponse("server info was not an object");
    return {
      ...(readString(payload, "version") ? { version: readString(payload, "version") } : {}),
      ...(readString(payload, "url") ? { url: readString(payload, "url") } : {}),
    };
  }

  async createSession(input: {
    directory: string;
    title?: string;
    model?: OpenCodeModelRef;
  }): Promise<OpenCodeSession> {
    const payload = await this.request<unknown>("/api/session", {
      method: "POST",
      body: {
        location: { directory: input.directory },
        ...(input.title ? { title: input.title } : {}),
        ...(input.model ? { model: input.model } : {}),
      },
    });

    const data = unwrap(payload);
    if (!isRecord(data)) throw invalidResponse("session payload was not an object");
    const id = readString(data, "id");
    if (!id) throw invalidResponse("session payload had no id");

    return {
      id,
      ...(readString(data, "title") ? { title: readString(data, "title") } : {}),
      ...(isRecord(data.time) ? { time: data.time as OpenCodeSession["time"] } : {}),
      ...(isRecord(data.location) && readString(data.location, "directory")
        ? { location: { directory: readString(data.location, "directory") as string } }
        : {}),
    };
  }

  async getSession(sessionId: string): Promise<OpenCodeSession> {
    const payload = await this.request<unknown>(
      `/api/session/${encodeURIComponent(sessionId)}`,
    );
    const data = unwrap(payload);
    if (!isRecord(data)) throw invalidResponse("session payload was not an object");

    const id = readString(data, "id");
    if (!id) throw invalidResponse("session payload had no id");

    const outcome = readString(data, "outcome");
    return {
      id,
      ...(readString(data, "title") ? { title: readString(data, "title") } : {}),
      ...(outcome === "succeeded" || outcome === "failed" || outcome === "interrupted"
        ? { outcome }
        : {}),
      ...(isRecord(data.time) ? { time: data.time as OpenCodeSession["time"] } : {}),
      ...(isRecord(data.location) && readString(data.location, "directory")
        ? { location: { directory: readString(data.location, "directory") as string } }
        : {}),
    };
  }

  async deleteSession(sessionId: string): Promise<void> {
    await this.request<void>(`/api/session/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    });
  }

  /** Queues a user message and starts the agent (unless it is already busy). */
  async prompt(
    sessionId: string,
    text: string,
    signal?: AbortSignal,
  ): Promise<{ messageId?: string }> {
    const payload = await this.request<unknown>(
      `/api/session/${encodeURIComponent(sessionId)}/prompt`,
      { method: "POST", body: { text }, signal },
    );
    const data = unwrap(payload);
    if (!isRecord(data)) return {};
    return readString(data, "id") ? { messageId: readString(data, "id") } : {};
  }

  async messages(
    sessionId: string,
    options: { order?: "asc" | "desc"; limit?: number } = {},
  ): Promise<OpenCodeMessage[]> {
    const query = new URLSearchParams();
    query.set("order", options.order ?? "asc");
    if (options.limit) query.set("limit", String(options.limit));

    const payload = await this.request<unknown>(
      `/api/session/${encodeURIComponent(sessionId)}/message?${query.toString()}`,
    );
    const data = unwrap(payload);
    if (!Array.isArray(data)) throw invalidResponse("message list was not an array");

    return data.flatMap((item): OpenCodeMessage[] => {
      if (!isRecord(item)) return [];
      const id = readString(item, "id");
      const type = readString(item, "type");
      if (!id || !type) return [];
      return [
        {
          id,
          type,
          ...(isRecord(item.time)
            ? { time: item.time as OpenCodeMessage["time"] }
            : {}),
          ...(readString(item, "text") !== undefined
            ? { text: readString(item, "text") }
            : {}),
          ...(Array.isArray(item.content) ? { content: item.content } : {}),
          ...(readString(item, "finish") ? { finish: readString(item, "finish") } : {}),
          ...(isRecord(item.error) ? { error: item.error as OpenCodeMessage["error"] } : {}),
        },
      ];
    });
  }

  async interrupt(sessionId: string): Promise<{ interrupted: boolean }> {
    const payload = await this.request<unknown>(
      `/api/session/${encodeURIComponent(sessionId)}/interrupt`,
      { method: "POST" },
    );
    if (!isRecord(payload) || typeof payload.interrupted !== "boolean") {
      throw invalidResponse("interrupt payload was not valid");
    }
    return { interrupted: payload.interrupted };
  }

  /** Map of session id → running status for the whole server. */
  async activeSessions(): Promise<ActiveSessions> {
    const payload = await this.request<unknown>("/api/session/active");
    const data = unwrap(payload);
    if (!isRecord(data)) throw invalidResponse("active sessions payload was not an object");

    const result: ActiveSessions = {};
    for (const [sessionId, status] of Object.entries(data)) {
      if (isRecord(status) && status.type === "running") {
        result[sessionId] = { type: "running" };
      }
    }
    return result;
  }

  /**
   * Subscribes to the global event stream and yields decoded events.
   * The caller owns the single upstream connection (see EventHub).
   */
  async *events(signal: AbortSignal): AsyncGenerator<OpenCodeEvent> {
    const url = `${this.config.baseUrl}/api/event`;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers: this.headers({ accept: "text/event-stream", "cache-control": "no-cache" }),
        signal,
        cache: "no-store",
      });
    } catch (error) {
      throw this.mapFetchError(error, signal);
    }

    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => undefined);
      if (response.status === 401 || response.status === 403) {
        throw new AppError("opencode_auth_failed");
      }
      throw new AppError("stream_error", {
        details: { upstreamStatus: response.status },
      });
    }

    for await (const message of parseSSE(response.body, signal)) {
      const raw = message.data.trim();
      if (!raw || raw === "[DONE]") continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue; // Ignore malformed frames instead of killing the stream.
      }
      if (!isRecord(parsed)) continue;
      const type = readString(parsed, "type");
      if (!type) continue;
      yield {
        type,
        ...(readString(parsed, "id") ? { id: readString(parsed, "id") } : {}),
        ...(typeof parsed.created === "number" ? { created: parsed.created } : {}),
        ...(isRecord(parsed.data) ? { data: parsed.data } : {}),
      };
    }
  }
}

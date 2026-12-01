/**
 * Streaming client for the OpenCode inference API (OpenAI-compatible).
 *
 * - native fetch only
 * - Server-Sent Events parsing with tool-call delta aggregation
 * - timeouts, consistent AppError mapping, no key leakage in errors
 */

import { AppError } from "@/lib/opencode/errors";
import { parseSSE } from "@/lib/opencode/sse";
import type { ApiToolCall, ChatModel, ModelMessage, ToolCall, ToolSpec } from "./types";

type FetchLike = typeof fetch;

type Options = {
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  userAgent?: string;
  fetchImpl?: FetchLike;
};

type StreamInput = {
  messages: ModelMessage[];
  tools: ToolSpec[];
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  toolChoice?: "auto" | "none";
  temperature?: number;
  /** Stable per-conversation id; sent as `x-opencode-session` on Go. */
  sessionId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mapFetchError(error: unknown, external?: AbortSignal): AppError {
  if (error instanceof AppError) return error;
  const name = error instanceof Error ? error.name : "";
  if (name === "TimeoutError") return new AppError("assistant_timeout");
  if (name === "AbortError") {
    return external?.aborted
      ? new AppError("upstream_error", { status: 499, message: "Cancelled." })
      : new AppError("assistant_timeout");
  }
  return new AppError("assistant_unavailable");
}

function mapStatus(status: number): AppError {
  if (status === 401 || status === 403) {
    return new AppError("assistant_auth_failed", {
      message: "The AI provider rejected the API key. Check OPENCODE_API_KEY.",
      details: { upstreamStatus: status },
    });
  }
  if (status === 429) {
    return new AppError("rate_limited", {
      message: "The AI provider is rate limiting requests.",
      retryAfterSeconds: 15,
      details: { upstreamStatus: status },
    });
  }
  if (status === 402) {
    return new AppError("insufficient_credits", {
      message:
        "The OpenCode Console balance is empty. If you have an OpenCode Go subscription, set TRAVEL_INFERENCE_URL=https://opencode.ai/inference/go/openai/v1; otherwise top up Console credits.",
      details: { upstreamStatus: status },
    });
  }
  if (status === 404) {
    return new AppError("assistant_unavailable", {
      message:
        "The AI model or endpoint was not found. Check TRAVEL_MODEL and TRAVEL_INFERENCE_URL (Console vs Go).",
      details: { upstreamStatus: status },
    });
  }
  if (status === 400 || status === 422) {
    return new AppError("upstream_error", {
      message:
        "The AI provider rejected the request. Check TRAVEL_MODEL, the endpoint (Console vs Go), and whether the model supports tool calling.",
      details: { upstreamStatus: status },
    });
  }
  if (status >= 500) {
    return new AppError("assistant_unavailable", {
      message: "The AI provider is currently unavailable.",
      details: { upstreamStatus: status },
    });
  }
  return new AppError("upstream_error", {
    status,
    details: { upstreamStatus: status },
  });
}

/** Removes likely secrets before anything is printed. */
function redact(value: string): string {
  return value
    .replace(/sk-[A-Za-z0-9_-]{6,}/g, "sk-***")
    .replace(/Bearer\s+[^\s"']+/gi, "Bearer ***")
    .replace(/(api[-_]?key\\?"?\s*[:=]\s*\\?")[^"\\]+/gi, "$1***");
}

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

type UpstreamError = {
  status: number;
  message?: string;
  body?: string;
};

/** Reads (and redacts) the provider's error body so logs are actionable. */
async function readUpstreamError(response: Response): Promise<UpstreamError> {
  let text = "";
  try {
    text = await response.text();
  } catch {
    text = "";
  }

  let message: string | undefined;
  if (text) {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (isRecord(parsed)) {
        const error = isRecord(parsed.error) ? parsed.error : null;
        const candidate = error?.message ?? parsed.message ?? parsed.detail;
        if (typeof candidate === "string") message = truncate(redact(candidate), 300);
      }
    } catch {
      message = truncate(redact(text), 300);
    }
  }

  return {
    status: response.status,
    ...(message ? { message } : {}),
    ...(text ? { body: truncate(redact(text), 500) } : {}),
  };
}

function logUpstreamError(info: UpstreamError, context: { endpoint: string; model: string }): void {
  console.error(
    "[travel:model]",
    JSON.stringify({
      status: info.status,
      model: context.model,
      endpoint: context.endpoint,
      upstreamMessage: info.message ?? null,
      upstreamBody: info.body ?? null,
    }),
  );
}

function mapUpstream(info: UpstreamError): AppError {
  const appError = mapStatus(info.status);
  if (info.message && isRecord(appError.details) && typeof appError.details === "object") {
    // The sanitized provider message is useful in the API response/log, but the
    // UI shows a generic, localized message for this code.
    return new AppError(appError.code, {
      message: appError.message,
      status: appError.status,
      details: {
        ...(appError.details as Record<string, unknown>),
        upstreamMessage: info.message,
      },
    });
  }
  return appError;
}

function endpointHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "invalid";
  }
}

export class OpenAICompatibleModel implements ChatModel {
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly sendSessionHeader: boolean;
  private readonly fetchImpl: FetchLike;

  constructor(options: Options) {
    this.model = options.model;
    this.baseUrl = options.baseUrl;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs;
    this.userAgent = options.userAgent ?? "500miles-travel-assistant/1.0";
    // OpenCode Go requires a stable session id for routing/prompt caching.
    this.sendSessionHeader = /\/inference\/go(\/|$)/.test(options.baseUrl);
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private headers(sessionId?: string): Record<string, string> {
    return {
      authorization: `Bearer ${this.apiKey}`,
      "content-type": "application/json",
      accept: "application/json",
      "user-agent": this.userAgent,
      ...(this.sendSessionHeader && sessionId
        ? { "x-opencode-session": sessionId }
        : {}),
    };
  }

  private signalWithTimeout(signal?: AbortSignal): AbortSignal {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    return signal ? AbortSignal.any([signal, timeout]) : timeout;
  }

  async stream(input: StreamInput): Promise<{
    text: string;
    toolCalls: ToolCall[];
    finishReason?: string;
  }> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: input.messages,
      stream: true,
      temperature: input.temperature ?? 0.4,
      ...(input.tools.length > 0
        ? { tools: input.tools, tool_choice: input.toolChoice ?? "auto" }
        : {}),
    };

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(input.sessionId),
        body: JSON.stringify(body),
        signal: this.signalWithTimeout(input.signal),
        cache: "no-store",
      });
    } catch (error) {
      console.error(
        "[travel:model] fetch failed",
        JSON.stringify({
          model: this.model,
          endpoint: endpointHost(this.baseUrl),
          name: error instanceof Error ? error.name : "unknown",
          cause:
            error instanceof Error && error.cause instanceof Error
              ? error.cause.message
              : null,
        }),
      );
      throw mapFetchError(error, input.signal);
    }

    if (!response.ok) {
      const info = await readUpstreamError(response);
      logUpstreamError(info, { endpoint: endpointHost(this.baseUrl), model: this.model });
      throw mapUpstream(info);
    }
    if (!response.body) throw new AppError("assistant_unavailable");

    let text = "";
    let finishReason: string | undefined;
    const calls = new Map<number, { id: string; name: string; arguments: string }>();

    for await (const frame of parseSSE(response.body, input.signal)) {
      const raw = frame.data.trim();
      if (!raw || raw === "[DONE]") continue;

      let chunk: unknown;
      try {
        chunk = JSON.parse(raw);
      } catch {
        continue;
      }
      // Some gateways report failures as an in-band error frame.
      if (isRecord(chunk) && isRecord(chunk.error)) {
        const message =
          typeof chunk.error.message === "string" ? chunk.error.message : undefined;
        const info: UpstreamError = {
          status: 502,
          ...(message ? { message: truncate(redact(message), 300) } : {}),
          body: truncate(redact(JSON.stringify(chunk)), 500),
        };
        logUpstreamError(info, { endpoint: endpointHost(this.baseUrl), model: this.model });
        throw mapUpstream(info);
      }
      if (!isRecord(chunk) || !Array.isArray(chunk.choices)) continue;

      const choice = chunk.choices[0];
      if (!isRecord(choice)) continue;
      if (typeof choice.finish_reason === "string") finishReason = choice.finish_reason;

      const delta = isRecord(choice.delta) ? choice.delta : null;
      if (!delta) continue;

      if (typeof delta.content === "string" && delta.content.length > 0) {
        text += delta.content;
        input.onDelta?.(delta.content);
      }

      if (Array.isArray(delta.tool_calls)) {
        for (const rawCall of delta.tool_calls) {
          if (!isRecord(rawCall)) continue;
          const index = typeof rawCall.index === "number" ? rawCall.index : 0;
          const entry = calls.get(index) ?? { id: "", name: "", arguments: "" };
          if (typeof rawCall.id === "string" && rawCall.id) entry.id = rawCall.id;
          const fn = isRecord(rawCall.function) ? rawCall.function : null;
          if (fn) {
            if (typeof fn.name === "string" && fn.name) entry.name = fn.name;
            if (typeof fn.arguments === "string") entry.arguments += fn.arguments;
          }
          calls.set(index, entry);
        }
      }
    }

    const toolCalls: ToolCall[] = [...calls.entries()]
      .sort(([a], [b]) => a - b)
      .flatMap(([index, call]) =>
        call.name
          ? [
              {
                id: call.id || `call_${index}`,
                name: call.name,
                arguments: call.arguments || "{}",
              },
            ]
          : [],
      );

    return { text, toolCalls, ...(finishReason ? { finishReason } : {}) };
  }

  /** Non-streaming completion used by the scope guard. */
  async completeJson(input: {
    messages: ModelMessage[];
    signal?: AbortSignal;
    maxTokens?: number;
    sessionId?: string;
  }): Promise<string> {
    const baseBody = {
      model: this.model,
      messages: input.messages,
      temperature: 0,
      max_tokens: input.maxTokens ?? 200,
      stream: false,
    };

    const attempt = async (withJsonMode: boolean): Promise<Response> =>
      this.fetchImpl(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: this.headers(input.sessionId),
        body: JSON.stringify({
          ...baseBody,
          ...(withJsonMode ? { response_format: { type: "json_object" } } : {}),
        }),
        signal: this.signalWithTimeout(input.signal),
        cache: "no-store",
      });

    let response: Response;
    try {
      response = await attempt(true);
      // Some gateways reject json_object; retry once without it.
      if (response.status === 400) {
        await response.body?.cancel().catch(() => undefined);
        response = await attempt(false);
      }
    } catch (error) {
      console.error(
        "[travel:model] json probe fetch failed",
        JSON.stringify({
          model: this.model,
          endpoint: endpointHost(this.baseUrl),
          name: error instanceof Error ? error.name : "unknown",
        }),
      );
      throw mapFetchError(error, input.signal);
    }

    if (!response.ok) {
      const info = await readUpstreamError(response);
      logUpstreamError(info, { endpoint: endpointHost(this.baseUrl), model: this.model });
      throw mapUpstream(info);
    }

    const payload = (await response.json().catch(() => null)) as unknown;
    if (!isRecord(payload) || !Array.isArray(payload.choices)) {
      throw new AppError("invalid_response");
    }
    const choice = payload.choices[0];
    const message = isRecord(choice) && isRecord(choice.message) ? choice.message : null;
    const content = message && typeof message.content === "string" ? message.content : "";
    return content;
  }

  /** Exposed for the agent loop when it needs to replay assistant tool calls. */
  static toAssistantMessage(
    text: string,
    toolCalls: ToolCall[],
  ): Extract<ModelMessage, { role: "assistant" }> {
    const calls: ApiToolCall[] = toolCalls.map((call) => ({
      id: call.id,
      type: "function",
      function: { name: call.name, arguments: call.arguments },
    }));
    return {
      role: "assistant",
      content: text || null,
      ...(calls.length > 0 ? { tool_calls: calls } : {}),
    };
  }
}

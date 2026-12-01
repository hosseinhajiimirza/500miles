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
  fetchImpl?: FetchLike;
};

type StreamInput = {
  messages: ModelMessage[];
  tools: ToolSpec[];
  signal?: AbortSignal;
  onDelta?: (text: string) => void;
  toolChoice?: "auto" | "none";
  temperature?: number;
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
  if (status === 401 || status === 403) return new AppError("assistant_auth_failed");
  if (status === 429) {
    return new AppError("rate_limited", {
      message: "The AI provider is rate limiting requests.",
      retryAfterSeconds: 15,
    });
  }
  if (status === 404) {
    return new AppError("assistant_unavailable", {
      message: "The configured AI model was not found.",
      details: { upstreamStatus: status },
    });
  }
  if (status >= 500) return new AppError("assistant_unavailable");
  return new AppError("upstream_error", { status, details: { upstreamStatus: status } });
}

export class OpenAICompatibleModel implements ChatModel {
  readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: FetchLike;

  constructor(options: Options) {
    this.model = options.model;
    this.baseUrl = options.baseUrl;
    this.apiKey = options.apiKey;
    this.timeoutMs = options.timeoutMs;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private headers(): Record<string, string> {
    return {
      authorization: `Bearer ${this.apiKey}`,
      "content-type": "application/json",
      accept: "application/json",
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
        headers: this.headers(),
        body: JSON.stringify(body),
        signal: this.signalWithTimeout(input.signal),
        cache: "no-store",
      });
    } catch (error) {
      throw mapFetchError(error, input.signal);
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw mapStatus(response.status);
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
        headers: this.headers(),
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
      throw mapFetchError(error, input.signal);
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw mapStatus(response.status);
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

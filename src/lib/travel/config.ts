/**
 * Configuration for the travel assistant.
 *
 * This mode talks directly to the OpenCode inference API (OpenAI-compatible)
 * with `OPENCODE_API_KEY`. It does not need an OpenCode server, a project
 * directory, or a coding agent.
 */

import { ConfigError } from "@/lib/opencode/config";

export type TravelConfig = {
  /** Bearer token for the inference API. Null disables the assistant. */
  apiKey: string | null;
  /** Base URL of the OpenAI-compatible endpoint, without a trailing slash. */
  inferenceUrl: string;
  /** Model used for answers and tool calling. */
  model: string;
  /** Cheaper/independent model used by the scope guard. */
  guardModel: string;
  /** Optional Tavily key; enables the `web_search` tool. */
  tavilyApiKey: string | null;
  /** Per-request timeout for inference calls. */
  requestTimeoutMs: number;
  /** Maximum tool-calling rounds before forcing a final answer. */
  maxToolRounds: number;
  /** Maximum accepted prompt length. */
  maxPromptChars: number;
  /** How many stored messages are sent back to the model. */
  maxHistoryMessages: number;
  /** User agent for OSM / Overpass / Nominatim requests. */
  userAgent: string;
};

function readInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConfigError(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function readUrl(): string {
  const raw = (process.env.TRAVEL_INFERENCE_URL ?? "https://opencode.ai/inference/openai/v1").trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError("TRAVEL_INFERENCE_URL must be a valid absolute URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigError("TRAVEL_INFERENCE_URL must use http:// or https://");
  }
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

export function getTravelConfig(): TravelConfig {
  const apiKey = process.env.OPENCODE_API_KEY?.trim() || null;
  const model = process.env.TRAVEL_MODEL?.trim() || "deepseek-v4.1-flash";
  const guardModel = process.env.TRAVEL_GUARD_MODEL?.trim() || model;

  return {
    apiKey,
    inferenceUrl: readUrl(),
    model,
    guardModel,
    tavilyApiKey: process.env.TAVILY_API_KEY?.trim() || null,
    requestTimeoutMs: readInt("TRAVEL_TIMEOUT_MS", 25_000, 2_000, 120_000),
    maxToolRounds: readInt("TRAVEL_MAX_TOOL_ROUNDS", 4, 0, 8),
    maxPromptChars: readInt("TRAVEL_MAX_PROMPT_CHARS", 4_000, 1, 20_000),
    maxHistoryMessages: readInt("TRAVEL_MAX_HISTORY", 16, 0, 60),
    userAgent:
      process.env.TRAVEL_USER_AGENT?.trim() ||
      "500miles-travel-assistant/1.0 (+https://500miles.ir)",
  };
}

/** True when the assistant has an API key and can answer at all. */
export function isTravelConfigured(): boolean {
  try {
    return Boolean(getTravelConfig().apiKey);
  } catch {
    return false;
  }
}

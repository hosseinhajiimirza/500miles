import os from "node:os";
import type { TravelConfig } from "../config";

export function makeTravelConfig(overrides: Partial<TravelConfig> = {}): TravelConfig {
  return {
    apiKey: "test-key",
    inferenceUrl: "http://127.0.0.1:9/v1",
    model: "test-model",
    guardModel: "test-model",
    tavilyApiKey: null,
    requestTimeoutMs: 5_000,
    maxToolRounds: 3,
    maxPromptChars: 4_000,
    maxHistoryMessages: 10,
    userAgent: `500miles-test/1.0 (${os.platform()})`,
    ...overrides,
  };
}

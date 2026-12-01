/**
 * Central configuration for the OpenCode integration.
 *
 * Everything is read from the environment on every call (cheap) so tests and
 * long-running dev servers can change values without a process restart.
 * Credentials never leave the server: this module is only imported by server
 * code (route handlers / services).
 */

export type OpenCodeConfig = {
  /** Base URL of the OpenCode HTTP server, without a trailing slash. */
  baseUrl: string;
  /** Value for the `Authorization` header, or null when auth is not configured. */
  authorization: string | null;
  /** Default project directory used when the client does not send one. */
  defaultDirectory: string;
  /** Directories the agent may ever touch. Always contains `defaultDirectory`. */
  allowedDirectories: string[];
  /** Model applied to newly created sessions (`OPENCODE_MODEL`), if any. */
  model: OpenCodeModelRef | null;
  /** Timeout for regular (non-streaming) API calls. */
  requestTimeoutMs: number;
  /** Maximum accepted prompt length, in characters. */
  maxPromptChars: number;
  /** Per-user request budget for the chat endpoint, per minute. */
  chatRequestsPerMinute: number;
  /** Directory holding the SQLite database and the generated auth secret. */
  dataDir: string;
  /** Optional shared password required to use the agent. */
  accessPassword: string | null;
  /** Allow anonymous visitors to use the agent when no password is set. */
  allowAnonymous: boolean;
  /** Force the `Secure` flag on cookies (otherwise inferred per request). */
  cookieSecure: boolean | null;
  /** How long an app session cookie stays valid. */
  sessionTtlMs: number;
};

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/** Shape accepted by `POST /api/session` (OpenCode `Model.Ref`). */
export type OpenCodeModelRef = {
  providerID: string;
  id: string;
  variant?: string;
};

/**
 * Parses `OPENCODE_MODEL` in the form `provider/model` or
 * `provider/model#variant`, e.g. `opencode/deepseek-v4.1-flash` or
 * `opencode-go/deepseek-v4.1-flash#high`.
 */
function readModel(): OpenCodeModelRef | null {
  return parseModelRef(process.env.OPENCODE_MODEL);
}

/**
 * Parses `provider/model` (or `provider/model#variant`).
 * Exported for tests; throws `ConfigError` on malformed input.
 */
export function parseModelRef(raw: string | undefined | null): OpenCodeModelRef | null {
  const value = raw?.trim();
  if (!value) return null;

  const hash = value.indexOf("#");
  const variant = hash >= 0 ? value.slice(hash + 1).trim() : "";
  const base = (hash >= 0 ? value.slice(0, hash) : value).trim();
  const slash = base.indexOf("/");

  if (slash <= 0 || slash === base.length - 1) {
    throw new ConfigError(
      "OPENCODE_MODEL must look like provider/model (for example opencode/deepseek-v4.1-flash)",
    );
  }
  if (hash >= 0 && !variant) {
    throw new ConfigError("OPENCODE_MODEL has an empty variant after '#'");
  }

  return {
    providerID: base.slice(0, slash),
    id: base.slice(slash + 1),
    ...(variant ? { variant } : {}),
  };
}

function readInt(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConfigError(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function readList(name: string): string[] {
  return (process.env[name] ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/** Normalizes a URL and rejects anything that is not plain http(s). */
function readBaseUrl(): string {
  const raw = (process.env.OPENCODE_URL ?? "http://127.0.0.1:4096").trim();
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ConfigError("OPENCODE_URL must be a valid absolute URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ConfigError("OPENCODE_URL must use http:// or https://");
  }
  // Drop query/hash: API paths are appended directly.
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

/**
 * Basic auth is optional (the OpenCode V2 API has no built-in security
 * schemes; deployments commonly put it behind a Basic-auth reverse proxy or
 * use the service password). Credentials stay in memory on the server.
 */
function readAuthorization(): string | null {
  const password = process.env.OPENCODE_PASSWORD?.trim();
  if (!password) return null;
  const username = process.env.OPENCODE_USERNAME?.trim() || "opencode";
  const token = Buffer.from(`${username}:${password}`, "utf8").toString("base64");
  return `Basic ${token}`;
}

function readBoolean(name: string): boolean | null {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return null;
  return raw === "true" || raw === "1";
}

export function getConfig(): OpenCodeConfig {
  // Empty is allowed (e.g. production compose without the agent mode); the
  // travel assistant does not need a project directory at all.
  const defaultDirectory =
    (process.env.OPENCODE_DIRECTORY ?? "").trim() || process.cwd();

  const allowedDirectories = Array.from(
    new Set([defaultDirectory, ...readList("OPENCODE_ALLOWED_DIRECTORIES")]),
  );

  const allowAnonymousEnv = readBoolean("OPENCODE_ALLOW_ANONYMOUS");
  const allowAnonymous =
    allowAnonymousEnv ?? process.env.NODE_ENV !== "production";

  return {
    baseUrl: readBaseUrl(),
    authorization: readAuthorization(),
    defaultDirectory,
    allowedDirectories,
    model: readModel(),
    requestTimeoutMs: readInt("OPENCODE_TIMEOUT_MS", 30_000, 1_000, 600_000),
    maxPromptChars: readInt("OPENCODE_MAX_PROMPT_CHARS", 8_000, 1, 100_000),
    chatRequestsPerMinute: readInt("OPENCODE_RATE_LIMIT_PER_MINUTE", 20, 1, 1_000),
    dataDir: (process.env.OPENCODE_DATA_DIR ?? ".data").trim() || ".data",
    accessPassword: process.env.OPENCODE_ACCESS_PASSWORD?.trim() || null,
    allowAnonymous,
    cookieSecure: readBoolean("OPENCODE_COOKIE_SECURE"),
    sessionTtlMs: readInt("OPENCODE_SESSION_TTL_HOURS", 24 * 30, 1, 24 * 365) * 3_600_000,
  };
}

/**
 * True when the integration has enough configuration to reach OpenCode.
 * Used by the health endpoint to explain what is missing instead of failing
 * with a generic error.
 */
export function getConfigStatus(): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  try {
    getConfig();
  } catch (error) {
    missing.push(error instanceof Error ? error.message : "invalid configuration");
  }
  return { ready: missing.length === 0, missing };
}

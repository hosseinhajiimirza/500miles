/**
 * Application identity + access control.
 *
 * This project has no user database, so the integration issues a signed,
 * HttpOnly identity cookie to every visitor and stores conversations against
 * that id. That is enough to enforce per-user ownership (no user can read or
 * drive another user's session), while keeping the public site frictionless.
 *
 * If the site later gets a real IdP/session system, replace `resolveIdentity`
 * with a lookup of the authenticated user — everything else keeps working.
 *
 * When OPENCODE_ACCESS_PASSWORD is set, chatting additionally requires a
 * signed-in cookie. In production without a password, anonymous chatting is
 * disabled by default (OPENCODE_ALLOW_ANONYMOUS=true to change that).
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { getConfig, type OpenCodeConfig } from "./config";

export const IDENTITY_COOKIE = "miles_chat_id";
export const AUTH_COOKIE = "miles_chat_auth";
const VERSION = "v1";

export type Identity = {
  userId: string;
  /** True when the cookie was just minted and must be sent back. */
  fresh: boolean;
};

export type AccessMode = "open" | "login" | "disabled";

let cachedSecret: { source: string; value: Buffer } | null = null;

/**
 * HMAC secret for cookies. Prefers APP_AUTH_SECRET, otherwise generates a
 * random secret once and persists it under OPENCODE_DATA_DIR (mode 0600).
 */
export function getAuthSecret(config: OpenCodeConfig = getConfig()): Buffer {
  const fromEnv = process.env.APP_AUTH_SECRET?.trim();
  if (fromEnv) {
    const value = Buffer.from(fromEnv, "utf8");
    if (value.length < 16) {
      throw new Error("APP_AUTH_SECRET must be at least 16 characters long");
    }
    return value;
  }

  const file = path.resolve(config.dataDir, "auth-secret");
  if (cachedSecret?.source === file) return cachedSecret.value;

  try {
    const existing = readFileSync(file, "utf8").trim();
    if (existing.length >= 32) {
      const value = Buffer.from(existing, "utf8");
      cachedSecret = { source: file, value };
      return value;
    }
  } catch {
    // Missing file: generate below.
  }

  mkdirSync(path.dirname(file), { recursive: true });
  const generated = randomBytes(32).toString("hex");
  writeFileSync(file, generated, { encoding: "utf8", mode: 0o600 });
  try {
    chmodSync(file, 0o600);
  } catch {
    // Best effort (e.g. filesystems without POSIX modes).
  }
  const value = Buffer.from(generated, "utf8");
  cachedSecret = { source: file, value };
  return value;
}

/** Test-only hook. */
export function resetAuthSecretCache(): void {
  cachedSecret = null;
}

function sign(secret: Buffer, purpose: string, payload: string): string {
  return createHmac("sha256", secret)
    .update(`${VERSION}.${purpose}.${payload}`)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function createToken(
  secret: Buffer,
  purpose: string,
  userId: string,
  ttlMs: number,
): string {
  const expiresAt = Date.now() + ttlMs;
  const payload = `${userId}.${expiresAt}`;
  return `${VERSION}.${payload}.${sign(secret, purpose, payload)}`;
}

function verifyToken(
  secret: Buffer,
  purpose: string,
  token: string | undefined,
): string | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [version, userId, expiresRaw, signature] = parts;
  if (version !== VERSION || !userId || !expiresRaw || !signature) return null;
  const expiresAt = Number.parseInt(expiresRaw, 10);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  const expected = sign(secret, purpose, `${userId}.${expiresAt}`);
  return safeEqual(expected, signature) ? userId : null;
}

export function parseCookies(header: string | null): Record<string, string> {
  if (!header) return {};
  const cookies: Record<string, string> = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    if (!name) continue;
    const value = part.slice(index + 1).trim();
    try {
      cookies[name] = decodeURIComponent(value);
    } catch {
      cookies[name] = value;
    }
  }
  return cookies;
}

export function newUserId(): string {
  return `usr_${randomBytes(16).toString("base64url")}`;
}

export function getUserIdFromRequest(request: Request): string | null {
  const token = parseCookies(request.headers.get("cookie"))[IDENTITY_COOKIE];
  return verifyToken(getAuthSecret(), "identity", token);
}

export function isSignedIn(request: Request, userId: string | null): boolean {
  if (!userId) return false;
  const token = parseCookies(request.headers.get("cookie"))[AUTH_COOKIE];
  return verifyToken(getAuthSecret(), "auth", token) === userId;
}

/** Reads the identity cookie, or mints a new identity for this response. */
export function resolveIdentity(request: Request): Identity {
  const existing = getUserIdFromRequest(request);
  if (existing) return { userId: existing, fresh: false };
  return { userId: newUserId(), fresh: true };
}

export function accessMode(config: OpenCodeConfig = getConfig()): AccessMode {
  if (config.accessPassword) return "login";
  return config.allowAnonymous ? "open" : "disabled";
}

/** Constant-time comparison against OPENCODE_ACCESS_PASSWORD. */
export function verifyAccessPassword(
  candidate: string,
  config: OpenCodeConfig = getConfig(),
): boolean {
  if (!config.accessPassword) return false;
  const left = createHash("sha256").update(candidate, "utf8").digest();
  const right = createHash("sha256").update(config.accessPassword, "utf8").digest();
  return timingSafeEqual(left, right);
}

function requestIsHttps(request: Request, config: OpenCodeConfig): boolean {
  if (config.cookieSecure !== null) return config.cookieSecure;
  if (new URL(request.url).protocol === "https:") return true;
  const forwarded = request.headers.get("x-forwarded-proto");
  return forwarded?.split(",")[0]?.trim() === "https";
}

function serializeCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  const attributes = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) attributes.push("Secure");
  return attributes.join("; ");
}

export function identityCookie(
  userId: string,
  request: Request,
  config: OpenCodeConfig = getConfig(),
): string {
  const token = createToken(getAuthSecret(config), "identity", userId, config.sessionTtlMs);
  return serializeCookie(
    IDENTITY_COOKIE,
    token,
    Math.floor(config.sessionTtlMs / 1000),
    requestIsHttps(request, config),
  );
}

export function authCookie(
  userId: string,
  request: Request,
  config: OpenCodeConfig = getConfig(),
): string {
  const token = createToken(getAuthSecret(config), "auth", userId, config.sessionTtlMs);
  return serializeCookie(
    AUTH_COOKIE,
    token,
    Math.floor(config.sessionTtlMs / 1000),
    requestIsHttps(request, config),
  );
}

export function clearedAuthCookie(
  request: Request,
  config: OpenCodeConfig = getConfig(),
): string {
  return serializeCookie(AUTH_COOKIE, "", 0, requestIsHttps(request, config));
}

/**
 * Route plumbing shared by every OpenCode endpoint:
 * request ids, identity cookie issuance, access policy, rate limiting and
 * consistent error envelopes.
 */

import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import {
  accessMode,
  identityCookie,
  isSignedIn,
  resolveIdentity,
  type Identity,
} from "./auth";
import { ConfigError, getConfig, type OpenCodeConfig } from "./config";
import { AppError, errorResponse } from "./errors";
import { getRateLimiter } from "./rate-limit";

export type RouteContext = {
  requestId: string;
  userId: string;
  config: OpenCodeConfig;
};

type Handler<P> = (
  request: NextRequest,
  context: RouteContext,
  params: P,
) => Promise<Response>;

type NextContext<P> = { params: Promise<P> };

/** Best-effort client IP, used for coarse abuse protection on login. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") ?? "unknown";
}

export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs = 60_000,
): void {
  const result = getRateLimiter().consume(key, { limit, windowMs });
  if (!result.allowed) {
    throw new AppError("rate_limited", {
      retryAfterSeconds: result.retryAfterSeconds,
      details: { limit: result.limit },
    });
  }
}

function finalize(
  response: Response,
  identity: Identity | null,
  request: Request,
  config: OpenCodeConfig,
): Response {
  if (!identity) return response;
  if (identity.fresh) {
    response.headers.append("set-cookie", identityCookie(identity.userId, request, config));
  }
  return response;
}

/**
 * Wraps a route handler with the full security pipeline:
 * identity → access policy → rate limit → handler → error envelope.
 */
export function withChatAccess<P = Record<string, never>>(
  handler: Handler<P>,
  options: { limit?: number; windowMs?: number; scope?: string } = {},
): (request: NextRequest, context: NextContext<P>) => Promise<Response> {
  return async (request, context) => {
    const requestId = randomUUID();
    let identity: Identity | null = null;
    let config: OpenCodeConfig;

    try {
      config = getConfig();
    } catch (error) {
      return errorResponse(
        new AppError("chat_disabled", {
          message:
            error instanceof ConfigError
              ? `The assistant is misconfigured: ${error.message}`
              : "The assistant is misconfigured.",
        }),
        requestId,
      );
    }

    try {
      identity = resolveIdentity(request);

      const mode = accessMode(config);
      if (mode === "disabled") {
        throw new AppError("chat_disabled", {
          message:
            "The assistant is disabled. Set OPENCODE_ACCESS_PASSWORD (or OPENCODE_ALLOW_ANONYMOUS=true) to enable it.",
        });
      }
      if (mode === "login" && !isSignedIn(request, identity.userId)) {
        throw new AppError("login_required");
      }

      const scope = options.scope ?? "api";
      const limit = options.limit ?? 120;
      enforceRateLimit(
        `${scope}:user:${identity.userId}`,
        limit,
        options.windowMs ?? 60_000,
      );
      // Coarse protection against identity-cookie farming.
      enforceRateLimit(`${scope}:ip:${clientIp(request)}`, limit * 3, options.windowMs ?? 60_000);

      const params = context?.params ? await context.params : ({} as P);
      const response = await handler(request, { requestId, userId: identity.userId, config }, params);
      return finalize(response, identity, request, config);
    } catch (error) {
      const response = errorResponse(error, requestId);
      return finalize(response, identity, request, config);
    }
  };
}

/** Reads and validates a JSON body without throwing on malformed input. */
export async function readJsonBody(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new AppError("invalid_request", {
      message: "Expected an application/json body.",
    });
  }
  const text = await request.text();
  if (text.length > 64_000) {
    throw new AppError("invalid_request", { message: "The request body is too large." });
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError("invalid_request", { message: "The body is not valid JSON." });
  }
}

/** Rejects obviously malformed session ids before they reach OpenCode. */
export function assertSessionId(value: string): string {
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(value)) {
    throw new AppError("invalid_request", { message: "Invalid session id." });
  }
  return value;
}

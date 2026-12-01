import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import {
  accessMode,
  authCookie,
  identityCookie,
  resolveIdentity,
  verifyAccessPassword,
} from "@/lib/opencode/auth";
import { getConfig } from "@/lib/opencode/config";
import { AppError, errorResponse, jsonResponse } from "@/lib/opencode/errors";
import { clientIp, enforceRateLimit, readJsonBody } from "@/lib/opencode/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/auth/login
 * Body: { "password": "..." }
 * Only relevant when OPENCODE_ACCESS_PASSWORD is set.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  let identity: ReturnType<typeof resolveIdentity> | null = null;

  try {
    const config = getConfig();
    if (accessMode(config) !== "login") {
      throw new AppError("invalid_request", {
        message: "Password login is not enabled on this server.",
      });
    }

    // Brute-force protection: per IP and global.
    enforceRateLimit(`login:ip:${clientIp(request)}`, 8, 60_000);
    enforceRateLimit("login:global", 60, 60_000);

    identity = resolveIdentity(request);
    const body = await readJsonBody(request);
    const password =
      typeof body === "object" && body !== null && "password" in body
        ? (body as { password?: unknown }).password
        : undefined;

    if (typeof password !== "string" || password.length === 0 || password.length > 512) {
      throw new AppError("invalid_request", { message: "A password is required." });
    }

    if (!verifyAccessPassword(password, config)) {
      // No detail about how close the password was.
      throw new AppError("unauthorized", { message: "Incorrect password." });
    }

    const response = jsonResponse(
      { authenticated: true, user: { id: identity.userId } },
      { requestId },
    );
    response.headers.append("set-cookie", identityCookie(identity.userId, request, config));
    response.headers.append("set-cookie", authCookie(identity.userId, request, config));
    return response;
  } catch (error) {
    const response = errorResponse(error, requestId);
    if (identity?.fresh) {
      response.headers.append(
        "set-cookie",
        identityCookie(identity.userId, request, getConfig()),
      );
    }
    return response;
  }
}

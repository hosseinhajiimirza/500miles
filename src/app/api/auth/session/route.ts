import type { NextRequest } from "next/server";
import {
  accessMode,
  identityCookie,
  isSignedIn,
  resolveIdentity,
} from "@/lib/opencode/auth";
import { getConfig } from "@/lib/opencode/config";
import { errorResponse, jsonResponse } from "@/lib/opencode/errors";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/auth/session
 * Returns the current app identity and whether chatting is possible.
 * Issues a signed identity cookie on first visit.
 */
export async function GET(request: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  try {
    const config = getConfig();
    const identity = resolveIdentity(request);
    const mode = accessMode(config);
    const signedIn = mode === "open" || isSignedIn(request, identity.userId);

    const body = {
      user: { id: identity.userId },
      access: {
        mode,
        signedIn,
        // Never expose the password; only whether one is configured.
        passwordRequired: mode === "login",
      },
    };

    const response = jsonResponse(body, { requestId });
    if (identity.fresh) {
      response.headers.append("set-cookie", identityCookie(identity.userId, request, config));
    }
    return response;
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

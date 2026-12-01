import type { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { clearedAuthCookie, getUserIdFromRequest } from "@/lib/opencode/auth";
import { getConfig } from "@/lib/opencode/config";
import { errorResponse, isAppError, jsonResponse } from "@/lib/opencode/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/auth/logout — clears the signed-in cookie, keeps the identity. */
export async function POST(request: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  try {
    const config = getConfig();
    const userId = getUserIdFromRequest(request);
    const response = jsonResponse({ authenticated: false, user: userId ? { id: userId } : null }, { requestId });
    response.headers.append("set-cookie", clearedAuthCookie(request, config));
    return response;
  } catch (error) {
    if (!isAppError(error)) console.error("[opencode] logout failed:", error);
    return errorResponse(error, requestId);
  }
}

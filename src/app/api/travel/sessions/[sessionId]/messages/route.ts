import type { NextRequest } from "next/server";
import { AppError, jsonResponse } from "@/lib/opencode/errors";
import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { listTravelMessages } from "@/lib/travel/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/** GET /api/travel/sessions/:sessionId/messages?limit=200 */
export const GET = withChatAccess<Params>(async (request: NextRequest, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);

  const limitRaw = request.nextUrl.searchParams.get("limit");
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 200;
  if (!Number.isFinite(limit) || limit < 1 || limit > 200) {
    throw new AppError("invalid_request", {
      message: "limit must be an integer between 1 and 200.",
    });
  }

  return jsonResponse(
    { sessionId, messages: listTravelMessages(ctx.userId, sessionId, limit) },
    { requestId: ctx.requestId },
  );
}, { limit: 240, scope: "travel-messages" });

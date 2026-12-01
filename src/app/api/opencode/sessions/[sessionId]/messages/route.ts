import type { NextRequest } from "next/server";
import { AppError, jsonResponse } from "@/lib/opencode/errors";
import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/**
 * GET /api/opencode/sessions/:sessionId/messages
 * Query: ?limit=1..200&order=asc|desc
 * Returns normalized user/assistant messages, including tool activity and
 * per-message completion status.
 */
export const GET = withChatAccess<Params>(async (request: NextRequest, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);

  const limitRaw = request.nextUrl.searchParams.get("limit");
  const limit = limitRaw ? Number.parseInt(limitRaw, 10) : 100;
  if (!Number.isFinite(limit) || limit < 1 || limit > 200) {
    throw new AppError("invalid_request", {
      message: "limit must be an integer between 1 and 200.",
    });
  }

  const orderRaw = request.nextUrl.searchParams.get("order");
  if (orderRaw && orderRaw !== "asc" && orderRaw !== "desc") {
    throw new AppError("invalid_request", {
      message: "order must be asc or desc.",
    });
  }

  const messages = await getChatService().messages(ctx.userId, sessionId, {
    limit,
    order: orderRaw === "desc" ? "desc" : "asc",
  });

  return jsonResponse({ sessionId, messages }, { requestId: ctx.requestId });
}, { limit: 240, scope: "messages" });

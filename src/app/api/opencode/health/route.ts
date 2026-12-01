import { jsonResponse } from "@/lib/opencode/errors";
import { getChatService } from "@/lib/opencode/service";
import { withChatAccess } from "@/lib/opencode/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/opencode/health
 * Authenticated liveness probe for the OpenCode server.
 * Returns only version/latency — never the URL or credentials.
 */
export const GET = withChatAccess(async (_request, ctx) => {
  const health = await getChatService().health();
  return jsonResponse(
    { ok: true, ...health },
    { requestId: ctx.requestId },
  );
}, { limit: 60, scope: "health" });

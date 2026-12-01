import { jsonResponse } from "@/lib/opencode/errors";
import { withChatAccess } from "@/lib/opencode/http";
import { listConversations } from "@/lib/travel/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/travel/sessions — the caller's travel conversations. */
export const GET = withChatAccess(async (_request, ctx) => {
  return jsonResponse(
    { conversations: listConversations(ctx.userId) },
    { requestId: ctx.requestId },
  );
}, { limit: 120, scope: "travel-sessions" });

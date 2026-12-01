import { jsonResponse } from "@/lib/opencode/errors";
import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { deleteConversation } from "@/lib/travel/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/** DELETE /api/travel/sessions/:sessionId */
export const DELETE = withChatAccess<Params>(async (_request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  return jsonResponse(
    { sessionId, ...deleteConversation(ctx.userId, sessionId) },
    { requestId: ctx.requestId },
  );
}, { limit: 30, scope: "travel-session-delete" });

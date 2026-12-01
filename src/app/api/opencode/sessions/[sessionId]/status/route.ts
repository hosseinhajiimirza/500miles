import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { jsonResponse } from "@/lib/opencode/errors";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/**
 * GET /api/opencode/sessions/:sessionId/status
 * running | idle | completed | aborted | error
 *
 * "running" comes from the official active-session map; the final state comes
 * from the session outcome, so an idle session is never reported as success.
 */
export const GET = withChatAccess<Params>(async (_request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  const status = await getChatService().status(ctx.userId, sessionId);
  return jsonResponse(status, { requestId: ctx.requestId });
}, { limit: 240, scope: "status" });

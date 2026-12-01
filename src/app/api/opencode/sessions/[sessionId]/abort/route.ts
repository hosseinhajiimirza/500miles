import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { jsonResponse } from "@/lib/opencode/errors";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/**
 * POST /api/opencode/sessions/:sessionId/abort
 * Interrupts the running agent. `interrupted:false` means nothing was running;
 * the session then reports its real outcome instead of pretending success.
 */
export const POST = withChatAccess<Params>(async (_request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  const result = await getChatService().abort(ctx.userId, sessionId);
  return jsonResponse({ sessionId, ...result }, { requestId: ctx.requestId });
}, { limit: 30, scope: "abort" });

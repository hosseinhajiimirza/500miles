import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { jsonResponse } from "@/lib/opencode/errors";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/** GET /api/opencode/sessions/:sessionId — metadata for one conversation. */
export const GET = withChatAccess<Params>(async (_request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  const conversation = await getChatService().get(ctx.userId, sessionId);
  return jsonResponse({ conversation }, { requestId: ctx.requestId });
}, { limit: 120, scope: "session" });

/** DELETE /api/opencode/sessions/:sessionId — removes it upstream and locally. */
export const DELETE = withChatAccess<Params>(async (_request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  await getChatService().remove(ctx.userId, sessionId);
  return jsonResponse({ deleted: true, sessionId }, { requestId: ctx.requestId });
}, { limit: 30, scope: "session-delete" });

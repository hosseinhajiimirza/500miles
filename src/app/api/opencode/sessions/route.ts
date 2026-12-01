import { z } from "zod";
import { AppError, jsonResponse } from "@/lib/opencode/errors";
import { enforceRateLimit, readJsonBody, withChatAccess } from "@/lib/opencode/http";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/opencode/sessions — conversations owned by the caller. */
export const GET = withChatAccess(async (_request, ctx) => {
  const conversations = await getChatService().list(ctx.userId);
  return jsonResponse({ conversations }, { requestId: ctx.requestId });
}, { limit: 120, scope: "sessions" });

const createSchema = z.object({
  directory: z.string().min(1).max(4096).nullish(),
  title: z.string().trim().max(200).nullish(),
});

/** POST /api/opencode/sessions — create an empty conversation. */
export const POST = withChatAccess(async (request, ctx) => {
  enforceRateLimit(`sessions:create:${ctx.userId}`, 10);

  const contentType = request.headers.get("content-type") ?? "";
  const raw = contentType.includes("application/json") ? await readJsonBody(request) : {};
  const parsed = createSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("invalid_request", {
      message: parsed.error.issues[0]?.message ?? "Invalid conversation payload.",
    });
  }

  const conversation = await getChatService().create(ctx.userId, parsed.data);
  return jsonResponse({ conversation }, { requestId: ctx.requestId, status: 201 });
}, { limit: 60, scope: "sessions" });

import { z } from "zod";
import { AppError, jsonResponse } from "@/lib/opencode/errors";
import {
  assertSessionId,
  enforceRateLimit,
  readJsonBody,
  withChatAccess,
} from "@/lib/opencode/http";
import { getChatService } from "@/lib/opencode/service";
import type { ChatResponse } from "@/lib/chat-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHAT_BODY_LIMIT = 64_000;

/**
 * POST /api/opencode/chat
 * Body: { sessionId?: string | null, prompt: string, directory?: string }
 *
 * Creates a session when `sessionId` is absent, otherwise reuses the caller's
 * existing conversation, then queues the prompt. Output streams from
 * GET /api/opencode/sessions/:sessionId/events.
 */
export const POST = withChatAccess(async (request, ctx) => {
  enforceRateLimit(`chat:user:${ctx.userId}`, ctx.config.chatRequestsPerMinute);
  enforceRateLimit(
    `chat:global:${ctx.userId}`,
    ctx.config.chatRequestsPerMinute * 2,
  );

  const body = await readJsonBody(request);
  if (typeof body !== "object" || body === null) {
    throw new AppError("invalid_request", { message: "Expected a JSON object." });
  }

  // The maximum length is dynamic, so the schema is built per request.
  const schema = z.object({
    sessionId: z.string().min(1).max(128).nullish(),
    prompt: z
      .string()
      .trim()
      .min(1, "The prompt must not be empty.")
      .max(
        ctx.config.maxPromptChars,
        `The prompt must be at most ${ctx.config.maxPromptChars} characters.`,
      ),
    directory: z.string().min(1).max(4096).nullish(),
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const isTooLong = issue?.code === "too_big" && issue.path[0] === "prompt";
    throw new AppError(isTooLong ? "prompt_too_long" : "invalid_request", {
      message: issue?.message ?? "The chat request is invalid.",
      details: parsed.error.issues.map((item) => ({
        field: item.path.join("."),
        message: item.message,
      })),
    });
  }

  const input = parsed.data;
  if (input.sessionId) assertSessionId(input.sessionId);
  if (input.directory && input.directory.includes("\0")) {
    throw new AppError("directory_not_allowed");
  }
  if ((input.prompt.length * 4) > CHAT_BODY_LIMIT) {
    throw new AppError("prompt_too_long");
  }

  const result = await getChatService().chat(ctx.userId, {
    sessionId: input.sessionId,
    prompt: input.prompt,
    directory: input.directory,
  });

  const payload: ChatResponse = result;
  return jsonResponse(payload, { requestId: ctx.requestId, status: 202 });
});

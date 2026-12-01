import { z } from "zod";
import type { TravelEvent } from "@/lib/travel/types";
import { AppError, isAppError } from "@/lib/opencode/errors";
import {
  assertSessionId,
  enforceRateLimit,
  readJsonBody,
  withChatAccess,
} from "@/lib/opencode/http";
import { getTravelConfig } from "@/lib/travel/config";
import { createTravelService } from "@/lib/travel/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/travel/chat
 * Body: { sessionId?: string | null, prompt: string }
 *
 * Streams Server-Sent Events with the assistant's answer, tool activity and
 * status. Stopping the request (client abort) cancels the model call and keeps
 * any partial answer.
 */
export const POST = withChatAccess(async (request, ctx) => {
  enforceRateLimit(`travel:user:${ctx.userId}`, ctx.config.chatRequestsPerMinute);

  let config;
  try {
    config = getTravelConfig();
  } catch (error) {
    throw new AppError("assistant_unavailable", {
      message: error instanceof Error ? error.message : "The assistant is misconfigured.",
    });
  }

  const body = await readJsonBody(request);
  if (typeof body !== "object" || body === null) {
    throw new AppError("invalid_request", { message: "Expected a JSON object." });
  }

  const schema = z.object({
    sessionId: z.string().min(1).max(128).nullish(),
    prompt: z
      .string()
      .trim()
      .min(1, "پرسش نمی‌تواند خالی باشد.")
      .max(
        config.maxPromptChars,
        `پرسش حداکثر ${config.maxPromptChars} نویسه می‌تواند باشد.`,
      ),
  });

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const tooLong = issue?.code === "too_big" && issue.path[0] === "prompt";
    throw new AppError(tooLong ? "prompt_too_long" : "invalid_request", {
      message: issue?.message ?? "درخواست نامعتبر است.",
      details: parsed.error.issues.map((item) => ({
        field: item.path.join("."),
        message: item.message,
      })),
    });
  }

  const input = parsed.data;
  if (input.sessionId) assertSessionId(input.sessionId);

  // History/listing work without the model, but chatting needs a key.
  const service = createTravelService(config);

  const controller = new AbortController();
  const onAbort = () => controller.abort();
  request.signal.addEventListener("abort", onAbort, { once: true });

  const encoder = new TextEncoder();
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(streamController) {
      const emit = (event: TravelEvent) => {
        if (closed) return;
        try {
          streamController.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          closed = true;
          controller.abort();
        }
      };

      try {
        await service.run({
          userId: ctx.userId,
          sessionId: input.sessionId,
          prompt: input.prompt,
          signal: controller.signal,
          emit,
          requestId: ctx.requestId,
        });
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error(
            "[travel:chat]",
            JSON.stringify({
              requestId: ctx.requestId,
              code: isAppError(error) ? error.code : "assistant_error",
              message: error instanceof Error ? error.message : String(error),
              details: isAppError(error) ? error.details ?? null : null,
            }),
          );
          emit({
            type: "error",
            code: isAppError(error) ? error.code : "assistant_error",
            message: isAppError(error)
              ? error.message
              : "تولید پاسخ ناموفق بود. دوباره تلاش کن.",
            requestId: ctx.requestId,
            at: Date.now(),
          });
          emit({ type: "done", messageId: "", status: "error", at: Date.now() });
        }
      } finally {
        request.signal.removeEventListener("abort", onAbort);
        closed = true;
        try {
          streamController.close();
        } catch {
          // Already closed.
        }
      }
    },
    cancel() {
      closed = true;
      controller.abort();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}, { limit: 30, scope: "travel-chat" });

import type { ChatEvent, ChatStatus } from "@/lib/chat-types";
import { assertSessionId, withChatAccess } from "@/lib/opencode/http";
import { getEventHub } from "@/lib/opencode/event-hub";
import { getChatService } from "@/lib/opencode/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { sessionId: string };

/**
 * GET /api/opencode/sessions/:sessionId/events
 *
 * Server-Sent Events proxy. The browser talks to this route only; the route
 * subscribes to the process-wide EventHub, which keeps a single upstream
 * connection to OpenCode's global /api/event stream and filters by session.
 */
export const GET = withChatAccess<Params>(async (request, ctx, params) => {
  const sessionId = assertSessionId(params.sessionId);
  const service = getChatService();

  // Ownership check happens before any upstream work.
  const conversation = service.requireConversation(ctx.userId, sessionId);

  // Seed the client with the real status (best effort: an offline OpenCode
  // server should not prevent opening the stream).
  const status: ChatStatus = await service
    .status(ctx.userId, sessionId)
    .then((result) => result.status)
    .catch(() => (conversation.lastStatus === "unknown" ? "idle" : conversation.lastStatus));

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      };

      const cleanup = () => {
        unsubscribe?.();
        unsubscribe = null;
        close();
      };

      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      // Reconnection hint for EventSource.
      write("retry: 3000\n\n");

      const ready: ChatEvent = { type: "ready", status, at: Date.now() };
      write(`data: ${JSON.stringify(ready)}\n\n`);

      // Shared upstream connection; one per process, filtered by session id.
      unsubscribe = getEventHub().subscribe({
        sessionId,
        send: (event) => {
          if (event.type === "heartbeat") {
            write(": heartbeat\n\n");
            return;
          }
          write(`data: ${JSON.stringify(event)}\n\n`);
        },
      });

      // Client disconnect: stop forwarding and release the subscriber.
      request.signal.addEventListener("abort", cleanup, { once: true });
    },

    cancel() {
      closed = true;
      unsubscribe?.();
      unsubscribe = null;
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      // Disable buffering in common reverse proxies (nginx).
      "x-accel-buffering": "no",
    },
  });
}, { limit: 60, scope: "events" });

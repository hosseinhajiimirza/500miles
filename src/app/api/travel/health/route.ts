import { jsonResponse } from "@/lib/opencode/errors";
import { isAppError } from "@/lib/opencode/errors";
import { withChatAccess } from "@/lib/opencode/http";
import { randomUUID } from "node:crypto";
import { getTravelConfig } from "@/lib/travel/config";
import { OpenAICompatibleModel } from "@/lib/travel/model";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/travel/health
 * Configuration check. Never exposes the API key or the full URL.
 *
 * `?probe=1` makes one tiny real completion so you can verify the key, model
 * id and endpoint without using the UI. Errors are redacted and logged.
 */
export const GET = withChatAccess(async (request, ctx) => {
  let config;
  try {
    config = getTravelConfig();
  } catch (error) {
    return jsonResponse(
      {
        ok: false,
        configured: false,
        error: error instanceof Error ? error.message : "Invalid configuration",
      },
      { requestId: ctx.requestId, status: 503 },
    );
  }

  let host = "";
  try {
    host = new URL(config.inferenceUrl).host;
  } catch {
    host = "";
  }

  const base = {
    configured: Boolean(config.apiKey),
    model: config.model,
    providerHost: host,
    webSearch: Boolean(config.tavilyApiKey),
    maxToolRounds: config.maxToolRounds,
  };

  const probe = request.nextUrl.searchParams.get("probe") === "1";
  if (!probe) {
    return jsonResponse({ ...base, ok: Boolean(config.apiKey) }, { requestId: ctx.requestId });
  }

  if (!config.apiKey) {
    return jsonResponse(
      { ...base, ok: false, probe: true, code: "assistant_unavailable", message: "OPENCODE_API_KEY is not set." },
      { requestId: ctx.requestId, status: 503 },
    );
  }

  try {
    const model = new OpenAICompatibleModel({
      baseUrl: config.inferenceUrl,
      apiKey: config.apiKey,
      model: config.model,
      timeoutMs: Math.min(config.requestTimeoutMs, 20_000),
      userAgent: config.userAgent,
    });
    const sample = await model.completeJson({
      messages: [
        { role: "system", content: 'Reply with JSON only: {"ok":true}' },
        { role: "user", content: "ping" },
      ],
      maxTokens: 300,
      sessionId: `probe_${randomUUID()}`,
    });
    return jsonResponse(
      { ...base, ok: true, probe: true, sample: sample.slice(0, 120) },
      { requestId: ctx.requestId },
    );
  } catch (error) {
    console.error(
      "[travel:health-probe]",
      JSON.stringify({
        requestId: ctx.requestId,
        code: isAppError(error) ? error.code : "assistant_error",
        message: error instanceof Error ? error.message : String(error),
        details: isAppError(error) ? error.details ?? null : null,
      }),
    );
    return jsonResponse(
      {
        ...base,
        ok: false,
        probe: true,
        code: isAppError(error) ? error.code : "assistant_error",
        message: isAppError(error) ? error.message : "The probe failed.",
        details: isAppError(error) ? error.details ?? null : null,
      },
      { requestId: ctx.requestId, status: 503 },
    );
  }
}, { limit: 60, scope: "travel-health" });

import { jsonResponse } from "@/lib/opencode/errors";
import { withChatAccess } from "@/lib/opencode/http";
import { getTravelConfig } from "@/lib/travel/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/travel/health
 * Configuration sanity check. Never exposes the API key or the full URL.
 */
export const GET = withChatAccess(async (_request, ctx) => {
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

  return jsonResponse(
    {
      ok: Boolean(config.apiKey),
      configured: Boolean(config.apiKey),
      model: config.model,
      providerHost: host,
      webSearch: Boolean(config.tavilyApiKey),
      maxToolRounds: config.maxToolRounds,
    },
    { requestId: ctx.requestId },
  );
}, { limit: 60, scope: "travel-health" });

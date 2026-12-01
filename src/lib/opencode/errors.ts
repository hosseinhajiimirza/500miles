/**
 * Application-level errors and their JSON representation.
 *
 * Every API route answers with the same envelope:
 *   { "error": { "code": "...", "message": "...", "details": ... }, "requestId": "..." }
 *
 * Upstream OpenCode response bodies are never forwarded verbatim: they can
 * contain filesystem paths, provider errors or credentials.
 */

export type ErrorCode =
  | "unauthorized"
  | "login_required"
  | "chat_disabled"
  | "forbidden"
  | "not_found"
  | "invalid_request"
  | "prompt_too_long"
  | "rate_limited"
  | "directory_not_allowed"
  | "opencode_unavailable"
  | "opencode_auth_failed"
  | "opencode_timeout"
  | "assistant_unavailable"
  | "assistant_auth_failed"
  | "assistant_timeout"
  | "insufficient_credits"
  | "session_busy"
  | "session_not_found"
  | "upstream_error"
  | "invalid_response"
  | "stream_error"
  | "internal_error";

const DEFAULT_STATUS: Record<ErrorCode, number> = {
  unauthorized: 401,
  login_required: 401,
  chat_disabled: 503,
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  prompt_too_long: 413,
  rate_limited: 429,
  directory_not_allowed: 400,
  opencode_unavailable: 503,
  opencode_auth_failed: 502,
  opencode_timeout: 504,
  assistant_unavailable: 503,
  assistant_auth_failed: 502,
  assistant_timeout: 504,
  insufficient_credits: 402,
  session_busy: 409,
  session_not_found: 404,
  upstream_error: 502,
  invalid_response: 502,
  stream_error: 502,
  internal_error: 500,
};

const DEFAULT_MESSAGE: Record<ErrorCode, string> = {
  unauthorized: "Authentication required.",
  login_required: "Sign in to use the assistant.",
  chat_disabled: "The assistant is not configured on this server.",
  forbidden: "You do not have access to this resource.",
  not_found: "Resource not found.",
  invalid_request: "The request is invalid.",
  prompt_too_long: "The prompt is too long.",
  rate_limited: "Too many requests. Please try again shortly.",
  directory_not_allowed: "That project directory is not allowed.",
  opencode_unavailable: "The OpenCode server is unreachable.",
  opencode_auth_failed: "The OpenCode server rejected our credentials.",
  opencode_timeout: "The OpenCode server took too long to respond.",
  assistant_unavailable: "The travel assistant is not configured or is unreachable.",
  assistant_auth_failed: "The AI provider rejected the configured API key.",
  assistant_timeout: "The AI provider took too long to respond.",
  insufficient_credits: "The AI account has no credits for this model.",
  session_busy: "The agent is still running. Stop it or wait for it to finish.",
  session_not_found: "Conversation not found.",
  upstream_error: "The OpenCode server returned an error.",
  invalid_response: "The OpenCode server returned an unexpected response.",
  stream_error: "The event stream failed.",
  internal_error: "Something went wrong.",
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: unknown;
  readonly retryAfterSeconds?: number;

  constructor(
    code: ErrorCode,
    options: {
      message?: string;
      status?: number;
      details?: unknown;
      retryAfterSeconds?: number;
    } = {},
  ) {
    super(options.message ?? DEFAULT_MESSAGE[code]);
    this.name = "AppError";
    this.code = code;
    this.status = options.status ?? DEFAULT_STATUS[code];
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }

  /** Errors that are safe to show as-is to the client. */
  get isClientError(): boolean {
    return this.status < 500;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

/** Converts any thrown value into the public error envelope. */
export function errorResponse(error: unknown, requestId: string): Response {
  const appError =
    error instanceof AppError
      ? error
      : new AppError("internal_error", {
          // Unexpected errors are logged, not exposed.
          message: DEFAULT_MESSAGE.internal_error,
        });

  if (!appError.isClientError || appError.code === "internal_error") {
    console.error(
      `[opencode] request ${requestId} failed:`,
      error instanceof Error ? error.message : error,
    );
  }

  const body = {
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details === undefined ? {} : { details: appError.details }),
    },
    requestId,
  };

  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-request-id": requestId,
  };
  if (appError.retryAfterSeconds) {
    headers["retry-after"] = String(appError.retryAfterSeconds);
  }

  return new Response(JSON.stringify(body), {
    status: appError.status,
    headers,
  });
}

/** Convenience builder for successful JSON responses. */
export function jsonResponse(
  data: unknown,
  init: { status?: number; requestId?: string; headers?: Record<string, string> } = {},
): Response {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...(init.requestId ? { "x-request-id": init.requestId } : {}),
    ...init.headers,
  };
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers,
  });
}

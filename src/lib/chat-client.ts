"use client";

/**
 * Tiny typed fetch wrapper for the chat API.
 * Runs in the browser only; never talks to OpenCode directly.
 */

import type { ApiErrorBody } from "./chat-types";

export class ChatApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
    },
    credentials: "same-origin",
    cache: "no-store",
  });

  if (!response.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      body = null;
    }
    throw new ChatApiError(
      response.status,
      body?.error?.code ?? "request_failed",
      body?.error?.message ?? "درخواست انجام نشد. دوباره تلاش کنید.",
      body?.requestId,
    );
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function isChatApiError(error: unknown): error is ChatApiError {
  return error instanceof ChatApiError;
}

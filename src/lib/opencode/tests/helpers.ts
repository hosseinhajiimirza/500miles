/**
 * Shared helpers for the OpenCode integration tests.
 * Not a test file itself — vitest only collects `*.test.ts`.
 */

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { OpenCodeConfig } from "../config";

export function makeConfig(overrides: Partial<OpenCodeConfig> = {}): OpenCodeConfig {
  return {
    baseUrl: "http://127.0.0.1:4096",
    authorization: null,
    defaultDirectory: os.tmpdir(),
    allowedDirectories: [os.tmpdir()],
    model: null,
    requestTimeoutMs: 5_000,
    maxPromptChars: 8_000,
    chatRequestsPerMinute: 20,
    dataDir: path.join(os.tmpdir(), "miles-test-data"),
    accessPassword: null,
    allowAnonymous: true,
    cookieSecure: false,
    sessionTtlMs: 3_600_000,
    ...overrides,
  };
}

export type MockRequest = {
  method: string;
  url: string;
  headers: IncomingMessage["headers"];
  body: string;
  json: () => unknown;
};

export type MockServer = {
  url: string;
  close: () => Promise<void>;
  requests: MockRequest[];
};

/** Starts a tiny HTTP server that stands in for OpenCode. */
export async function startMockServer(
  handler: (request: MockRequest, response: ServerResponse) => void | Promise<void>,
): Promise<MockServer> {
  const requests: MockRequest[] = [];

  const server = createServer(async (incoming, outgoing) => {
    let body = "";
    incoming.on("data", (chunk) => {
      body += chunk.toString();
    });
    await new Promise<void>((resolve) => incoming.on("end", resolve));

    const request: MockRequest = {
      method: incoming.method ?? "GET",
      url: incoming.url ?? "/",
      headers: incoming.headers,
      body,
      json: () => JSON.parse(body) as unknown,
    };
    requests.push(request);

    try {
      await handler(request, outgoing);
    } catch (error) {
      outgoing.statusCode = 500;
      outgoing.end(String(error));
    }
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

export function json(
  response: ServerResponse,
  status: number,
  payload: unknown,
): void {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(body),
  });
  response.end(body);
}

export function sse(response: ServerResponse): void {
  response.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache",
    connection: "keep-alive",
  });
}

export async function makeTempDir(prefix = "miles-opencode-"): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

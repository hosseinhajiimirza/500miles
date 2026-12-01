import { afterEach, describe, expect, it } from "vitest";
import { OpenCodeClient } from "./client";
import { isAppError } from "./errors";
import { json, makeConfig, sse, startMockServer, type MockServer } from "./tests/helpers";

let server: MockServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

function clientAt(url: string, overrides = {}) {
  return new OpenCodeClient(
    makeConfig({ baseUrl: url, authorization: "Basic b3BlbmNvZGU6c2VjcmV0", ...overrides }),
  );
}

describe("OpenCodeClient", () => {
  it("creates a session with Basic auth, JSON body and unwraps { data }", async () => {
    server = await startMockServer((request, response) => {
      expect(request.method).toBe("POST");
      expect(request.url).toBe("/api/session");
      expect(request.headers.authorization).toBe("Basic b3BlbmNvZGU6c2VjcmV0");
      expect(request.json()).toEqual({
        location: { directory: "/workspace" },
        title: "Hello",
        model: { providerID: "opencode", id: "deepseek-v4.1-flash" },
      });
      json(response, 200, {
        data: { id: "ses_123", title: "Hello", time: { created: 1, updated: 2 } },
      });
    });

    const session = await clientAt(server.url).createSession({
      directory: "/workspace",
      title: "Hello",
      model: { providerID: "opencode", id: "deepseek-v4.1-flash" },
    });

    expect(session.id).toBe("ses_123");
    expect(session.title).toBe("Hello");
  });

  it("maps message lists and keeps tool content", async () => {
    server = await startMockServer((request, response) => {
      expect(request.url).toBe("/api/session/ses_1/message?order=asc&limit=10");
      json(response, 200, {
        data: [
          { id: "msg_1", type: "user", text: "hi", time: { created: 10 } },
          {
            id: "msg_2",
            type: "assistant",
            content: [{ type: "text", text: "hello" }],
            time: { created: 11 },
          },
          { id: "bad", type: 42 },
        ],
        cursor: { previous: null, next: null },
      });
    });

    const messages = await clientAt(server.url).messages("ses_1", {
      order: "asc",
      limit: 10,
    });

    expect(messages.map((message) => message.id)).toEqual(["msg_1", "msg_2"]);
    expect(messages[1]?.content).toHaveLength(1);
  });

  it("returns undefined for 204 responses", async () => {
    server = await startMockServer((request, response) => {
      expect(request.method).toBe("DELETE");
      response.writeHead(204);
      response.end();
    });

    await expect(clientAt(server.url).deleteSession("ses_1")).resolves.toBeUndefined();
  });

  it("maps 401 to an auth error", async () => {
    server = await startMockServer((_request, response) => json(response, 401, { data: "nope" }));

    await expect(clientAt(server.url).info()).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "opencode_auth_failed",
    );
  });

  it("maps 404 to session_not_found and 409 to session_busy", async () => {
    let status = 404;
    server = await startMockServer((_request, response) => json(response, status, {}));

    await expect(clientAt(server.url).getSession("ses_1")).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "session_not_found",
    );

    status = 409;
    await expect(
      clientAt(server.url).prompt("ses_1", "do work"),
    ).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "session_busy");
  });

  it("rejects invalid JSON as an invalid_response error", async () => {
    server = await startMockServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end("{not json");
    });

    await expect(clientAt(server.url).info()).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "invalid_response",
    );
  });

  it("times out", async () => {
    server = await startMockServer(async (_request, response) => {
      await new Promise((resolve) => setTimeout(resolve, 150));
      json(response, 200, { version: "2.0.0" });
    });

    await expect(
      clientAt(server.url, { requestTimeoutMs: 20 }).info(),
    ).rejects.toSatisfy((error: unknown) => isAppError(error) && error.code === "opencode_timeout");
  });

  it("maps connection failures to opencode_unavailable", async () => {
    const closed = await startMockServer((_request, response) => json(response, 200, {}));
    const url = closed.url;
    await closed.close();

    await expect(clientAt(url).info()).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "opencode_unavailable",
    );
  });

  it("parses active sessions and interrupt responses", async () => {
    server = await startMockServer((request, response) => {
      if (request.url === "/api/session/active") {
        json(response, 200, { data: { ses_1: { type: "running" }, ses_2: { type: "other" } } });
        return;
      }
      if (request.url === "/api/session/ses_1/interrupt") {
        json(response, 200, { interrupted: true });
        return;
      }
      json(response, 404, {});
    });

    const active = await clientAt(server.url).activeSessions();
    expect(active).toEqual({ ses_1: { type: "running" } });
    await expect(clientAt(server.url).interrupt("ses_1")).resolves.toEqual({
      interrupted: true,
    });
  });

  it("streams decoded events with auth headers", async () => {
    server = await startMockServer(async (request, response) => {
      expect(request.headers.accept).toBe("text/event-stream");
      expect(request.headers.authorization).toBe("Basic b3BlbmNvZGU6c2VjcmV0");
      sse(response);
      response.write(
        'data: {"id":"evt_1","type":"server.connected","data":{}}\n\n',
      );
      response.write(
        'data: {"id":"evt_2","type":"session.text.delta","created":5,"data":{"sessionID":"ses_1","delta":"hi"}}\n\n',
      );
      response.write(": heartbeat\n\n");
      response.end();
    });

    const controller = new AbortController();
    const events = [];
    for await (const event of clientAt(server.url).events(controller.signal)) {
      events.push(event);
    }

    expect(events.map((event) => event.type)).toEqual([
      "server.connected",
      "session.text.delta",
    ]);
    expect(events[1]?.data).toMatchObject({ sessionID: "ses_1", delta: "hi" });
  });
});

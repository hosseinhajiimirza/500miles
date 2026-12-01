import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenAICompatibleModel } from "./model";
import { isAppError } from "@/lib/opencode/errors";
import { json, sse, startMockServer, type MockServer } from "@/lib/opencode/tests/helpers";

let server: MockServer | null = null;

afterEach(async () => {
  await server?.close();
  server = null;
});

function makeModel(url: string, overrides = {}) {
  return new OpenAICompatibleModel({
    baseUrl: url,
    apiKey: "sk-test",
    model: "deepseek-v4.1-flash",
    timeoutMs: 5_000,
    ...overrides,
  });
}

describe("OpenAICompatibleModel", () => {
  it("streams text deltas and assembles fragmented tool calls", async () => {
    server = await startMockServer(async (request, response) => {
      expect(request.url).toBe("/chat/completions");
      expect(request.headers.authorization).toBe("Bearer sk-test");
      const body = request.json() as { stream: boolean; tools: unknown[] };
      expect(body.stream).toBe(true);
      expect(body.tools).toHaveLength(1);

      sse(response);
      response.write('data: {"choices":[{"delta":{"content":"سلام "}}]}\n\n');
      response.write('data: {"choices":[{"delta":{"content":"دنیا"}}]}\n\n');
      response.write(
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"name":"get_weather","arguments":"{\\"place\\":"}}]}}]}\n\n',
      );
      response.write(
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"arguments":"\\"رشت\\",\\"days\\":2}"}}]},"finish_reason":"tool_calls"}]}\n\n',
      );
      response.write("data: [DONE]\n\n");
      response.end();
    });

    const deltas: string[] = [];
    const result = await makeModel(server!.url).stream({
      messages: [{ role: "user", content: "هوا چطور است؟" }],
      tools: [
        {
          type: "function",
          function: { name: "get_weather", description: "weather", parameters: {} },
        },
      ],
      onDelta: (delta) => deltas.push(delta),
    });

    expect(deltas).toEqual(["سلام ", "دنیا"]);
    expect(result.text).toBe("سلام دنیا");
    expect(result.toolCalls).toEqual([
      {
        id: "call_1",
        name: "get_weather",
        arguments: '{"place":"رشت","days":2}',
      },
    ]);
    expect(result.finishReason).toBe("tool_calls");
  });

  it("returns non-streaming JSON completions", async () => {
    server = await startMockServer(async (request, response) => {
      const body = request.json() as { stream: boolean; response_format?: unknown };
      expect(body.stream).toBe(false);
      expect(body.response_format).toEqual({ type: "json_object" });
      json(response, 200, {
        choices: [{ message: { content: '{"scope":"travel"}' } }],
      });
    });

    await expect(
      makeModel(server!.url).completeJson({
        messages: [{ role: "user", content: "hi" }],
      }),
    ).resolves.toBe('{"scope":"travel"}');
  });

  it("retries without response_format when the gateway rejects it", async () => {
    let calls = 0;
    server = await startMockServer(async (request, response) => {
      calls += 1;
      const body = request.json() as { response_format?: unknown };
      if (calls === 1) {
        expect(body.response_format).toBeDefined();
        json(response, 400, { error: { message: "unsupported" } });
        return;
      }
      expect(body.response_format).toBeUndefined();
      json(response, 200, { choices: [{ message: { content: "OK" } }] });
    });

    await expect(
      makeModel(server!.url).completeJson({ messages: [{ role: "user", content: "hi" }] }),
    ).resolves.toBe("OK");
    expect(calls).toBe(2);
  });

  it("maps auth failures and unreachable providers", async () => {
    server = await startMockServer((_request, response) => json(response, 401, {}));
    await expect(
      makeModel(server!.url).stream({ messages: [], tools: [] }),
    ).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "assistant_auth_failed",
    );
    await server.close();
    server = null;

    await expect(
      makeModel("http://127.0.0.1:9").stream({ messages: [], tools: [] }),
    ).rejects.toSatisfy(
      (error: unknown) => isAppError(error) && error.code === "assistant_unavailable",
    );
  });

  it("explains rejected requests and logs redacted upstream details", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    server = await startMockServer((_request, response) =>
      json(response, 400, {
        error: { message: "model deepseek-x is not supported (key sk-secret123)" },
      }),
    );

    await expect(
      makeModel(server!.url).stream({ messages: [], tools: [] }),
    ).rejects.toSatisfy(
      (error: unknown) =>
        isAppError(error) &&
        error.code === "upstream_error" &&
        /TRAVEL_MODEL/.test(error.message) &&
        /not supported/.test(JSON.stringify(error.details)),
    );

    const logged = spy.mock.calls.map((call) => call.join(" ")).join("\n");
    expect(logged).toContain("[travel:model]");
    expect(logged).toContain("model deepseek-x is not supported");
    expect(logged).not.toContain("sk-secret123");
    spy.mockRestore();
  });
});

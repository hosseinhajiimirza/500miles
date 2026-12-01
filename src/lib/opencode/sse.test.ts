import { describe, expect, it } from "vitest";
import { parseSSE, type SSEMessage } from "./sse";

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(chunks: string[]): Promise<SSEMessage[]> {
  const messages: SSEMessage[] = [];
  for await (const message of parseSSE(streamOf(chunks))) {
    messages.push(message);
  }
  return messages;
}

describe("parseSSE", () => {
  it("parses a single data frame", async () => {
    const messages = await collect(['data: {"type":"server.connected"}\n\n']);
    expect(messages).toEqual([{ data: '{"type":"server.connected"}' }]);
  });

  it("ignores comments and keep-alives", async () => {
    const messages = await collect([": heartbeat\n\n", "data: one\n\n"]);
    expect(messages.map((message) => message.data)).toEqual(["one"]);
  });

  it("joins multi-line data payloads", async () => {
    const messages = await collect(["data: line1\ndata: line2\n\n"]);
    expect(messages[0]?.data).toBe("line1\nline2");
  });

  it("handles CRLF split across chunks", async () => {
    const messages = await collect(["data: a\r", "\n\r", "\n"]);
    expect(messages.map((message) => message.data)).toEqual(["a"]);
  });

  it("handles a lone CR line ending", async () => {
    const messages = await collect(["data: a\r\r"]);
    expect(messages.map((message) => message.data)).toEqual(["a"]);
  });

  it("reads event, id and retry fields", async () => {
    const messages = await collect([
      "event: custom\nid: 7\nretry: 1500\ndata: payload\n\n",
    ]);
    expect(messages[0]).toMatchObject({ event: "custom", id: "7", retry: 1500, data: "payload" });
  });

  it("emits a trailing frame without a blank line", async () => {
    const messages = await collect(["data: last"]);
    expect(messages.map((message) => message.data)).toEqual(["last"]);
  });

  it("keeps JSON payloads intact when split mid-frame", async () => {
    const payload = '{"type":"session.text.delta","data":{"delta":"سلام"}}';
    const messages = await collect([
      "data: ",
      payload.slice(0, 10),
      payload.slice(10, 40),
      payload.slice(40),
      "\n\n",
    ]);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.data).toBe(payload);
  });

  it("stops cleanly when the consumer breaks early", async () => {
    let released = false;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode("data: one\n\n"));
        controller.enqueue(encoder.encode("data: two\n\n"));
      },
      cancel() {
        released = true;
      },
    });

    const seen: string[] = [];
    for await (const message of parseSSE(stream)) {
      seen.push(message.data);
      break;
    }

    expect(seen).toEqual(["one"]);
    expect(released).toBe(true);
  });
});

/**
 * Incremental Server-Sent Events parser.
 *
 * The OpenCode event endpoint sends `data: {json}` frames plus `: heartbeat`
 * comments, without an `event:` field. We still implement the full framing
 * rules (multi-line data, CRLF, comments, retry hints) because the stream is
 * chunked arbitrarily and the frame shape may evolve.
 */

export type SSEMessage = {
  event?: string;
  data: string;
  id?: string;
  retry?: number;
};

type State = {
  event?: string;
  data: string[];
  id?: string;
  retry?: number;
  seenData: boolean;
};

function createState(): State {
  return { data: [], seenData: false };
}

function dispatch(state: State): SSEMessage | null {
  if (!state.seenData && state.event === undefined && state.id === undefined) {
    // Comment-only frame or a stray blank line.
    return null;
  }
  return {
    data: state.data.join("\n"),
    ...(state.event === undefined ? {} : { event: state.event }),
    ...(state.id === undefined ? {} : { id: state.id }),
    ...(state.retry === undefined ? {} : { retry: state.retry }),
  };
}

/** Consumes one logical line; returns a message when the line ends a frame. */
function consumeLine(line: string, state: State): SSEMessage | null {
  if (line === "") {
    const message = dispatch(state);
    // A blank line always resets the frame.
    state.event = undefined;
    state.data = [];
    state.id = undefined;
    state.retry = undefined;
    state.seenData = false;
    return message;
  }

  if (line.startsWith(":")) {
    // Comment / keep-alive.
    return null;
  }

  const colon = line.indexOf(":");
  const field = colon === -1 ? line : line.slice(0, colon);
  let value = colon === -1 ? "" : line.slice(colon + 1);
  if (value.startsWith(" ")) value = value.slice(1);

  switch (field) {
    case "event":
      state.event = value;
      break;
    case "data":
      state.data.push(value);
      state.seenData = true;
      break;
    case "id":
      state.id = value;
      break;
    case "retry": {
      const retry = Number.parseInt(value, 10);
      if (Number.isFinite(retry) && retry >= 0) state.retry = retry;
      break;
    }
    default:
      // Unknown fields are ignored, per the SSE spec.
      break;
  }
  return null;
}

/**
 * Yields complete SSE messages from a byte stream.
 *
 * Handles `\n`, `\r\n` and lone `\r` line endings even when they are split
 * across chunks, and releases the reader when the consumer stops early.
 */
export async function* parseSSE(
  body: ReadableStream<Uint8Array>,
  signal?: AbortSignal,
): AsyncGenerator<SSEMessage> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const state = createState();
  let buffer = "";
  // A trailing `\r` may be the first half of a CRLF split across chunks.
  let carry = "";

  const drain = function* drainLines(): Generator<SSEMessage> {
    let newline = buffer.indexOf("\n");
    while (newline !== -1) {
      const line = buffer.slice(0, newline);
      buffer = buffer.slice(newline + 1);
      const message = consumeLine(line, state);
      if (message) yield message;
      newline = buffer.indexOf("\n");
    }
  };

  try {
    while (true) {
      if (signal?.aborted) return;
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      const chunk = carry + decoder.decode(value, { stream: true });
      carry = "";
      if (chunk.endsWith("\r")) {
        carry = "\r";
        buffer += chunk.slice(0, -1);
      } else {
        buffer += chunk;
      }
      // Normalize CRLF and lone CR to LF for line splitting.
      buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
      yield* drain();
    }

    buffer += carry + decoder.decode();
    buffer = buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (buffer.length > 0) {
      // Treat the end of the stream as a frame boundary.
      buffer += "\n";
    }
    yield* drain();

    const last = consumeLine("", state);
    if (last) yield last;
  } finally {
    try {
      await reader.cancel();
    } catch {
      // Already closed.
    }
    reader.releaseLock();
  }
}

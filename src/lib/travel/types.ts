/**
 * Minimal OpenAI-compatible chat types plus the travel agent protocol.
 * Client-safe: no Node imports.
 */

export type ApiToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type ModelMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ApiToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolSpec = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type ToolCall = {
  id: string;
  name: string;
  /** Raw JSON string produced by the model. */
  arguments: string;
};

export type ToolResult = {
  ok: boolean;
  /** Compact text returned to the model and shown as tool output. */
  summary: string;
  /** Optional short label for the UI. */
  detail?: string;
};

export type ChatModel = {
  model: string;
  stream: (input: {
    messages: ModelMessage[];
    tools: ToolSpec[];
    signal?: AbortSignal;
    onDelta?: (text: string) => void;
    toolChoice?: "auto" | "none";
    sessionId?: string;
  }) => Promise<{ text: string; toolCalls: ToolCall[]; finishReason?: string }>;

  completeJson: (input: {
    messages: ModelMessage[];
    signal?: AbortSignal;
    maxTokens?: number;
    sessionId?: string;
  }) => Promise<string>;
};

export type ToolRunner = {
  specs: ToolSpec[];
  label: (name: string) => string;
  run: (name: string, rawArguments: string, signal?: AbortSignal) => Promise<ToolResult>;
};

/** Events streamed to the browser over the POST response (SSE framing). */
export type TravelEvent =
  | { type: "meta"; sessionId: string; title: string; at: number }
  | {
      type: "status";
      status: "thinking" | "searching" | "writing" | "completed" | "aborted" | "error";
      at: number;
    }
  | {
      type: "tool";
      toolId: string;
      messageId: string;
      name: string;
      label: string;
      status: "started" | "success" | "failed";
      summary?: string;
      at: number;
    }
  | { type: "text-delta"; messageId: string; delta: string; at: number }
  | { type: "guard"; message: string; at: number }
  | { type: "done"; messageId: string; status: "completed" | "aborted" | "error"; at: number }
  | {
      type: "error";
      code: string;
      message: string;
      requestId?: string;
      upstreamStatus?: number;
      at: number;
    };

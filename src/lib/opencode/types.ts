/**
 * Minimal, tolerant types for the parts of the OpenCode V2 HTTP API that this
 * integration uses. Shapes were verified against the official OpenAPI
 * document (https://opencode.ai/docs/openapi.json, OpenCode 2.x).
 */

export type SessionOutcome = "succeeded" | "failed" | "interrupted";

export type OpenCodeSession = {
  id: string;
  title?: string;
  outcome?: SessionOutcome;
  location?: { directory: string };
  time?: {
    created: number;
    updated: number;
    busy?: number;
    idle?: number;
  };
};

export type OpenCodeMessage = {
  id: string;
  type: string;
  time?: { created: number; completed?: number };
  text?: string;
  content?: unknown[];
  finish?: string;
  error?: { type?: string; message?: string };
};

export type OpenCodeEvent = {
  id?: string;
  type: string;
  created?: number;
  data?: Record<string, unknown>;
};

export type ActiveSessions = Record<string, { type: "running" }>;

export type ServerInfo = {
  version?: string;
  url?: string;
};

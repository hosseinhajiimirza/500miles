"use client";

/**
 * Full chat experience for the 500 Miles assistant.
 *
 * The browser only ever talks to /api/* on this origin. OpenCode, its
 * credentials and the event stream stay on the server.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowUp,
  Bot,
  Check,
  CircleAlert,
  Lock,
  Loader2,
  MessageSquarePlus,
  Square,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import { ChatApiError, apiFetch, isChatApiError } from "@/lib/chat-client";
import type {
  ChatMessage,
  ChatStatus,
  ConversationSummary,
  ToolActivity,
} from "@/lib/chat-types";
import type { TravelEvent } from "@/lib/travel/types";
import { parseSSE } from "@/lib/opencode/sse";
import { cn, faNum } from "@/lib/format";

const STORAGE_KEY = "miles-chat-session";
const MAX_MESSAGE_CHARS = 4_000;

type Access = {
  mode: "open" | "login" | "disabled";
  signedIn: boolean;
  passwordRequired: boolean;
};

type SessionInfo = { user: { id: string }; access: Access };

type Connection = "connecting" | "live" | "offline";

const SUGGESTIONS = [
  "یک آخر هفتهٔ ۲ روزه از تهران به گیلان",
  "هوای رشت آخر هفته چطور است؟",
  "اقامتگاه و رستوران نزدیک لاهیجان",
  "مسیر و زمان رانندگی تهران تا ماسوله",
];

function statusLabel(status: ChatStatus): string {
  switch (status) {
    case "running":
      return "در حال کار";
    case "retrying":
      return "تلاش دوباره";
    case "completed":
      return "آماده";
    case "aborted":
      return "متوقف شد";
    case "error":
      return "خطا";
    default:
      return "آماده";
  }
}

function statusTone(status: ChatStatus): string {
  switch (status) {
    case "running":
    case "retrying":
      return "text-saffron";
    case "completed":
      return "text-emerald-300";
    case "aborted":
      return "text-amber-300";
    case "error":
      return "text-red-300";
    default:
      return "text-ink/50";
  }
}

type ToolEventLike = {
  toolId: string;
  name?: string;
  label?: string;
  status: ToolActivity["status"];
  input?: unknown;
  error?: string;
};

function mergeTool(tools: ToolActivity[], event: ToolEventLike): ToolActivity[] {
  const next: ToolActivity = {
    id: event.toolId,
    status: event.status,
    ...(event.name ? { name: event.name } : {}),
    ...(event.label ? { label: event.label } : {}),
    ...(event.input === undefined ? {} : { input: event.input }),
    ...(event.error ? { error: event.error } : {}),
  };

  if (!tools.some((tool) => tool.id === event.toolId)) return [...tools, next];
  return tools.map((tool) =>
    tool.id === event.toolId
      ? ({
          ...tool,
          ...next,
          name: next.name ?? tool.name,
          label: next.label ?? tool.label,
        } as ToolActivity)
      : tool,
  );
}

function friendlyError(code: string, fallback: string): string {
  switch (code) {
    case "assistant_auth_failed":
      return "کلید مدل رد شد. مقدار OPENCODE_API_KEY را بررسی کن.";
    case "assistant_unavailable":
      return "مدل در دسترس نیست. TRAVEL_MODEL و TRAVEL_INFERENCE_URL (Console یا Go) را بررسی کن.";
    case "assistant_timeout":
      return "پاسخ مدل طول کشید. دوباره تلاش کن.";
    case "upstream_error":
      return "سرور مدل درخواست را رد کرد. تنظیمات مدل را بررسی کن و کد پیگیری را در لاگ سرور جست‌وجو کن.";
    case "invalid_response":
      return "پاسخ مدل قابل خواندن نبود. دوباره تلاش کن.";
    case "rate_limited":
      return "محدودیت نرخ مدل فعال شد؛ کمی بعد دوباره تلاش کن.";
    case "insufficient_credits":
      return "اعتبار OpenCode Console تمام شده است. اگر اشتراک Go داری، TRAVEL_INFERENCE_URL را روی endpoint Go بگذار؛ وگرنه اعتبار اضافه کن.";
    default:
      return fallback;
  }
}

function messageTime(at: number): string {
  try {
    return new Intl.DateTimeFormat("fa-IR", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(at));
  } catch {
    return "";
  }
}

export function ChatDrawer({
  open,
  onClose,
  initialPrompt,
}: {
  open: boolean;
  onClose: () => void;
  initialPrompt?: string | null;
}) {
  const [access, setAccess] = useState<Access | null>(null);
  const [booted, setBooted] = useState(false);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [connection, setConnection] = useState<Connection>("connecting");
  const [activity, setActivity] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [errorRequestId, setErrorRequestId] = useState<string | null>(null);

  const activeIdRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  const autoSentRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const canChat =
    access !== null &&
    (access.mode === "open" || (access.mode === "login" && access.signedIn));

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const refreshHistory = useCallback(async (sessionId: string) => {
    const data = await apiFetch<{ messages: ChatMessage[] }>(
      `/api/travel/sessions/${sessionId}/messages?limit=200`,
    );
    setMessages(data.messages);
  }, []);

  const loadConversations = useCallback(async () => {
    const data = await apiFetch<{ conversations: ConversationSummary[] }>(
      "/api/travel/sessions",
    );
    setConversations(data.conversations);
    return data.conversations;
  }, []);

  const selectConversation = useCallback(
    async (sessionId: string) => {
      setActiveId(sessionId);
      activeIdRef.current = sessionId;
      window.localStorage.setItem(STORAGE_KEY, sessionId);
      setLoadingHistory(true);
      setError(null);
      setErrorRequestId(null);
      setActivity(null);
      try {
        await refreshHistory(sessionId);
        setStatus("idle");
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "بارگذاری گفتگو ناموفق بود.");
      } finally {
        setLoadingHistory(false);
      }
    },
    [refreshHistory],
  );

  const bootstrap = useCallback(async () => {
    try {
      const session = await apiFetch<SessionInfo>("/api/auth/session");
      setAccess(session.access);
      if (session.access.mode === "disabled") return;
      if (session.access.mode === "login" && !session.access.signedIn) return;

      const list = await loadConversations();
      try {
        const health = await apiFetch<{ configured: boolean }>("/api/travel/health");
        if (!health.configured) {
          setNotice(
            "دستیار سفر روی این سرور پیکربندی نشده است. OPENCODE_API_KEY را تنظیم کنید.",
          );
        }
      } catch {
        // History still works even if the health probe fails.
      }
      const stored = window.localStorage.getItem(STORAGE_KEY);
      const current = activeIdRef.current;
      const target =
        (current && list.some((item) => item.sessionId === current) ? current : null) ??
        (stored && list.some((item) => item.sessionId === stored) ? stored : null);

      if (target) {
        await selectConversation(target);
      } else {
        setActiveId(null);
        activeIdRef.current = null;
        setMessages([]);
        setStatus("idle");
      }
    } catch (caught) {
      if (isChatApiError(caught)) {
        if (caught.code === "login_required" || caught.code === "unauthorized") {
          setAccess((prev) => (prev ? { ...prev, signedIn: false } : prev));
          return;
        }
        if (caught.code === "chat_disabled") {
          setNotice(caught.message);
          return;
        }
      }
      setError(caught instanceof Error ? caught.message : "راه‌اندازی دستیار ناموفق بود.");
    } finally {
      setBooted(true);
    }
  }, [loadConversations, selectConversation]);

  // Initial load. The drawer is mounted per open cycle, so state starts fresh.
  useEffect(() => {
    if (!open) return;
    autoSentRef.current = false;
    // Deferred so the effect schedules work instead of setting state directly.
    const timer = window.setTimeout(() => {
      void bootstrap();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, bootstrap]);

  // Body scroll lock + Escape to close.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  const applyEvent = useCallback(
    (event: TravelEvent) => {
      switch (event.type) {
        case "meta":
          activeIdRef.current = event.sessionId;
          setActiveId(event.sessionId);
          window.localStorage.setItem(STORAGE_KEY, event.sessionId);
          setConversations((previous) => {
            if (previous.some((item) => item.sessionId === event.sessionId)) {
              return previous.map((item) =>
                item.sessionId === event.sessionId
                  ? { ...item, title: event.title, status: "running" }
                  : item,
              );
            }
            return [
              {
                sessionId: event.sessionId,
                title: event.title,
                directory: "",
                createdAt: event.at,
                updatedAt: event.at,
                status: "running",
              },
              ...previous,
            ];
          });
          break;
        case "status": {
          const mapped: ChatStatus =
            event.status === "completed"
              ? "completed"
              : event.status === "aborted"
                ? "aborted"
                : event.status === "error"
                  ? "error"
                  : "running";
          setStatus(mapped);
          setActivity(
            event.status === "thinking"
              ? "در حال فکر کردن…"
              : event.status === "searching"
                ? "در حال گرفتن دادهٔ زنده…"
                : event.status === "writing"
                  ? "در حال نوشتن برنامه…"
                  : null,
          );
          break;
        }
        case "text-delta":
          setMessages((previous) => {
            const index = previous.findIndex((message) => message.id === event.messageId);
            if (index === -1) {
              return [
                ...previous,
                {
                  id: event.messageId,
                  role: "assistant",
                  text: event.delta,
                  tools: [],
                  createdAt: event.at,
                  status: "streaming",
                },
              ];
            }
            const copy = [...previous];
            const message = copy[index];
            if (!message) return previous;
            copy[index] = { ...message, text: message.text + event.delta, status: "streaming" };
            return copy;
          });
          break;
        case "tool":
          setMessages((previous) => {
            const index = previous.findIndex((message) => message.id === event.messageId);
            if (index === -1) {
              return [
                ...previous,
                {
                  id: event.messageId,
                  role: "assistant",
                  text: "",
                  tools: mergeTool([], event),
                  createdAt: event.at,
                  status: "streaming",
                },
              ];
            }
            const copy = [...previous];
            const message = copy[index];
            if (!message) return previous;
            copy[index] = { ...message, tools: mergeTool(message.tools, event) };
            return copy;
          });
          setActivity(event.status === "started" ? `${event.label}…` : null);
          if (event.status === "failed" && event.summary) setNotice(event.summary);
          break;
        case "guard":
          setNotice(event.message);
          break;
        case "error":
          setStatus("error");
          setError(
            `${friendlyError(event.code, event.message)}${
              event.upstreamStatus ? ` (HTTP ${event.upstreamStatus})` : ""
            }`,
          );
          setErrorRequestId(event.requestId ?? null);
          setActivity(null);
          console.error("[travel]", event.code, event.requestId ?? "", event.message);
          setMessages((previous) =>
            previous.map((message) =>
              message.status === "streaming"
                ? { ...message, status: "failed" as const }
                : message,
            ),
          );
          break;
        case "done":
          setStatus(event.status);
          setActivity(null);
          setConnection("offline");
          setMessages((previous) =>
            previous.map((message) =>
              message.status === "streaming"
                ? {
                    ...message,
                    status:
                      event.status === "completed"
                        ? ("completed" as const)
                        : event.status === "aborted"
                          ? ("aborted" as const)
                          : ("failed" as const),
                  }
                : message,
            ),
          );
          void loadConversations().catch(() => undefined);
          break;
        default:
          break;
      }
    },
    [loadConversations],
  );

  // Keep the transcript pinned to the bottom.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [messages, loadingHistory]);

  const send = useCallback(
    async (raw: string) => {
      const prompt = raw.trim();
      if (!prompt || sendingRef.current) return;
      if (prompt.length > MAX_MESSAGE_CHARS) {
        setError(`پرسش نمی‌تواند بیشتر از ${faNum(MAX_MESSAGE_CHARS)} نویسه باشد.`);
        return;
      }

      sendingRef.current = true;
      setSending(true);
      setError(null);
      setErrorRequestId(null);
      setNotice(null);
      setInput("");
      setStatus("running");
      setActivity("در حال شروع…");
      setConnection("live");

      const controller = new AbortController();
      abortRef.current = controller;

      const localId = `local-${Date.now()}`;
      const optimistic: ChatMessage = {
        id: localId,
        role: "user",
        text: prompt,
        tools: [],
        createdAt: Date.now(),
        status: "completed",
      };
      setMessages((previous) => [...previous, optimistic]);

      try {
        const response = await fetch("/api/travel/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId: activeIdRef.current, prompt }),
          signal: controller.signal,
        });

        if (!response.ok) {
          let body: unknown = null;
          try {
            body = await response.json();
          } catch {
            body = null;
          }
          const errorBody = body as {
            error?: { code?: string; message?: string };
            requestId?: string;
          } | null;
          throw new ChatApiError(
            response.status,
            errorBody?.error?.code ?? "request_failed",
            errorBody?.error?.message ?? "ارسال پرسش ناموفق بود.",
            errorBody?.requestId,
          );
        }
        if (!response.body) throw new Error("پاسخ سرور قابل خواندن نبود.");
        const body = response.body;

        for await (const frame of parseSSE(body, controller.signal)) {
          let event: TravelEvent;
          try {
            event = JSON.parse(frame.data) as TravelEvent;
          } catch {
            continue;
          }
          applyEvent(event);
        }
        setActivity(null);
      } catch (caught) {
        if (controller.signal.aborted) {
          setStatus("aborted");
          setActivity(null);
          setConnection("offline");
          setMessages((previous) =>
            previous.map((message) =>
              message.status === "streaming"
                ? { ...message, status: "aborted" as const }
                : message,
            ),
          );
        } else {
          setMessages((previous) => previous.filter((message) => message.id !== localId));
          if (
            isChatApiError(caught) &&
            (caught.code === "login_required" || caught.code === "unauthorized")
          ) {
            setAccess((previous) => (previous ? { ...previous, signedIn: false } : previous));
            setNotice(caught.message);
          } else if (
            isChatApiError(caught) &&
            (caught.code === "chat_disabled" || caught.code === "assistant_unavailable")
          ) {
            setNotice(caught.message);
          } else {
            const code = isChatApiError(caught) ? caught.code : "request_failed";
            setError(
              friendlyError(
                code,
                caught instanceof Error ? caught.message : "ارسال پرسش ناموفق بود.",
              ),
            );
            setErrorRequestId(isChatApiError(caught) ? caught.requestId ?? null : null);
            if (isChatApiError(caught)) {
              console.error("[travel]", caught.code, caught.requestId ?? "", caught.message);
            }
            setInput(prompt);
          }
          setStatus("error");
          setActivity(null);
        }
      } finally {
        sendingRef.current = false;
        setSending(false);
        abortRef.current = null;
      }
    },
    [applyEvent],
  );

  // The hero search field hands its question to the drawer.
  useEffect(() => {
    if (!open || !booted || !canChat || autoSentRef.current) return;
    if (!initialPrompt) return;
    autoSentRef.current = true;
    // Deferred so the effect only schedules work instead of setting state.
    const timer = window.setTimeout(() => {
      void send(initialPrompt);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, booted, canChat, initialPrompt, send]);

  const stop = useCallback(() => {
    setStopping(true);
    abortRef.current?.abort();
    setStatus("aborted");
    setActivity(null);
    window.setTimeout(() => setStopping(false), 400);
  }, []);

  const startNewChat = useCallback(() => {
    setActiveId(null);
    activeIdRef.current = null;
    window.localStorage.removeItem(STORAGE_KEY);
    setMessages([]);
    setStatus("idle");
    setError(null);
    setErrorRequestId(null);
    setNotice(null);
    setInput("");
    inputRef.current?.focus();
  }, []);

  const removeConversation = useCallback(
    async (sessionId: string) => {
      if (!window.confirm("این گفتگو حذف شود؟")) return;
      try {
        await apiFetch(`/api/travel/sessions/${encodeURIComponent(sessionId)}`, {
          method: "DELETE",
        });
        setConversations((previous) =>
          previous.filter((item) => item.sessionId !== sessionId),
        );
        if (activeIdRef.current === sessionId) startNewChat();
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "حذف گفتگو ناموفق بود.");
      }
    },
    [startNewChat],
  );

  const login = useCallback(async () => {
    if (!password) return;
    setLoggingIn(true);
    setLoginError(null);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setPassword("");
      setAccess((previous) => (previous ? { ...previous, signedIn: true, mode: "login" } : previous));
      await bootstrap();
    } catch (caught) {
      setLoginError(caught instanceof Error ? caught.message : "ورود ناموفق بود.");
    } finally {
      setLoggingIn(false);
    }
  }, [bootstrap, password]);

  const submit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      void send(input);
    },
    [input, send],
  );

  // Auto-grow the composer.
  useEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 140)}px`;
  }, [input, open]);

  if (!open) return null;
  const running = status === "running" || status === "retrying";
  const selected = conversations.find((item) => item.sessionId === activeId) ?? null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-stretch justify-center bg-night/70 p-0 backdrop-blur-sm md:items-center md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="دستیار سفر ۵۰۰ مایل"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-4xl flex-col overflow-hidden border border-white/10 bg-night/95 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9)] md:h-[min(86vh,780px)] md:rounded-3xl">
        <header className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-saffron/15 text-saffron">
              <Bot size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-ink">دستیار سفر ۵۰۰ مایل</p>
              <p className="flex items-center gap-1.5 text-[0.68rem] text-ink/55">
                <span
                  className={cn(
                    "inline-block h-1.5 w-1.5 rounded-full",
                    connection === "live" ? "bg-emerald-400" : "bg-ink/30",
                  )}
                  aria-hidden="true"
                />
                <span className={statusTone(status)}>{activity ?? statusLabel(status)}</span>
                <span aria-hidden="true">·</span>
                <span>دادهٔ زنده</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Mobile conversation switcher */}
            <select
              aria-label="انتخاب گفتگو"
              className="max-w-[9.5rem] rounded-full border border-white/10 bg-black/30 px-2 py-1 text-[0.7rem] text-ink/80 md:hidden"
              value={activeId ?? ""}
              onChange={(event) => {
                const value = event.target.value;
                if (value) void selectConversation(value);
                else startNewChat();
              }}
            >
              <option value="">گفتگوی جدید</option>
              {conversations.map((conversation) => (
                <option key={conversation.sessionId} value={conversation.sessionId}>
                  {conversation.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={startNewChat}
              className="grid h-9 w-9 place-items-center rounded-full text-ink/65 transition hover:bg-white/10 hover:text-ink"
              aria-label="گفتگوی جدید"
              title="گفتگوی جدید"
            >
              <MessageSquarePlus size={17} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-full text-ink/65 transition hover:bg-white/10 hover:text-ink"
              aria-label="بستن دستیار"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="hidden w-60 shrink-0 flex-col border-e border-white/10 bg-black/20 md:flex">
            <p className="px-3 pb-1 pt-3 text-[0.68rem] font-bold uppercase tracking-wide text-ink/40">
              گفتگوها
            </p>
            <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
              {conversations.length === 0 && (
                <p className="px-2 py-3 text-[0.72rem] leading-6 text-ink/45">
                  هنوز گفتگویی ندارید. اولین پرسش را بفرستید.
                </p>
              )}
              {conversations.map((conversation) => (
                <div
                  key={conversation.sessionId}
                  className={cn(
                    "group flex items-center gap-1 rounded-xl border px-2 py-1.5 transition",
                    conversation.sessionId === activeId
                      ? "border-white/15 bg-white/10"
                      : "border-transparent hover:bg-white/[0.05]",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => void selectConversation(conversation.sessionId)}
                    className="min-w-0 flex-1 text-start"
                  >
                    <span className="block truncate text-[0.76rem] text-ink/85">
                      {conversation.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 text-[0.62rem] text-ink/40">
                      <span className={statusTone(conversation.status as ChatStatus)}>
                        {statusLabel(conversation.status as ChatStatus)}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeConversation(conversation.sessionId)}
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-ink/30 opacity-0 transition hover:bg-red-500/15 hover:text-red-300 group-hover:opacity-100"
                    aria-label={`حذف ${conversation.title}`}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col">
            {access?.mode === "disabled" && (
              <div className="m-4 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4 text-[0.78rem] leading-6 text-amber-100">
                <p className="flex items-center gap-2 font-bold">
                  <Lock size={15} aria-hidden="true" />
                  دستیار سفر در این نسخه فعال نیست
                </p>
                <p className="mt-1.5 text-amber-100/80">
                  {notice ??
                    "برای فعال‌سازی، OPENCODE_API_KEY و OPENCODE_ACCESS_PASSWORD را روی سرور تنظیم کنید."}
                </p>
              </div>
            )}

            {access?.mode === "login" && !access.signedIn && (
              <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-3 px-6 py-8">
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-saffron/15 text-saffron">
                  <Lock size={19} aria-hidden="true" />
                </span>
                <h2 className="text-center text-sm font-bold text-ink">ورود به دستیار سفر</h2>
                <p className="text-center text-[0.72rem] leading-6 text-ink/55">
                  برای ساختن برنامهٔ سفر با دادهٔ زنده، رمز دسترسی را وارد کن.
                </p>
                <form
                  className="mt-1 flex flex-col gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void login();
                  }}
                >
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="رمز دسترسی"
                    autoComplete="current-password"
                    className="rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-sm text-ink placeholder:text-ink/35 focus:border-saffron/60 focus:outline-none"
                  />
                  {loginError && (
                    <p role="alert" className="text-[0.72rem] text-red-300">
                      {loginError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={loggingIn || !password}
                    className="rounded-xl border border-white/20 bg-white/15 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {loggingIn ? "در حال ورود…" : "ورود"}
                  </button>
                </form>
              </div>
            )}

            {canChat && (
              <>
                <div
                  ref={scrollRef}
                  className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-5"
                  aria-live="polite"
                >
                  {loadingHistory && (
                    <p className="flex items-center justify-center gap-2 py-6 text-[0.75rem] text-ink/50">
                      <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                      در حال بارگذاری گفتگو…
                    </p>
                  )}

                  {!loadingHistory && messages.length === 0 && (
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-3 py-8 text-center">
                      <span className="grid h-12 w-12 place-items-center rounded-2xl bg-saffron/10 text-saffron">
                        <Bot size={22} aria-hidden="true" />
                      </span>
                      <p className="text-sm font-bold text-ink">برنامهٔ سفرت را همین‌جا بساز</p>
                      <p className="text-[0.75rem] leading-6 text-ink/55">
                        مقصد، تاریخ، بودجه و همراهانت را بگو. دستیار آب‌وهوا، مسیر و
                        مکان‌های واقعی را زنده بررسی می‌کند و برنامهٔ روز‌به‌روز می‌سازد.
                      </p>
                      <div className="mt-1 flex flex-wrap justify-center gap-1.5">
                        {SUGGESTIONS.map((suggestion) => (
                          <button
                            key={suggestion}
                            type="button"
                            onClick={() => void send(suggestion)}
                            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[0.68rem] text-ink/65 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-ink"
                          >
                            {suggestion}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((message) => (
                    <article
                      key={message.id}
                      className={cn(
                        "flex flex-col gap-1.5",
                        message.role === "user" ? "items-end" : "items-start",
                      )}
                    >
                      <div className="flex max-w-[92%] items-center gap-1.5 text-[0.62rem] text-ink/40">
                        <span>{message.role === "user" ? "شما" : "دستیار"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{messageTime(message.createdAt)}</span>
                      </div>

                      <div
                        className={cn(
                          "max-w-[92%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[0.82rem] leading-7",
                          message.role === "user"
                            ? "bg-white/12 text-ink"
                            : "border border-white/10 bg-black/25 text-ink/90",
                        )}
                      >
                        {message.text || (
                          <span className="inline-flex items-center gap-2 text-ink/50">
                            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                            در حال فکر کردن…
                          </span>
                        )}
                        {message.status === "streaming" && message.text.length > 0 && (
                          <span
                            className="ms-0.5 inline-block h-4 w-[2px] animate-pulse bg-saffron align-middle"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      {message.tools.length > 0 && (
                        <ul className="flex max-w-[92%] flex-wrap gap-1.5">
                          {message.tools.map((tool) => (
                            <li
                              key={tool.id}
                              title={tool.error ?? tool.label ?? tool.name ?? tool.id}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.64rem]",
                                tool.status === "failed"
                                  ? "border-red-400/25 bg-red-400/10 text-red-200"
                                  : tool.status === "success"
                                    ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
                                    : "border-white/10 bg-white/[0.04] text-ink/60",
                              )}
                            >
                              {tool.status === "success" ? (
                                <Check size={11} aria-hidden="true" />
                              ) : tool.status === "failed" ? (
                                <X size={11} aria-hidden="true" />
                              ) : (
                                <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                              )}
                              <Wrench size={10} aria-hidden="true" />
                              <span className="max-w-[11rem] truncate">
                                {tool.label ?? tool.name ?? "بررسی دادهٔ زنده"}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {message.error && (
                        <p className="max-w-[92%] text-[0.7rem] text-red-300">{message.error}</p>
                      )}
                    </article>
                  ))}
                </div>

                {(error || notice) && (
                  <div
                    role="alert"
                    className={cn(
                      "mx-4 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-[0.72rem] leading-6",
                      error
                        ? "border-red-400/25 bg-red-400/10 text-red-200"
                        : "border-amber-300/25 bg-amber-300/10 text-amber-100",
                    )}
                  >
                    <CircleAlert size={14} className="mt-1 shrink-0" aria-hidden="true" />
                    <span className="flex-1">
                      {error ?? notice}
                      {error && errorRequestId && (
                        <span className="mt-1 block text-[0.62rem] leading-5 text-current/70">
                          کد پیگیری:{" "}
                          <span dir="ltr" className="font-mono">
                            {errorRequestId}
                          </span>
                          {" — "}این کد را در لاگ سرور جست‌وجو کن
                          ({"docker compose logs web"}).
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setErrorRequestId(null);
                        setNotice(null);
                      }}
                      className="mt-0.5 rounded p-0.5 text-current/70 hover:text-current"
                      aria-label="بستن پیام"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                )}

                <form onSubmit={submit} className="border-t border-white/10 p-3">
                  <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2 focus-within:border-white/25">
                    <label htmlFor="assistant-input" className="sr-only">
                      پرسش از دستیار
                    </label>
                    <textarea
                      id="assistant-input"
                      ref={inputRef}
                      rows={1}
                      value={input}
                      onChange={(event) => setInput(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !event.shiftKey) {
                          event.preventDefault();
                          void send(input);
                        }
                      }}
                      placeholder="مقصد، تاریخ یا هر سؤال سفر…"
                      className="max-h-36 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-[0.82rem] leading-6 text-ink placeholder:text-ink/40 focus:outline-none"
                      autoComplete="off"
                    />
                    {running ? (
                      <button
                        type="button"
                        onClick={() => void stop()}
                        disabled={stopping}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-red-300/30 bg-red-400/15 text-red-200 transition hover:bg-red-400/25 disabled:opacity-50"
                        aria-label="توقف اجرا"
                        title="توقف اجرا"
                      >
                        {stopping ? (
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Square size={14} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!input.trim() || sending}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/25 bg-white/15 text-white transition hover:bg-white/25 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label="ارسال پرسش"
                      >
                        {sending ? (
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <ArrowUp size={16} aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                  <p className="mt-1.5 px-1 text-[0.62rem] leading-5 text-ink/40">
                    آب‌وهوا، مسیر و مکان‌ها زنده بررسی می‌شوند؛ قیمت و موجودی را قبل از
                    رزرو تأیید کن.
                    {selected ? ` · ${selected.title}` : " · گفتگوی جدید"}
                  </p>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}

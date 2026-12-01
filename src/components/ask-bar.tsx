"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUp, Mic, Sparkles } from "lucide-react";

const prompts = [
  "یک آخر هفتهٔ آرام، ۲ روزه",
  "با بچه‌ها کجا بریم؟",
  "کم‌هزینه و بدون رانندگی طولانی",
  "بهترین ماه برای ماسوله",
];

export function AskBar() {
  const [question, setQuestion] = useState("");
  const [sent, setSent] = useState(false);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!question.trim()) return;
    setSent(true);
  }

  return (
    <div className="glass-strong relative overflow-hidden rounded-[1.75rem] p-2.5 shadow-[0_30px_90px_-35px_rgba(0,0,0,0.9)]">
      <div
        className="pointer-events-none absolute -top-20 right-10 h-40 w-40 rounded-full bg-saffron/10 blur-3xl"
        aria-hidden="true"
      />

      <form onSubmit={submit} className="relative">
        <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-black/20 px-3 py-2">
          <Sparkles
            size={18}
            className="shrink-0 text-saffron"
            aria-hidden="true"
          />
          <label htmlFor="ask-anything" className="sr-only">
            هر چیزی دربارهٔ سفر بپرس
          </label>
          <input
            id="ask-anything"
            value={question}
            onChange={(event) => {
              setQuestion(event.target.value);
              setSent(false);
            }}
            placeholder="هر چیزی بپرس…"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[0.85rem] text-ink placeholder:text-ink/55 focus:outline-none"
            autoComplete="off"
          />
          <button
            type="button"
            aria-label="پرسش صوتی (به‌زودی)"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink/55 transition hover:bg-white/10 hover:text-ink"
          >
            <Mic size={16} aria-hidden="true" />
          </button>
          <button
            type="submit"
            aria-label="ارسال پرسش"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur-xl transition hover:bg-white/25"
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5 px-0.5 pb-0.5">
          {prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setQuestion(prompt);
                setSent(false);
              }}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[0.68rem] text-ink/65 transition hover:border-white/20 hover:bg-white/[0.08] hover:text-ink"
            >
              {prompt}
            </button>
          ))}
        </div>

        {sent && (
          <div
            role="status"
            className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-saffron/25 bg-saffron/[0.07] px-3 py-2.5 text-[0.72rem] text-saffron"
          >
            <span>دستیار هوشمند ۵۰۰ مایل به‌زودی فعال می‌شود.</span>
            <Link
              href="/plan"
              className="inline-flex items-center gap-1 font-bold text-ink hover:text-white"
            >
              فعلاً برنامه‌ساز را امتحان کن
              <ArrowLeft size={13} aria-hidden="true" />
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}

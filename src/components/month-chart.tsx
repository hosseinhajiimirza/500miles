"use client";

import { useState } from "react";
import type { MonthProfile } from "@/content/types";
import { monthName, cn, faNum } from "@/lib/format";
import { ScorePill } from "./ui";

function barTone(score: number, active: boolean) {
  if (active) return "bg-mint";
  if (score >= 9) return "bg-moss/75";
  if (score >= 7) return "bg-moss/40";
  if (score >= 5) return "bg-saffron/55";
  return "bg-clay/30";
}

export function MonthChart({
  months,
  destinationName,
}: {
  months: MonthProfile[];
  destinationName: string;
}) {
  const initial =
    months.find((m) => m.score === Math.max(...months.map((x) => x.score)))?.month ??
    2;
  const [selected, setSelected] = useState(initial);
  const active = months.find((m) => m.month === selected) ?? months[0]!;

  return (
    <div className="card min-w-0 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-medium text-ink/55">
            امتیاز سفر ماه‌به‌ماه
          </p>
          <p className="font-display text-sm font-bold text-ink">
            بهترین زمان برای {destinationName}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[0.65rem] text-ink/55">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-moss" /> عالی
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-saffron" /> متوسط
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-clay/45" /> سخت
          </span>
        </div>
      </div>

      <div className="no-scrollbar mt-5 w-full min-w-0 overflow-x-auto pb-1">
        <div className="flex min-w-[34rem] items-end gap-1.5">
          {months.map((m) => {
            const isActive = m.month === selected;
            return (
              <button
                key={m.month}
                type="button"
                onClick={() => setSelected(m.month)}
                aria-pressed={isActive}
                aria-label={`${monthName(m.month)} — امتیاز ${m.score} از ۱۰`}
                className="group flex flex-1 flex-col items-center gap-2"
              >
                <span
                  className={cn(
                    "w-full rounded-t-md transition-all duration-300",
                    barTone(m.score, isActive),
                    isActive ? "opacity-100" : "opacity-80 group-hover:opacity-100",
                  )}
                  style={{ height: `${m.score * 9 + 14}px` }}
                />
                <span
                  className={cn(
                    "whitespace-nowrap text-[0.62rem] transition",
                    isActive
                      ? "font-bold text-ink"
                      : "text-ink/50 group-hover:text-ink",
                  )}
                >
                  {monthName(m.month)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-display text-sm font-bold text-ink">
              {monthName(active.month)} — {active.headline}
            </p>
            <ScorePill score={active.score} />
          </div>
          <p className="mt-1 text-[0.8rem] leading-7 text-ink/60">{active.note}</p>
        </div>
        <p className="shrink-0 text-[0.68rem] text-ink/50">
          {faNum(active.score)} از ۱۰
        </p>
      </div>
    </div>
  );
}

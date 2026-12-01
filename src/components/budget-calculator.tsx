"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Wallet } from "lucide-react";
import { destinations, getDestination } from "@/content/destinations";
import type { BudgetTier } from "@/content/types";
import { estimateBudget, TIERS } from "@/lib/budget";
import { cn, faNum, formatToman, shortToman } from "@/lib/format";

const tierKeys = Object.keys(TIERS) as BudgetTier[];

function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-white/12 bg-white/[0.04] px-3 py-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`کاهش ${label}`}
        className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-ink/65 transition hover:border-white/30 hover:text-ink disabled:opacity-30"
      >
        <Minus size={14} />
      </button>
      <span className="num text-sm font-bold text-mint">{faNum(value)}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`افزایش ${label}`}
        className="grid h-8 w-8 place-items-center rounded-full border border-white/10 text-ink/65 transition hover:border-white/30 hover:text-ink disabled:opacity-30"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function BudgetCalculator({
  initialDestination = "rasht",
}: {
  initialDestination?: string;
}) {
  const [slug, setSlug] = useState(initialDestination);
  const [days, setDays] = useState(3);
  const [travelers, setTravelers] = useState(4);
  const [tier, setTier] = useState<BudgetTier>("mid");

  const destination = getDestination(slug) ?? destinations[0]!;
  const rooms = Math.max(1, Math.ceil(travelers / 2));
  const activityPerPerson = destination.pois
    .filter((p) => p.highlight)
    .reduce((sum, p) => sum + p.feeToman, 0);

  const budget = useMemo(
    () =>
      estimateBudget({
        days,
        tier,
        party: "family",
        travelers,
        rooms,
        priceIndex: destination.priceIndex,
        roundTripKm: destination.drive.km * 2,
        routeSlug: "azadrah",
        activityPerPerson,
      }),
    [days, tier, travelers, rooms, destination, activityPerPerson],
  );

  const rows = [
    { label: "اقامت", value: budget.lodging, color: "#d8ede1" },
    { label: "غذا", value: budget.food, color: "#9cc6ac" },
    { label: "سوخت و مسیر", value: budget.transport, color: "#9cc9cf" },
    { label: "بلیط و تفریح", value: budget.activities, color: "#dc9a3c" },
    { label: "هزینه‌های پیش‌بینی‌نشده", value: budget.misc, color: "#b64f2e" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <div className="card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/10 text-mint">
            <Wallet size={17} aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-sm font-bold text-ink">محاسبهٔ هزینه</p>
            <p className="text-[0.7rem] text-ink/75">برای گروه خودت تنظیم کن</p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="budget-destination" className="field-label">
              مقصد
            </label>
            <select
              id="budget-destination"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="field appearance-none"
            >
              {destinations.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="field-label">سطح اقامت و غذا</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
              {tierKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTier(key)}
                  aria-pressed={tier === key}
                  title={TIERS[key].hint}
                  className={cn(
                    "rounded-xl px-2 py-2.5 text-[0.78rem] font-bold transition",
                    tier === key ? "bg-white/15 text-ink" : "text-ink/65 hover:text-ink",
                  )}
                >
                  {TIERS[key].label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[0.68rem] text-ink/75">{TIERS[tier].hint}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="field-label">تعداد روز</span>
              <Stepper value={days} min={2} max={4} onChange={setDays} label="روز" />
            </div>
            <div>
              <span className="field-label">تعداد نفرات</span>
              <Stepper
                value={travelers}
                min={1}
                max={8}
                onChange={setTravelers}
                label="نفر"
              />
            </div>
          </div>

          <p className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-[0.7rem] leading-6 text-ink/55">
            {faNum(budget.nights)} شب اقامت، {faNum(budget.rooms)} اتاق،{" "}
            {faNum(budget.travelers)} نفر. مسیر رفت و برگشت با خودروی شخصی و
            آزادراه.
          </p>
        </div>
      </div>

      <div className="card flex flex-col p-5 sm:p-6">
        <p className="text-[0.72rem] font-medium text-ink/75">برآورد کل سفر</p>
        <div className="mt-1 flex flex-wrap items-end gap-x-3 gap-y-1">
          <p className="font-display text-3xl font-extrabold text-mint num">
            {formatToman(budget.total)}
          </p>
          <p className="mb-1 text-[0.72rem] text-ink/75 num">
            حدود {shortToman(budget.total)}
          </p>
        </div>
        <p className="mt-1 text-[0.75rem] text-ink/75 num">
          هر نفر: {formatToman(budget.perPerson)} · بازهٔ واقع‌بینانه:{" "}
          {shortToman(budget.low)} تا {shortToman(budget.high)}
        </p>

        <div className="mt-5 h-3 w-full overflow-hidden rounded-full bg-white/10">
          <div className="flex h-full w-full">
            {rows.map((row) => (
              <span
                key={row.label}
                style={{
                  width: `${(row.value / Math.max(1, budget.total)) * 100}%`,
                  background: row.color,
                }}
              />
            ))}
          </div>
        </div>

        <ul className="mt-5 divide-y divide-line/70">
          {rows.map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex items-center gap-2 text-[0.8rem] text-ink/75">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: row.color }}
                />
                {row.label}
              </span>
              <span className="num text-[0.78rem] font-semibold text-ink/80">
                {formatToman(row.value, false)}
                <span className="mr-1 text-[0.62rem] font-normal text-ink/75">تومان</span>
              </span>
            </li>
          ))}
        </ul>

        <p className="mt-auto pt-4 text-[0.65rem] leading-5 text-ink/75">
          قیمت‌ها تخمینی و بر اساس آذر ۱۴۰۵ است؛ اقامت و ماه سفر می‌تواند نتیجه
          را تا ۳۰٪ تغییر دهد. جزئیات را در صفحهٔ برنامه ببینید.
        </p>
      </div>
    </div>
  );
}

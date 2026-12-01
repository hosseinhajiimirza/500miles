"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowLeft, CalendarDays, MapPin, Sparkles, Users, Wallet } from "lucide-react";
import { destinations, getDestination } from "@/content/destinations";
import { routes } from "@/content/routes";
import type { BudgetTier, Party, RouteSlug } from "@/content/types";
import { PARTIES, TIERS } from "@/lib/budget";
import { cn, faNum, formatDuration } from "@/lib/format";

type RouteChoice = "auto" | RouteSlug;

const dayOptions = [
  { value: 2, label: "۲ روز", note: "۱ شب" },
  { value: 3, label: "۳ روز", note: "۲ شب" },
  { value: 4, label: "۴ روز", note: "۳ شب" },
];

export function PlannerForm({
  defaultDestination = "rasht",
  defaultDays = 3,
  defaultTier = "mid",
  defaultParty = "family",
  defaultRoute = "auto",
  month,
  compact = false,
}: {
  defaultDestination?: string;
  defaultDays?: number;
  defaultTier?: BudgetTier;
  defaultParty?: Party;
  defaultRoute?: RouteChoice;
  month: number;
  compact?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [to, setTo] = useState(defaultDestination);
  const [days, setDays] = useState(defaultDays);
  const [tier, setTier] = useState<BudgetTier>(defaultTier);
  const [party, setParty] = useState<Party>(defaultParty);
  const [route, setRoute] = useState<RouteChoice>(defaultRoute);

  const destination = getDestination(to);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams({
      to,
      days: String(days),
      month: String(month),
      tier,
      party,
    });
    if (route !== "auto") params.set("route", route);
    startTransition(() => router.push(`/plan?${params.toString()}`));
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        "card relative overflow-hidden p-5 sm:p-6",
      )}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/10 text-mint">
            <Sparkles size={16} aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-sm font-bold text-ink">برنامه‌ساز سفر</p>
            <p className="text-[0.7rem] text-ink/55">ساعت‌به‌ساعت، با هزینه</p>
          </div>
        </div>
        {destination && (
          <span className="hidden items-center gap-1 text-[0.72rem] text-ink/55 sm:flex">
            <MapPin size={13} aria-hidden="true" />
            {faNum(destination.drive.km)} کیلومتر · {formatDuration(destination.drive.minutes)}
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="planner-to" className="field-label">
            مقصد
          </label>
          <div className="relative">
            <MapPin
              size={16}
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-moss"
              aria-hidden="true"
            />
            <select
              id="planner-to"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="field appearance-none pr-10"
            >
              {destinations.map((d) => (
                <option key={d.slug} value={d.slug}>
                  {d.name} — {d.kicker}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <span className="field-label">مدت سفر</span>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
            {dayOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDays(option.value)}
                aria-pressed={days === option.value}
                className={cn(
                  "rounded-xl px-2 py-2 text-center transition",
                  days === option.value
                    ? "bg-white/15 text-ink shadow-sm ring-1 ring-white/15"
                    : "text-ink/75 hover:text-ink",
                )}
              >
                <span className="block text-[0.8rem] font-bold">{option.label}</span>
                <span className="block text-[0.62rem] opacity-90">{option.note}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <span className="field-label flex items-center gap-1">
            <Wallet size={13} aria-hidden="true" /> سطح بودجه
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
            {(Object.keys(TIERS) as BudgetTier[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTier(key)}
                aria-pressed={tier === key}
                title={TIERS[key].hint}
                className={cn(
                  "rounded-xl px-2 py-2.5 text-[0.8rem] font-bold transition",
                  tier === key
                    ? "bg-white/15 text-ink"
                    : "text-ink/75 hover:text-ink",
                )}
              >
                {TIERS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label flex items-center gap-1">
            <Users size={13} aria-hidden="true" /> همراهان
          </span>
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-white/12 bg-white/[0.04] p-1.5">
            {(Object.keys(PARTIES) as Party[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setParty(key)}
                aria-pressed={party === key}
                className={cn(
                  "rounded-xl px-2 py-2.5 text-[0.8rem] font-bold transition",
                  party === key
                    ? "bg-white/15 text-ink"
                    : "text-ink/75 hover:text-ink",
                )}
              >
                {PARTIES[key].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <fieldset className="mt-4">
        <legend className="field-label flex items-center gap-1">
          <CalendarDays size={13} aria-hidden="true" /> مسیر
        </legend>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setRoute("auto")}
            aria-pressed={route === "auto"}
            className={cn(
              "rounded-full border px-3 py-1.5 text-[0.72rem] font-medium transition",
              route === "auto"
                ? "border-white/30 bg-white/15 text-ink"
                : "border-white/12 bg-white/[0.04] text-ink/65 hover:border-white/30",
            )}
          >
            پیشنهاد ما
          </button>
          {routes.map((r) => (
            <button
              key={r.slug}
              type="button"
              onClick={() => setRoute(r.slug)}
              aria-pressed={route === r.slug}
              className={cn(
                "rounded-full border px-3 py-1.5 text-[0.72rem] font-medium transition",
                route === r.slug
                  ? "border-white/30 bg-white/15 text-ink"
                  : "border-white/12 bg-white/[0.04] text-ink/65 hover:border-white/30",
              )}
            >
              {r.name}
            </button>
          ))}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={pending}
        className="glass-cta mt-5 w-full"
      >
        {pending ? "در حال ساخت برنامه…" : "برنامهٔ سفر من را بساز"}
        <ArrowLeft size={17} aria-hidden="true" />
      </button>

      <p className="mt-3 text-center text-[0.67rem] leading-5 text-ink/75">
        رایگان و بدون ثبت‌نام · قابل ذخیره و چاپ
      </p>
    </form>
  );
}

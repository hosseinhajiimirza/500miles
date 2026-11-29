"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Clock, MapPin } from "lucide-react";
import type { Destination } from "@/content/types";
import { cn, faNum, formatDuration, monthName } from "@/lib/format";
import { Scene } from "./scene";

type CardData = Pick<
  Destination,
  "slug" | "name" | "kicker" | "tagline" | "reason" | "scene" | "tags" | "drive" | "bestMonths"
>;

export function DestinationGrid({ items }: { items: CardData[] }) {
  const tags = useMemo(() => {
    const all = new Set<string>();
    items.forEach((d) => d.tags.forEach((t) => all.add(t)));
    return ["همه", ...Array.from(all).slice(0, 8)];
  }, [items]);
  const [tag, setTag] = useState("همه");

  const filtered =
    tag === "همه" ? items : items.filter((d) => d.tags.includes(tag));

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {tags.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTag(t)}
            aria-pressed={tag === t}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-[0.75rem] font-medium transition",
              tag === t
                ? "border-white/30 bg-white/15 text-ink"
                : "border-white/12 bg-white/[0.04] text-ink/65 hover:border-white/30 hover:text-ink",
            )}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((d) => (
          <Link
            key={d.slug}
            href={`/destinations/${d.slug}`}
            className="group card overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
          >
            <div className="relative aspect-[16/10] overflow-hidden">
              <div className="h-full w-full transition duration-500 group-hover:scale-[1.03]">
                <Scene variant={d.scene} decorative />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-night/65 via-transparent to-transparent" />
              <span className="absolute right-4 top-4 rounded-full border border-white/20 bg-black/40 px-2.5 py-1 text-[0.65rem] font-semibold text-ink backdrop-blur-xl">
                {d.kicker}
              </span>
              <div className="absolute bottom-3 right-4 left-4 flex items-end justify-between gap-2">
                <h3 className="font-display text-xl font-extrabold text-paper drop-shadow">
                  {d.name}
                </h3>
                <span className="flex items-center gap-1 rounded-full border border-white/15 bg-black/40 px-2 py-1 text-[0.65rem] text-ink backdrop-blur-xl">
                  <MapPin size={11} aria-hidden="true" />
                  {faNum(d.drive.km)} کیلومتر
                </span>
              </div>
            </div>
            <div className="p-5">
              <p className="text-[0.85rem] leading-7 text-ink/65">{d.tagline}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.7rem] text-ink/55">
                <span className="flex items-center gap-1">
                  <Clock size={12} aria-hidden="true" />
                  {formatDuration(d.drive.minutes)}
                </span>
                <span aria-hidden="true">·</span>
                <span>بهترین ماه: {d.bestMonths.map(monthName).join("، ")}</span>
              </div>
              <p className="mt-3 border-t border-white/10 pt-3 text-[0.72rem] leading-6 text-moss">
                {d.reason}
              </p>
            </div>
          </Link>
        ))}
      </div>

      {filtered.length === 0 && (
        <p className="mt-10 rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-ink/55">
          مقصدی با این ویژگی پیدا نشد.
        </p>
      )}
    </div>
  );
}

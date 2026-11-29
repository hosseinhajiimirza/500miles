"use client";

import Link from "next/link";
import { useState } from "react";
import { Route as RouteIcon } from "lucide-react";
import type { RouteOption } from "@/content/types";
import { routes } from "@/content/routes";
import { cn, faNum, formatDuration, formatToman } from "@/lib/format";

const cities: Array<{
  name: string;
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  anchor?: "start" | "middle" | "end";
  minor?: boolean;
}> = [
  { name: "آستارا", x: 230, y: 95, dx: 12, dy: -2, anchor: "start" },
  { name: "ماسوله", x: 305, y: 178, dx: -10, dy: -18, anchor: "end", minor: true },
  { name: "بندر انزلی", x: 330, y: 175, dx: -12, dy: 28, anchor: "end", minor: true },
  { name: "رشت", x: 355, y: 215, dx: 14, dy: 24, anchor: "start" },
  { name: "لاهیجان", x: 420, y: 190, dx: 12, dy: -2, anchor: "start" },
  { name: "منجیل", x: 420, y: 290, dx: -10, dy: 6, anchor: "end" },
  { name: "قزوین", x: 450, y: 355, dx: -10, dy: 8, anchor: "end" },
  { name: "چالوس", x: 545, y: 245, dx: 10, dy: 18, anchor: "start" },
  { name: "تهران", x: 600, y: 430, dy: 24 },
  { name: "آمل", x: 635, y: 275, dx: 10, dy: 20, anchor: "start" },
];

export function RouteMap() {
  const [selected, setSelected] = useState<RouteOption>(routes[0]!);
  const points = selected.path.map(([x, y]) => `${x},${y}`).join(" ");

  return (
    <div className="card overflow-hidden">
      <div className="relative bg-[#dfe9e0]">
        <svg
          viewBox="150 40 600 440"
          className="h-auto w-full"
          role="img"
          aria-label="نقشهٔ شماتیک مسیرهای تهران به گیلان"
        >
          <defs>
            <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#123340" />
              <stop offset="100%" stopColor="#081820" />
            </linearGradient>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0 L0 0 0 40" fill="none" stroke="#9cc9cf" strokeWidth="0.4" opacity="0.12" />
            </pattern>
          </defs>

          <rect width="900" height="520" fill="#06141c" />
          <rect width="900" height="520" fill="url(#grid)" />

          <path
            d="M0,0 L900,0 L900,220 C860,225 830,235 800,240 C770,246 740,250 710,255 C680,260 660,268 635,275 C600,285 570,258 545,245 C520,232 490,215 465,205 C430,192 410,190 390,188 C365,185 345,182 330,175 C305,163 285,143 260,120 C240,102 225,90 210,80 C170,55 100,25 0,0 Z"
            fill="url(#sea)"
          />
          <text
            x="500"
            y="105"
            fill="#9cc9cf"
            fontSize="16"
            opacity="0.75"
            style={{ fontFamily: "var(--font-body)" }}
          >
            دریای خزر
          </text>

          {[318, 335, 352].map((y) => (
            <path
              key={y}
              d={`M40,${y} q25,-6 50,0 t50,0 t50,0 t50,0 t50,0`}
              fill="none"
              stroke="#9cc9cf"
              strokeWidth="1.2"
              opacity="0.16"
            />
          ))}

          {routes.map((r) => {
            const d = r.path.map(([x, y]) => `${x},${y}`).join(" ");
            const isSelected = r.slug === selected.slug;
            return (
              <g key={r.slug}>
                <polyline
                  points={d}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 9 : 6}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isSelected ? 0.9 : 0.4}
                />
                <polyline
                  points={d}
                  fill="none"
                  stroke={r.color}
                  strokeWidth={isSelected ? 4 : 2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isSelected ? 1 : 0.3}
                  strokeDasharray={isSelected ? undefined : "6 6"}
                />
              </g>
            );
          })}

          {cities.map((c) => (
            <g
              key={c.name}
              className={c.minor ? "hidden md:block" : undefined}
            >
              <circle cx={c.x} cy={c.y} r="4" fill="#f1ede3" />
              <circle cx={c.x} cy={c.y} r="8" fill="#f1ede3" opacity="0.16" />
              <text
                x={c.x + (c.dx ?? 0)}
                y={c.y + (c.dy ?? 0)}
                textAnchor={c.anchor ?? "middle"}
                fontSize="13.5"
                fill="#f1ede3"
                stroke="#06141c"
                strokeWidth="3.5"
                paintOrder="stroke"
                strokeLinejoin="round"
                style={{ fontFamily: "var(--font-body)" }}
                fontWeight={c.name === "تهران" || c.name === "رشت" ? 700 : 400}
              >
                {c.name}
              </text>
            </g>
          ))}

          <polyline points={points} fill="none" stroke="none" />

          <g transform="translate(712 448)" opacity="0.7">
            <circle r="26" fill="#0b1d26" opacity="0.8" />
            <path d="M0,-16 L6,8 L0,3 L-6,8 Z" fill="#d8ede1" />
            <text y="22" textAnchor="middle" fontSize="10" fill="#d8ede1" style={{ fontFamily: "var(--font-body)" }}>
              شمال
            </text>
          </g>
        </svg>

        <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full border border-white/15 bg-black/40 px-3 py-1.5 text-[0.62rem] text-ink/55 backdrop-blur-xl">
          <RouteIcon size={12} aria-hidden="true" />
          نقشهٔ شماتیک — مقیاس ندارد
        </div>
      </div>

      <div className="border-b border-line p-3">
        <div className="grid gap-1.5 sm:grid-cols-3">
          {routes.map((r) => (
            <button
              key={r.slug}
              type="button"
              onClick={() => setSelected(r)}
              aria-pressed={selected.slug === r.slug}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-right transition",
                selected.slug === r.slug
                  ? "border-white/30 bg-white/15 text-ink"
                  : "border-white/12 bg-white/[0.04] text-ink/60 hover:border-white/25",
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: selected.slug === r.slug ? "#f1ede3" : r.color }}
                />
                <span className="text-[0.78rem] font-semibold">{r.name}</span>
              </span>
              <span className="num text-[0.65rem]">{formatDuration(r.minutes)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{selected.badge}</span>
          <span className="chip num">{faNum(selected.km)} کیلومتر</span>
          <span className="chip num">{formatDuration(selected.minutes)}</span>
          <span className="chip num">
            عوارض: {selected.toll === 0 ? "ندارد" : formatToman(selected.toll)}
          </span>
        </div>
        <p className="mt-3 text-[0.85rem] leading-7 text-ink/75">{selected.summary}</p>
        <p className="mt-2 text-[0.72rem] text-clay-ink">
          <span className="font-semibold">مناسب برای:</span> {selected.bestFor}
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-[0.7rem] text-ink/75">
          <Link href="/routes" className="link-underline">
            مقایسهٔ کامل مسیرها
          </Link>
          <Link href="/plan" className="link-underline">
            ساخت برنامه بر اساس این مسیر
          </Link>
        </div>
      </div>
    </div>
  );
}

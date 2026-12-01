"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { LogoLink } from "./logo";
import { cn } from "@/lib/format";

const nav = [
  { href: "/destinations", label: "مقصدها" },
  { href: "/routes", label: "مسیرها" },
  { href: "/plan", label: "برنامه‌ریز" },
  { href: "/budget", label: "هزینه" },
  { href: "/about", label: "درباره" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <header className="no-print fixed inset-x-0 top-3 z-50 px-3 sm:top-5">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 rounded-full border border-white/12 bg-white/[0.055] px-3 shadow-[0_24px_70px_-28px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:px-4">
        <LogoLink />

        <nav
          aria-label="منوی اصلی"
          className="hidden items-center gap-0.5 lg:flex"
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-full border border-transparent px-3.5 py-2 text-[0.8rem] transition",
                isActive(item.href)
                  ? "border-white/12 bg-white/10 font-semibold text-ink"
                  : "text-ink/70 hover:bg-white/5 hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/plan"
            className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-[0.72rem] font-bold text-white backdrop-blur-xl transition hover:bg-white/20 sm:inline-flex"
          >
            برنامهٔ سفر من
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "بستن منو" : "باز کردن منو"}
            className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-white/5 text-ink backdrop-blur-xl transition hover:bg-white/10 lg:hidden"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-menu"
          className="mx-auto mt-2 max-w-6xl overflow-hidden rounded-3xl border border-white/12 bg-night/75 p-3 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] backdrop-blur-2xl lg:hidden"
        >
          <nav aria-label="منوی موبایل" className="flex flex-col">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-2xl px-4 py-3.5 text-[0.95rem] transition",
                  isActive(item.href)
                    ? "bg-white/10 font-semibold text-ink"
                    : "text-ink/75 hover:bg-white/5",
                )}
              >
                {item.label}
                <span aria-hidden="true" className="text-ink/30">
                  ←
                </span>
              </Link>
            ))}
          </nav>
          <Link
            href="/plan"
            onClick={() => setOpen(false)}
            className="glass-cta mt-3 w-full !py-3 text-[0.8rem]"
          >
            ساخت برنامهٔ سفر
          </Link>
        </div>
      )}
    </header>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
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
    <header className="no-print sticky top-0 z-50 border-b border-line/70 bg-cream/85 backdrop-blur-xl">
      <div className="wrap flex h-[4.5rem] items-center justify-between gap-4">
        <LogoLink />

        <nav aria-label="منوی اصلی" className="hidden items-center gap-1 lg:flex">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-full px-3.5 py-2 text-sm transition",
                isActive(item.href)
                  ? "bg-forest/8 font-semibold text-forest"
                  : "text-ink/75 hover:bg-forest/5 hover:text-ink",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/plan" className="btn-primary hidden !px-4 !py-2.5 sm:inline-flex">
            برنامهٔ سفر من
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "بستن منو" : "باز کردن منو"}
            className="grid h-10 w-10 place-items-center rounded-full border border-line-strong bg-paper text-ink lg:hidden"
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="mobile-menu"
          className="border-t border-line bg-paper px-5 pb-6 pt-3 lg:hidden"
        >
          <nav aria-label="منوی موبایل" className="flex flex-col">
            {nav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between border-b border-line/60 py-3.5 text-[0.95rem]",
                  isActive(item.href) ? "font-semibold text-forest" : "text-ink/75",
                )}
              >
                {item.label}
                <span aria-hidden="true" className="text-ink/25">
                  ←
                </span>
              </Link>
            ))}
          </nav>
          <Link
            href="/plan"
            onClick={() => setOpen(false)}
            className="btn-primary mt-4 w-full"
          >
            ساخت برنامهٔ سفر
          </Link>
        </div>
      )}
    </header>
  );
}

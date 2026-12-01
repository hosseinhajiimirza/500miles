import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/format";

export function SectionHeading({
  eyebrow,
  title,
  description,
  href,
  linkLabel = "همه را ببینید",
  align = "start",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  href?: string;
  linkLabel?: string;
  align?: "start" | "center";
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between",
        align === "center" && "sm:flex-col sm:items-center sm:text-center",
      )}
    >
      <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="mt-2 text-balance font-display text-2xl font-extrabold text-ink text-glow sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2 text-sm leading-8 text-ink/60 sm:text-[0.95rem]">
            {description}
          </p>
        )}
      </div>
      {href && (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-saffron hover:text-ink"
        >
          {linkLabel}
          <ArrowLeft
            size={16}
            className="transition group-hover:-translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      )}
    </div>
  );
}

export function Stat({
  value,
  label,
  note,
  tone = "light",
}: {
  value: string;
  label: string;
  note?: string;
  tone?: "light" | "dark";
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 backdrop-blur-xl",
        tone === "light"
          ? "border-white/12 bg-white/[0.05]"
          : "border-white/10 bg-black/20",
      )}
    >
      <p className="font-display text-2xl font-extrabold text-mint num">
        {value}
      </p>
      <p className="mt-1 text-[0.72rem] font-medium text-ink/55">{label}</p>
      {note && <p className="mt-0.5 text-[0.68rem] text-ink/40">{note}</p>}
    </div>
  );
}

export function ScorePill({ score }: { score: number }) {
  const tone =
    score >= 9
      ? "bg-mint text-night"
      : score >= 7
        ? "bg-moss/20 text-mint"
        : score >= 5
          ? "bg-saffron/20 text-saffron"
          : "bg-clay/15 text-clay-ink";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-bold num",
        tone,
      )}
    >
      {new Intl.NumberFormat("fa-IR").format(score)}
      <span className="font-medium opacity-70">/ ۱۰</span>
    </span>
  );
}

export function ArrowLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-saffron",
        className,
      )}
    >
      {children}
      <ArrowLeft size={16} className="transition group-hover:-translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

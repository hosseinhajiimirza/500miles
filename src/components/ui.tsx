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
        <h2 className="mt-2 text-balance font-display text-2xl font-extrabold text-forest sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2 text-sm leading-8 text-ink/75 sm:text-[0.95rem]">
            {description}
          </p>
        )}
      </div>
      {href && (
        <Link
          href={href}
          className="group inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-clay-ink hover:text-clay"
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
        "rounded-2xl border p-4",
        tone === "light"
          ? "border-line bg-paper/70"
          : "border-paper/15 bg-paper/5",
      )}
    >
      <p
        className={cn(
          "font-display text-2xl font-extrabold num",
          tone === "light" ? "text-forest" : "text-paper",
        )}
      >
        {value}
      </p>
      <p
        className={cn(
          "mt-1 text-[0.72rem] font-medium",
          tone === "light" ? "text-ink/75" : "text-paper/70",
        )}
      >
        {label}
      </p>
      {note && (
        <p
          className={cn(
            "mt-0.5 text-[0.68rem]",
            tone === "light" ? "text-ink/75" : "text-paper/65",
          )}
        >
          {note}
        </p>
      )}
    </div>
  );
}

export function ScorePill({ score }: { score: number }) {
  const tone =
    score >= 9
      ? "bg-forest text-paper"
      : score >= 7
        ? "bg-moss/15 text-forest"
        : score >= 5
          ? "bg-saffron/25 text-clay-ink"
          : "bg-clay/10 text-clay-ink";
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.7rem] font-bold num", tone)}>
      {new Intl.NumberFormat("fa-IR").format(score)}
      <span className="font-medium opacity-90">/ ۱۰</span>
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
        "group inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:text-moss",
        className,
      )}
    >
      {children}
      <ArrowLeft size={16} className="transition group-hover:-translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

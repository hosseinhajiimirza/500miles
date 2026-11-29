import Link from "next/link";
import { cn } from "@/lib/format";

export function Logo({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "grid h-10 w-10 place-items-center rounded-xl border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]",
          inverted ? "bg-white/10 backdrop-blur-xl" : "bg-forest",
        )}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true" className="h-7 w-7">
          <path
            d="M7 27C11 21 9 17 14 13C19 9 18 5 24 4"
            fill="none"
            stroke="#f7f2e7"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M7 27C11 21 9 17 14 13C19 9 18 5 24 4"
            fill="none"
            stroke="#e8b76a"
            strokeWidth="1"
            strokeDasharray="1.5 2.5"
            strokeLinecap="round"
          />
          <circle cx="24" cy="4" r="2.2" fill="#e08861" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.15rem] font-extrabold tracking-tight text-ink">
          ۵۰۰ مایل
        </span>
        <span
          dir="ltr"
          style={{ fontFeatureSettings: "normal" }}
          className="mt-1 block text-right text-[0.6rem] font-medium tracking-[0.18em] text-ink/55"
        >
          500 MILES
        </span>
      </span>
    </span>
  );
}

export function LogoLink({ inverted = false }: { inverted?: boolean }) {
  return (
    <Link href="/" className="inline-flex">
      <Logo inverted={inverted} />
    </Link>
  );
}

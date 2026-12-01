import Link from "next/link";
import { ArrowLeft, Clock, MapPin } from "lucide-react";
import { destinations } from "@/content/destinations";
import { Scene } from "./scene";
import { faNum, formatDuration, monthName } from "@/lib/format";

export function DestinationRail() {
  return (
    <aside className="glass relative overflow-hidden rounded-[1.9rem] p-3 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.9)]">
      <div className="flex items-center justify-between gap-2 px-2 pb-2.5 pt-1">
        <div>
          <p className="text-[0.62rem] font-medium text-ink/45">
            پیشنهاد تحریریه
          </p>
          <h2 className="font-display text-[0.92rem] font-bold text-ink">
            مقصدهای این آخر هفته
          </h2>
        </div>
        <span className="chip !px-2.5 !py-1 !text-[0.62rem]">
          {faNum(destinations.length)} مقصد
        </span>
      </div>

      <div className="glass-scroll mask-fade-y max-h-[21rem] space-y-1.5 overflow-y-auto py-2 pl-1 lg:max-h-[25rem]">
        {destinations.map((destination) => (
          <Link
            key={destination.slug}
            href={`/destinations/${destination.slug}`}
            className="group flex items-center gap-3 rounded-2xl border border-transparent p-2 transition hover:border-white/12 hover:bg-white/[0.055]"
          >
            <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-xl border border-white/10">
              <Scene variant={destination.scene} decorative />
              <div className="absolute inset-0 bg-gradient-to-t from-night/40 to-transparent" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <p className="font-display text-[0.88rem] font-bold text-ink">
                  {destination.name}
                </p>
                <span className="truncate text-[0.58rem] text-ink/40">
                  {destination.kicker}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.62rem] text-ink/55">
                <span className="flex items-center gap-1">
                  <MapPin size={10} aria-hidden="true" />
                  {faNum(destination.drive.km)} کیلومتر
                </span>
                <span className="flex items-center gap-1">
                  <Clock size={10} aria-hidden="true" />
                  {formatDuration(destination.drive.minutes)}
                </span>
              </div>
              <p className="mt-0.5 text-[0.6rem] text-moss">
                بهترین ماه: {destination.bestMonths.slice(0, 3).map(monthName).join("، ")}
              </p>
            </div>

            <ArrowLeft
              size={15}
              className="shrink-0 text-ink/25 transition group-hover:-translate-x-0.5 group-hover:text-saffron"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/10 px-2 pt-2.5">
        <p className="text-[0.58rem] text-ink/35">داخل کادر اسکرول کن</p>
        <Link
          href="/destinations"
          className="inline-flex items-center gap-1 text-[0.65rem] font-semibold text-ink/70 transition hover:text-ink"
        >
          همهٔ مقصدها
          <ArrowLeft size={12} aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}

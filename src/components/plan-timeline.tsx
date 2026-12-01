import {
  BedDouble,
  Car,
  Coffee,
  Flag,
  Footprints,
  Info,
  MapPin,
  MapPinned,
  UtensilsCrossed,
} from "lucide-react";
import type { Plan, PlanItem } from "@/lib/planner";
import { cn, faNum, formatClock, formatDuration } from "@/lib/format";

const iconFor: Record<PlanItem["kind"], React.ElementType> = {
  depart: Flag,
  drive: Car,
  stop: Coffee,
  arrive: MapPinned,
  meal: UtensilsCrossed,
  checkin: BedDouble,
  poi: MapPin,
  rest: Footprints,
  note: Info,
};

const toneFor: Record<PlanItem["kind"], string> = {
  depart: "bg-clay/20 text-clay-ink border border-clay/30",
  drive: "bg-water/15 text-water border border-water/25",
  stop: "bg-saffron/20 text-saffron border border-saffron/30",
  arrive: "bg-clay/20 text-clay-ink border border-clay/30",
  meal: "bg-moss/15 text-moss border border-moss/25",
  checkin: "bg-mint/15 text-mint border border-mint/25",
  poi: "bg-white/10 text-mint border border-white/15",
  rest: "bg-white/5 text-ink/70 border border-white/10",
  note: "bg-white/[0.04] text-ink/55 border border-white/10",
};

function Item({ item }: { item: PlanItem }) {
  const Icon = iconFor[item.kind];
  const isDrive = item.kind === "drive";
  return (
    <li className="relative flex gap-3.5 pb-6 last:pb-0">
      <div className="flex w-14 shrink-0 flex-col items-center pt-0.5 sm:w-16">
        <span className="num text-[0.68rem] font-bold text-ink/65">
          {formatClock(item.time)}
        </span>
        {item.endTime !== undefined && (
          <span className="num text-[0.55rem] leading-4 text-ink/45">
            تا {formatClock(item.endTime)}
          </span>
        )}
        <span
          className={cn(
            "mt-1.5 grid h-9 w-9 place-items-center rounded-full shadow-sm",
            toneFor[item.kind],
          )}
        >
          <Icon size={16} aria-hidden="true" />
        </span>
        <span className="mt-2 w-px flex-1 bg-white/10" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 pt-0.5">
        <p
          className={cn(
            "text-[0.9rem] font-semibold text-ink",
            isDrive && "font-display text-[0.98rem] text-mint",
          )}
        >
          {item.title}
        </p>
        {item.meta && (
          <p className="mt-1 text-[0.72rem] leading-6 text-clay-ink">{item.meta}</p>
        )}
        {item.detail && (
          <p className="mt-1 text-[0.78rem] leading-7 text-ink/55">{item.detail}</p>
        )}
      </div>
    </li>
  );
}

export function PlanTimeline({ plan }: { plan: Plan }) {
  return (
    <div className="space-y-6">
      {plan.planDays.map((day) => {
        const driveMin = day.items
          .filter((i) => i.kind === "drive")
          .reduce((sum, item) => sum + ((item.endTime ?? 0) - item.time), 0);
        return (
        <section key={day.index} className="card overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-5 py-4">
            <div>
              <p className="eyebrow text-[0.7rem]">{day.label}</p>
              <h2 className="mt-1 font-display text-lg font-extrabold text-ink">
                {day.title}
              </h2>
            </div>
            <span className="num text-[0.68rem] text-ink/75">
              {faNum(day.items.filter((i) => i.kind === "poi").length)} دیدنی ·{" "}
              {driveMin > 0 ? `${formatDuration(driveMin)} رانندگی` : "بدون رانندگی"}
            </span>
          </header>
          <ol className="px-5 py-5">
            {day.items.map((item, index) => (
              <Item key={`${item.title}-${index}`} item={item} />
            ))}
          </ol>
        </section>
        );
      })}
    </div>
  );
}

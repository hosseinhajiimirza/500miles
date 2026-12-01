import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  Clock,
  Info,
  MapPin,
  Route as RouteIcon,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { z } from "zod";
import { getDestination } from "@/content/destinations";
import type { BudgetTier, Party, RouteSlug } from "@/content/types";
import { PARTIES, TIERS } from "@/lib/budget";
import {
  currentJalaliMonth,
  faNum,
  formatDuration,
  formatToman,
  monthName,
} from "@/lib/format";
import { buildPlan } from "@/lib/planner";
import { PlannerForm } from "@/components/planner-form";
import { site } from "@/content/site";
import { PlanTimeline } from "@/components/plan-timeline";
import { PlanActions } from "@/components/plan-actions";
import { SectionHeading } from "@/components/ui";

const fallbackMetadata: Metadata = {
  title: "برنامه‌ساز سفر",
  description:
    "برنامهٔ سفر آخر هفته‌ات را بساز: مقصد، تعداد روز و بودجه را انتخاب کن و مسیر، توقف‌ها، غذا و هزینه را ساعت‌به‌ساعت ببین.",
  alternates: { canonical: "/plan" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const querySchema = z.object({
  to: z.string().min(1),
  days: z.coerce.number().int().min(2).max(4).catch(3),
  month: z.coerce.number().int().min(1).max(12).catch(2),
  tier: z.enum(["economy", "mid", "comfort"]).catch("mid"),
  party: z.enum(["family", "couple", "friends"]).catch("family"),
  route: z.enum(["azadrah", "chalus", "haraz"]).optional(),
});

function asString(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseQuery(sp: Record<string, string | string[] | undefined>) {
  const parsed = querySchema.safeParse({
    to: asString(sp.to),
    days: asString(sp.days),
    month: asString(sp.month),
    tier: asString(sp.tier),
    party: asString(sp.party),
    route: asString(sp.route),
  });
  return parsed.success ? parsed.data : null;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<Metadata> {
  const q = parseQuery(await searchParams);
  const destination = q ? getDestination(q.to) : undefined;
  if (!q || !destination) return fallbackMetadata;
  return {
    title: `برنامهٔ ${faNum(q.days)} روزهٔ ${destination.name}`,
    description: `برنامهٔ ساعت‌به‌ساعت ${faNum(q.days)} روز در ${destination.name} برای ${monthName(q.month)}: مسیر، توقف‌ها، غذا و برآورد هزینه.`,
    alternates: { canonical: "/plan" },
  };
}

export default async function PlanPage({ searchParams }: { searchParams: SearchParams }) {
  const month = currentJalaliMonth();
  const q = parseQuery(await searchParams);
  const destination = q ? getDestination(q.to) : undefined;

  if (!q || !destination) {
    return <PlanLanding month={month} />;
  }

  const plan = buildPlan({
    destination: q.to,
    days: q.days,
    month: q.month,
    tier: q.tier,
    party: q.party,
    route: q.route,
  });

  const d = plan.destination;
  const route = plan.route;
  const tierLabel = TIERS[q.tier].label;
  const partyLabel = PARTIES[q.party].label;

  return (
    <>
      <section className="wrap pt-8">
        <nav aria-label="مسیر صفحه" className="mb-4 flex items-center gap-2 text-[0.72rem] text-ink/75">
          <Link href="/" className="hover:text-ink">خانه</Link>
          <span aria-hidden="true">/</span>
          <Link href="/plan" className="hover:text-ink">برنامه‌ساز</Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink/75">{d.name}</span>
        </nav>

        <div className="max-w-3xl">
          <p className="eyebrow">
            {monthName(q.month)} · {faNum(q.days)} روز · {tierLabel}
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-mint text-glow sm:text-4xl">
            {faNum(q.days)} روز در {d.name}
          </h1>
          <p className="mt-3 max-w-xl text-[0.88rem] leading-8 text-ink/75">
            برنامهٔ پیشنهادی برای {partyLabel} با خودروی شخصی از تهران. زمان‌ها
            تقریبی‌اند و برای {monthName(q.month)} تنظیم شده‌اند.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { icon: RouteIcon, label: route.name },
              { icon: MapPin, label: `${faNum(plan.roundTripKm)} کیلومتر رفت و برگشت` },
              { icon: Clock, label: `${formatDuration(plan.driveMinutes)} هر طرف` },
              { icon: Users, label: partyLabel },
              { icon: CalendarDays, label: monthName(q.month) },
            ].map((chip) => (
              <span key={chip.label} className="chip">
                <chip.icon size={12} aria-hidden="true" />
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <PlanActions />
          <div className="flex items-center gap-4 rounded-2xl border border-line bg-white/5 px-4 py-2.5">
            <div>
              <p className="text-[0.62rem] text-ink/75">برآورد هزینهٔ کل</p>
              <p className="num font-display text-base font-extrabold text-mint">
                {formatToman(plan.budget.total)}
              </p>
            </div>
            <div className="border-r border-line pr-4">
              <p className="text-[0.62rem] text-ink/75">
                هر نفر · {faNum(plan.budget.travelers)} نفر
              </p>
              <p className="num text-[0.78rem] font-bold text-ink/75">
                {formatToman(plan.budget.perPerson)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {plan.warnings.length > 0 && (
        <section className="wrap mt-8">
          <div className="space-y-2">
            {plan.warnings.map((warning) => (
              <div
                key={warning}
                className="flex items-start gap-2.5 rounded-2xl border border-clay/30 bg-clay/10 px-4 py-3 text-[0.78rem] leading-7 text-clay-ink"
              >
                <AlertTriangle size={15} className="mt-1.5 shrink-0" aria-hidden="true" />
                {warning}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="wrap mt-8">
        <div className="grid gap-6 lg:grid-cols-[1.55fr_0.85fr] lg:items-start">
          <PlanTimeline plan={plan} />

          <aside className="space-y-4 lg:sticky lg:top-24">
            <div className="card p-5">
              <h2 className="font-display text-sm font-bold text-mint">خلاصهٔ سفر</h2>
              <dl className="mt-3 space-y-2.5 text-[0.75rem]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink/75">مسیر</dt>
                  <dd className="font-medium text-ink/75">{route.name}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink/75">فاصله</dt>
                  <dd className="num font-medium text-ink/75">{faNum(plan.roundTripKm)} کیلومتر</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink/75">رانندگی هر طرف</dt>
                  <dd className="num font-medium text-ink/75">{formatDuration(plan.driveMinutes)}</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink/75">توقف‌ها</dt>
                  <dd className="num font-medium text-ink/75">{faNum(plan.selectedPois.length)} دیدنی</dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink/75">بهترین ماه‌ها</dt>
                  <dd className="text-left font-medium text-ink/75">
                    {d.bestMonths.map(monthName).join("، ")}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 rounded-xl bg-white/[0.05] p-3 text-[0.7rem] leading-6 text-ink/75">
                {route.notes[0]}
              </div>
            </div>

            <div className="card p-5">
              <div className="flex items-center gap-2">
                <Wallet size={15} className="text-moss" aria-hidden="true" />
                <h2 className="font-display text-sm font-bold text-mint">هزینه‌ها</h2>
              </div>
              <ul className="mt-3 space-y-2 text-[0.74rem]">
                {[
                  { label: "اقامت", value: plan.budget.lodging },
                  { label: "غذا", value: plan.budget.food },
                  { label: "سوخت و مسیر", value: plan.budget.transport },
                  { label: "بلیط‌ها", value: plan.budget.activities },
                  { label: "جانبی", value: plan.budget.misc },
                ].map((row) => (
                  <li key={row.label} className="flex items-center justify-between gap-2">
                    <span className="text-ink/75">{row.label}</span>
                    <span className="num text-ink/75">{formatToman(row.value, false)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[0.78rem] font-bold">
                <span className="text-mint">جمع</span>
                <span className="num text-mint">{formatToman(plan.budget.total)}</span>
              </div>
              <p className="mt-2 text-[0.62rem] leading-5 text-ink/75">
                {faNum(plan.budget.nights)} شب · {faNum(plan.budget.rooms)} اتاق ·{" "}
                تخمینی با قیمت‌های {site.updatedAt}
              </p>
              <Link href="/budget" className="mt-3 inline-flex items-center gap-1 text-[0.7rem] font-semibold text-clay-ink">
                تغییر سطح هزینه
                <ChevronLeft size={13} aria-hidden="true" />
              </Link>
            </div>

            <div className="card p-5">
              <h2 className="font-display text-sm font-bold text-mint">چی ببریم</h2>
              <ul className="mt-3 space-y-2">
                {plan.packing.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[0.72rem] leading-6 text-ink/75">
                    <Check size={13} className="mt-1.5 shrink-0 text-moss" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-dashed border-line-strong p-4 text-[0.68rem] leading-6 text-ink/75">
              <Info size={13} className="mb-1 text-moss" aria-hidden="true" />
              زمان‌ها و قیمت‌ها تخمینی‌اند. قبل از حرکت وضعیت جاده و ساعت بازدید
              را چک کنید. این برنامه جای تجربهٔ محلی را نمی‌گیرد.
            </div>
          </aside>
        </div>
      </section>

      <section className="wrap mt-12 scroll-mt-24" id="edit">
        <details className="group card overflow-hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4">
            <span className="flex items-center gap-2 font-display text-sm font-bold text-mint">
              <Sparkles size={15} aria-hidden="true" />
              تغییر مقصد، روز یا بودجه
            </span>
            <ChevronLeft
              size={16}
              className="text-ink/75 transition group-open:-rotate-90"
              aria-hidden="true"
            />
          </summary>
          <div className="border-t border-line bg-white/[0.03] p-4 sm:p-5">
            <PlannerForm
              defaultDestination={d.slug}
              defaultDays={q.days}
              defaultTier={q.tier as BudgetTier}
              defaultParty={q.party as Party}
              defaultRoute={(q.route as RouteSlug | undefined) ?? "auto"}
              month={q.month}
              compact
            />
          </div>
        </details>
      </section>

      <section className="wrap mt-14">
        <SectionHeading
          eyebrow="ادامه"
          title="مقصدهای نزدیک و راهنمای کامل"
          href={`/destinations/${d.slug}`}
          linkLabel={`راهنمای ${d.name}`}
        />
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {d.nearby
            .map((slug) => getDestination(slug))
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
            .map((near) => (
              <Link
                key={near.slug}
                href={`/plan?to=${near.slug}&days=${q.days}&month=${q.month}&tier=${q.tier}&party=${q.party}`}
                className="card flex items-center justify-between gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
              >
                <div>
                  <p className="font-display text-[0.85rem] font-bold text-mint">{near.name}</p>
                  <p className="mt-1 text-[0.65rem] text-ink/75 num">
                    {faNum(near.drive.km)} کیلومتر · {formatDuration(near.drive.minutes)}
                  </p>
                </div>
                <ArrowLeft size={15} className="text-clay" aria-hidden="true" />
              </Link>
            ))}
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "TouristTrip",
            name: `برنامهٔ ${q.days} روزهٔ ${d.name}`,
            description: `برنامه سفر ${q.days} روزه از تهران به ${d.name}`,
            touristType: partyLabel,
            itinerary: plan.planDays.map((day) => ({
              "@type": "TouristAttraction",
              name: day.title,
              description: day.summary,
            })),
          }).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}

function PlanLanding({ month }: { month: number }) {
  return (
    <>
      <section className="wrap pt-12">
        <div className="mx-auto max-w-3xl text-center">
          <p className="eyebrow justify-center">برنامه‌ساز ۵۰۰ مایل</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-mint text-glow sm:text-4xl">
            آخر هفته‌ات را از اینجا بساز
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[0.9rem] leading-9 text-ink/75">
            مقصد، تعداد روز، بودجه و همراهان را انتخاب کن. مسیر، توقف‌های بین راه،
            دیدنی‌ها، غذا و هزینه را ساعت‌به‌ساعت تحویل می‌گیری.
          </p>
        </div>
        <div className="mx-auto mt-8 max-w-4xl">
          <PlannerForm month={month} />
        </div>
      </section>

      <section className="wrap mt-16">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: RouteIcon,
              title: "۱. مسیر را می‌چینیم",
              text: "بین آزادراه، چالوس و هراز بر اساس ماه و زمان سفر انتخاب می‌کنیم و توقف بین راه می‌گذاریم.",
            },
            {
              icon: MapPin,
              title: "۲. دیدنی‌ها را انتخاب می‌کنیم",
              text: "بر اساس اولویت تحریریه، زمان بازدید و مناسب‌بودن برای خانواده؛ نه فهرست همه‌چیز.",
            },
            {
              icon: Wallet,
              title: "۳. هزینه را حساب می‌کنیم",
              text: "اقامت، غذا، سوخت، بلیط و هزینهٔ جانبی — جدا و شفاف، با امکان تغییر سطح سفر.",
            },
          ].map((step) => (
            <div key={step.title} className="card p-5">
              <step.icon size={18} className="text-moss" aria-hidden="true" />
              <h2 className="mt-3 font-display text-sm font-bold text-mint">{step.title}</h2>
              <p className="mt-1.5 text-[0.75rem] leading-7 text-ink/75">{step.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
          <p className="font-display text-sm font-bold text-mint">یک برنامهٔ آماده امتحان کن</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: "۳ روزه، رشت، خانواده", href: "/plan?to=rasht&days=3&month=2&tier=mid&party=family" },
              { label: "۲ روزه، لاهیجان، زوج", href: "/plan?to=lahijan&days=2&month=2&tier=economy&party=couple" },
              { label: "۳ روزه، ماسوله، دوستان", href: "/plan?to=masuleh&days=3&month=7&tier=mid&party=friends" },
              { label: "۳ روزه، انزلی، خانواده", href: "/plan?to=bandar-anzali&days=3&month=6&tier=mid&party=family" },
            ].map((item) => (
              <Link key={item.href} href={item.href} className="chip hover:border-moss hover:text-mint">
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

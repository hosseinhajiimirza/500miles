import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Car,
  Check,
  Clock,
  Info,
  MapPin,
  Sparkles,
  Ticket,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import { destinations, getDestination } from "@/content/destinations";
import type { PoiKind } from "@/content/types";
import { Scene } from "@/components/scene";
import { MonthChart } from "@/components/month-chart";
import { PlannerForm } from "@/components/planner-form";
import { SectionHeading } from "@/components/ui";
import { TIERS } from "@/lib/budget";
import {
  currentJalaliMonth,
  faNum,
  formatDuration,
  formatToman,
  monthName,
} from "@/lib/format";

export function generateStaticParams() {
  return destinations.map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const d = getDestination(slug);
  if (!d) return { title: "مقصد پیدا نشد" };
  return {
    title: `سفر به ${d.name}`,
    description: `${d.tagline} — راهنمای کامل ${d.name}: دیدنی‌ها، غذا، بهترین زمان سفر و برآورد هزینه برای سفر آخر هفته از تهران.`,
    alternates: { canonical: `/destinations/${d.slug}` },
  };
}

const kindLabel: Record<PoiKind, string> = {
  nature: "طبیعت",
  historic: "تاریخی",
  culture: "فرهنگی",
  food: "خوراک",
  beach: "ساحلی",
  family: "خانوادگی",
  adventure: "ماجراجویی",
};

const kindTone: Record<PoiKind, string> = {
  nature: "bg-moss/10 text-mint",
  historic: "bg-saffron/20 text-clay-ink",
  culture: "bg-water/10 text-water",
  food: "bg-clay/10 text-clay-ink",
  beach: "bg-water/15 text-water",
  family: "bg-saffron/25 text-clay-ink",
  adventure: "bg-clay/15 text-clay-ink",
};

export default async function DestinationPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const d = getDestination(slug);
  if (!d) notFound();

  const month = currentJalaliMonth();
  const daily = (() => {
    const nightly = (TIERS.mid.lodging * d.priceIndex) / 2;
    const food = TIERS.mid.food * d.priceIndex;
    return Math.round((nightly + food) / 10_000) * 10_000;
  })();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "TouristDestination",
    name: d.name,
    description: d.tagline,
    url: `/destinations/${d.slug}`,
    geo: {
      "@type": "GeoCoordinates",
      latitude: d.coords.lat,
      longitude: d.coords.lng,
    },
    address: {
      "@type": "PostalAddress",
      addressRegion: d.province,
      addressCountry: "IR",
    },
    includesAttraction: d.pois.map((p) => ({
      "@type": "TouristAttraction",
      name: p.name,
      description: p.summary,
    })),
  };

  return (
    <>
      <section className="wrap pt-6">
        <nav aria-label="مسیر صفحه" className="mb-4 flex items-center gap-2 text-[0.72rem] text-ink/75">
          <Link href="/" className="hover:text-ink">
            خانه
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/destinations" className="hover:text-ink">
            مقصدها
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink/75">{d.name}</span>
        </nav>

        <div className="relative h-[340px] overflow-hidden rounded-[2rem] border border-line sm:h-[420px]">
          <Scene variant={d.scene} />
          <div className="absolute inset-0 bg-gradient-to-t from-forest/85 via-forest/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10">
            <p className="text-[0.72rem] font-medium text-saffron">{d.kicker} · {d.province}</p>
            <h1 className="mt-1 font-display text-4xl font-extrabold text-paper text-glow sm:text-5xl">
              {d.name}
            </h1>
            <p className="mt-3 max-w-xl text-[0.9rem] leading-8 text-paper/80">
              {d.tagline}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {d.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[0.65rem] text-ink/85 backdrop-blur-xl"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="wrap -mt-6 relative z-10">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              icon: MapPin,
              label: "فاصله از تهران",
              value: `${faNum(d.drive.km)} کیلومتر`,
            },
            {
              icon: Car,
              label: "زمان رانندگی",
              value: formatDuration(d.drive.minutes),
            },
            {
              icon: CalendarDays,
              label: "بهترین ماه‌ها",
              value: d.bestMonths.slice(0, 3).map(monthName).join("، "),
            },
            {
              icon: Wallet,
              label: "از، هر نفر در روز",
              value: formatToman(daily),
            },
          ].map((stat) => (
            <div key={stat.label} className="glass-strong rounded-2xl p-4">
              <stat.icon size={16} className="text-moss" aria-hidden="true" />
              <p className="mt-2 text-[0.65rem] text-ink/75">{stat.label}</p>
              <p className="mt-0.5 text-[0.8rem] font-bold text-mint num">{stat.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap mt-14">
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          <div className="prose-fa max-w-2xl">
            <p className="eyebrow">چرا {d.name}؟</p>
            {d.intro.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-[0.92rem] leading-9 text-ink/75">
                {paragraph}
              </p>
            ))}
          </div>

          <aside className="card h-fit p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/10 text-mint">
                <Sparkles size={15} aria-hidden="true" />
              </span>
              <h2 className="font-display text-sm font-bold text-mint">در یک نگاه</h2>
            </div>
            <dl className="mt-4 space-y-3 text-[0.78rem]">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/75">بهترین ماه</dt>
                <dd className="text-left font-medium text-ink/75">
                  {d.bestMonths.map(monthName).join("، ")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/75">مناسب خانواده</dt>
                <dd className="text-left font-medium text-ink/75">
                  {faNum(d.pois.filter((p) => p.familyFriendly).length)} از{" "}
                  {faNum(d.pois.length)} دیدنی
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/75">بیشترین زمان بازدید</dt>
                <dd className="text-left font-medium text-ink/75">
                  {formatDuration(Math.max(...d.pois.map((p) => p.durationMin)))}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/75">سطح هزینه</dt>
                <dd className="text-left font-medium text-ink/75">
                  {d.priceIndex >= 1.1 ? "بالاتر از میانگین" : "میانگین گیلان"}
                </dd>
              </div>
            </dl>
            <div className="mt-5 rounded-xl bg-white/[0.06] p-3 text-[0.7rem] leading-6 text-ink/75">
              {d.reason}
            </div>
            <Link href="#planner" className="btn-primary mt-4 w-full !py-2.5 text-[0.78rem]">
              برنامهٔ سفر بساز
              <ArrowLeft size={15} aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>

      <section className="wrap mt-16">
        <SectionHeading
          eyebrow="دیدنی‌ها"
          title={`در ${d.name} چه ببینیم`}
          description="فقط جاهایی که ارزش وقت و هزینه دارند. برای هر دیدنی، مدت بازدید و ورودی تقریبی آمده است."
        />
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {[...d.pois]
            .sort((a, b) => a.priority - b.priority)
            .map((p) => (
              <article key={p.id} className="card flex flex-col p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[0.65rem] font-semibold ${kindTone[p.kind]}`}>
                    {kindLabel[p.kind]}
                  </span>
                  {p.highlight && (
                    <span className="text-[0.62rem] font-medium text-clay-ink">
                      ✦ انتخاب تحریریه
                    </span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-lg font-bold text-mint">{p.name}</h3>
                <p className="mt-1 text-[0.78rem] text-clay-ink">{p.summary}</p>
                <p className="mt-2 text-[0.8rem] leading-7 text-ink/75">{p.body}</p>
                <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/70 pt-3 text-[0.7rem] text-ink/75">
                  <div className="flex items-center gap-1">
                    <Clock size={13} aria-hidden="true" />
                    {formatDuration(p.durationMin)}
                  </div>
                  <div className="flex items-center gap-1">
                    <Ticket size={13} aria-hidden="true" />
                    {p.feeToman === 0 ? "ورودی رایگان" : formatToman(p.feeToman)}
                  </div>
                  <div className="flex items-center gap-1">
                    <Users size={13} aria-hidden="true" />
                    {p.familyFriendly ? "مناسب خانواده" : "سخت برای کودک"}
                  </div>
                  {p.indoor && (
                    <span className="rounded-full bg-white/5 px-2 py-0.5 text-[0.62rem]">
                      سرپوشیده
                    </span>
                  )}
                </div>
              </article>
            ))}
        </div>
      </section>

      <section className="wrap mt-16">
        <div className="grid gap-8 lg:grid-cols-[1fr_1fr]">
          <div>
            <SectionHeading
              eyebrow="کجا بخوریم"
              title="غذای محلی، بدون گشتن"
              description="به‌جای فهرست بلند رستوران، گفته‌ایم چه غذایی را کجا بخورید و چقدر هزینه دارد."
            />
            <ul className="mt-6 divide-y divide-line/70">
              {d.food.map((food) => (
                <li key={food.dish} className="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-[0.9rem] font-bold text-mint">{food.dish}</p>
                      <span className="rounded-full bg-white/5 px-2 py-0.5 text-[0.6rem] text-ink/75">
                        {food.priceBand}
                      </span>
                      {food.familyFriendly && (
                        <span className="text-[0.6rem] text-moss">خانوادگی</span>
                      )}
                    </div>
                    <p className="mt-1 text-[0.72rem] text-ink/75">{food.where}</p>
                    <p className="mt-1 text-[0.75rem] leading-6 text-ink/75">{food.note}</p>
                  </div>
                  <UtensilsCrossed size={16} className="hidden shrink-0 text-moss/50 sm:block" aria-hidden="true" />
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-1.5 text-[0.65rem] leading-5 text-ink/75">
              <Info size={12} className="mt-1 shrink-0" aria-hidden="true" />
              نام و ساعت رستوران‌ها در نسخهٔ بعدی با دادهٔ میدانی تکمیل می‌شود. فعلاً
              محدوده و نوع غذا راهنمای اصلی است.
            </p>
          </div>

          <div className="min-w-0 space-y-6">
            <MonthChart months={d.months} destinationName={d.name} />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="card p-5">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-mint">
                  <Users size={15} aria-hidden="true" /> با خانواده
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {d.familyNotes.map((note) => (
                    <li key={note} className="flex gap-2 text-[0.74rem] leading-6 text-ink/75">
                      <Check size={13} className="mt-1.5 shrink-0 text-moss" aria-hidden="true" />
                      {note}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="card p-5">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-mint">
                  <Info size={15} aria-hidden="true" /> نکته‌های سفر
                </h3>
                <ul className="mt-3 space-y-3">
                  {d.tips.map((tip) => (
                    <li key={tip.title}>
                      <p className="text-[0.74rem] font-semibold text-ink/75">{tip.title}</p>
                      <p className="mt-0.5 text-[0.7rem] leading-6 text-ink/75">{tip.body}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap mt-16 scroll-mt-24" id="planner">
        <div className="glass-strong grid items-start gap-6 rounded-[2rem] p-5 sm:p-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <p className="eyebrow">برنامهٔ آماده</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-mint sm:text-3xl">
              {d.name} را ساعت‌به‌ساعت بچین
            </h2>
            <p className="mt-3 max-w-md text-[0.85rem] leading-8 text-ink/75">
              مسیر، توقف بین راه، دیدنی‌ها و غذا را با توجه به تعداد روز و بودجه‌ات
              می‌چینیم. زمان‌ها واقع‌بینانه‌اند و می‌توانی بعداً تغییرشان بدهی.
            </p>
            <ul className="mt-4 space-y-2 text-[0.75rem] text-ink/75">
              <li>• مناسب سفر ۲ تا ۴ روزه</li>
              <li>• با برآورد هزینهٔ جداگانه برای اقامت، غذا و بلیط</li>
              <li>• قابل چاپ یا اشتراک‌گذاری با همسفران</li>
            </ul>
          </div>
          <PlannerForm defaultDestination={d.slug} month={month} compact />
        </div>
      </section>

      <section className="wrap mt-16">
        <SectionHeading eyebrow="ادامهٔ مسیر" title="مقصدهای نزدیک" href="/destinations" />
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {d.nearby
            .map((slug) => getDestination(slug))
            .filter((x): x is NonNullable<typeof x> => Boolean(x))
            .map((near) => (
              <Link
                key={near.slug}
                href={`/destinations/${near.slug}`}
                className="group card flex items-center gap-4 overflow-hidden p-3 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
              >
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl">
                  <Scene variant={near.scene} decorative />
                </div>
                <div>
                  <p className="font-display text-sm font-bold text-mint">{near.name}</p>
                  <p className="mt-1 text-[0.68rem] text-ink/75">
                    {faNum(near.drive.km)} کیلومتر · {formatDuration(near.drive.minutes)}
                  </p>
                  <p className="mt-1 text-[0.68rem] text-clay-ink">دیدن راهنما ←</p>
                </div>
              </Link>
            ))}
        </div>
      </section>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Car,
  Compass,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { destinations } from "@/content/destinations";
import { foodHighlights, method, site } from "@/content/site";
import { PlannerForm } from "@/components/planner-form";
import { Scene } from "@/components/scene";
import { DestinationGrid } from "@/components/destination-grid";
import { MonthChart } from "@/components/month-chart";
import { RouteMap } from "@/components/route-map";
import { SectionHeading } from "@/components/ui";
import { AskBar } from "@/components/ask-bar";
import { DestinationRail } from "@/components/destination-rail";
import { currentJalaliMonth, faNum, formatDuration } from "@/lib/format";

export const metadata: Metadata = {
  title: "برنامهٔ سفر آخر هفته از تهران به گیلان",
  description:
    "مسیر، توقف‌ها، دیدنی‌ها، غذا و برآورد هزینهٔ سفر آخر هفته از تهران به گیلان. برنامهٔ ساعت‌به‌ساعت برای رشت، لاهیجان، انزلی، ماسوله، قلعه رودخان و آستارا.",
  alternates: { canonical: "/" },
};

const readyPlans = [
  {
    title: "آخر هفتهٔ خانوادگی در رشت",
    desc: "بازار، موزهٔ روستایی و یک روز کامل کنار دریا",
    href: "/plan?to=rasht&days=3&month=2&tier=mid&party=family",
    scene: "rasht" as const,
    meta: "۳ روز · خانواده · متوسط",
  },
  {
    title: "لاهیجان در دو روز",
    desc: "تله‌کابین، مزارع چای و صبحانهٔ محلی",
    href: "/plan?to=lahijan&days=2&month=2&tier=economy&party=couple",
    scene: "lahijan" as const,
    meta: "۲ روز · زوج · اقتصادی",
  },
  {
    title: "ماسوله و قلعهٔ رودخان",
    desc: "معماری پلکانی، جنگل و پیاده‌روی",
    href: "/plan?to=masuleh&days=3&month=7&tier=mid&party=friends",
    scene: "masuleh" as const,
    meta: "۳ روز · دوستان · متوسط",
  },
];

export default function HomePage() {
  const month = currentJalaliMonth();
  const featured = destinations[0]!;

  return (
    <>
      {/* Hero */}
      <section className="relative pb-14 pt-3 sm:pt-6">
        <div className="wrap">
          <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_0.92fr]">
            <div className="fade-up">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-[0.68rem] text-mint backdrop-blur-xl">
                <Sparkles size={13} className="text-saffron" aria-hidden="true" />
                تجربهٔ سینمایی سفر · گیلان
              </span>

              <h1 className="mt-5 text-balance font-display text-[2.6rem] font-extrabold leading-[1.2] text-ink text-glow sm:text-[3.4rem] lg:text-[3.7rem]">
                گیلان، برای آخر هفته ساخته شده.
              </h1>

              <p className="mt-5 max-w-xl text-[0.98rem] leading-9 text-ink/70">
                از تهران تا گیلان: بهترین مسیر، توقف‌های ارزشمند، غذا و هزینه‌ای
                که واقعاً در می‌آید — همه در یک برنامهٔ آماده و قابل تغییر.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link href="#planner" className="glass-cta">
                  برنامهٔ سفرت را بساز
                  <ArrowLeft size={17} aria-hidden="true" />
                </Link>
                <Link href="/destinations" className="btn-ghost">
                  <Compass size={16} aria-hidden="true" />
                  کاوش مقصدها
                </Link>
              </div>

              <div className="mt-7 max-w-xl">
                <AskBar />
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.7rem] text-ink/55">
                <span className="flex items-center gap-1.5">
                  <Car size={13} aria-hidden="true" />
                  {faNum(330)} کیلومتر تا رشت
                </span>
                <span className="flex items-center gap-1.5">
                  <CalendarDays size={13} aria-hidden="true" />
                  بهترین ماه: اردیبهشت
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={13} aria-hidden="true" />
                  {faNum(destinations.length)} مقصد بررسی‌شده
                </span>
              </div>
            </div>

            <div className="fade-in">
              <DestinationRail />
            </div>
          </div>

        </div>
      </section>

      {/* Planner */}
      <section id="planner" className="wrap mt-14 scroll-mt-28 sm:mt-16">
        <div className="mx-auto max-w-4xl">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="eyebrow">بدون ثبت‌نام</p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-ink">
                برنامهٔ سفرت را بساز
              </h2>
            </div>
            <span className="chip hidden sm:inline-flex">۲ تا ۴ روز</span>
          </div>
          <PlannerForm month={month} />
        </div>
      </section>

      {/* Destinations */}
      <section className="wrap mt-20 sm:mt-24" id="destinations">
        <SectionHeading
          eyebrow="کجا برویم"
          title="شش مقصد، انتخاب‌شده نه انبوه"
          description="هر مقصد را با دیدنی‌های واقعی، غذای محلی، بهترین ماه و برآورد هزینه آماده کرده‌ایم. یکی را انتخاب کن؛ بقیه را ما می‌چینیم."
          href="/destinations"
        />
        <div className="mt-7">
          <DestinationGrid
            items={destinations.map((d) => ({
              slug: d.slug,
              name: d.name,
              kicker: d.kicker,
              tagline: d.tagline,
              reason: d.reason,
              scene: d.scene,
              tags: d.tags,
              drive: d.drive,
              bestMonths: d.bestMonths,
            }))}
          />
        </div>
      </section>

      {/* Ready plans */}
      <section className="wrap mt-20">
        <SectionHeading
          eyebrow="بدون تصمیم‌گیری"
          title="سه برنامهٔ آماده برای شروع"
          description="اگر وقت انتخاب نداری، از این‌ها شروع کن. همه‌چیز قابل تغییر است: روز، بودجه و همراهان."
        />
        <div className="mt-7 grid gap-5 md:grid-cols-3">
          {readyPlans.map((plan) => (
            <Link
              key={plan.href}
              href={plan.href}
              className="group card overflow-hidden transition hover:-translate-y-1 hover:shadow-[var(--shadow-lift)]"
            >
              <div className="relative aspect-[16/7] overflow-hidden">
                <Scene variant={plan.scene} decorative />
                <div className="absolute inset-0 bg-gradient-to-t from-night/50 to-transparent" />
                <span className="absolute right-3 top-3 rounded-full border border-white/20 bg-black/35 px-2.5 py-1 text-[0.62rem] font-semibold text-ink backdrop-blur-xl">
                  {plan.meta}
                </span>
              </div>
              <div className="p-5">
                <h3 className="font-display text-base font-extrabold text-ink">
                  {plan.title}
                </h3>
                <p className="mt-2 text-[0.8rem] leading-7 text-ink/60">
                  {plan.desc}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-[0.75rem] font-semibold text-saffron">
                  دیدن برنامه
                  <ArrowLeft
                    size={15}
                    className="transition group-hover:-translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Best time */}
      <section className="wrap mt-20">
        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <div>
            <SectionHeading
              eyebrow="بهترین زمان"
              title="گیلان یک فصل ندارد؛ دوازده حالت دارد"
              description="اردیبهشت برای چای و شالیزار، مهر برای جنگل و پیاده‌روی، تیر برای ساحل. هر ماه را ببین و بر اساس تحمل باران و شلوغی انتخاب کن."
            />
            <div className="mt-6 space-y-3">
              {[
                { icon: CalendarDays, text: "نوروز و آخر هفته‌ها را جدا حساب کرده‌ایم." },
                { icon: MapPin, text: "بهترین ماه برای هر مقصد متفاوت است." },
                { icon: ShieldCheck, text: "ریسک برف و بسته‌شدن جاده در زمستان هشدار داده می‌شود." },
              ].map((item) => (
                <p key={item.text} className="flex items-center gap-2.5 text-[0.82rem] text-ink/60">
                  <item.icon size={15} className="text-moss" aria-hidden="true" />
                  {item.text}
                </p>
              ))}
            </div>
          </div>
          <MonthChart months={featured.months} destinationName="گیلان" />
        </div>
      </section>

      {/* Routes */}
      <section className="wrap mt-20">
        <SectionHeading
          eyebrow="چطور برویم"
          title="سه راه تا گیلان؛ هرکدام برای یک سفر"
          description="آزادراه برای رسیدن سریع، چالوس برای منظره و هراز برای توقف در مازندران. زمان‌ها را با هم مقایسه کن."
          href="/routes"
        />
        <div className="mt-7 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <RouteMap />
          <div className="space-y-4">
            {[
              {
                title: "آزادراه، انتخاب مطمئن",
                text: "حدود ۴ ساعت تا رشت. برای سفر دو روزه و زمستان بهترین گزینه است.",
                icon: ShieldCheck,
              },
              {
                title: "چالوس، زیبا اما کند",
                text: "حدود ۶.۵ ساعت با توقف. اگر سه روز داری و بهار یا پاییز می‌روی، ارزش دارد.",
                icon: Compass,
              },
              {
                title: "هراز، ترکیب کوه و دریا",
                text: "حدود ۶.۵ ساعت با توقف در آمل و ساحل مازندران.",
                icon: Car,
              },
            ].map((r) => (
              <div key={r.title} className="card flex gap-3 p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-mint">
                  <r.icon size={16} aria-hidden="true" />
                </span>
                <div>
                  <p className="font-display text-[0.88rem] font-bold text-ink">{r.title}</p>
                  <p className="mt-1 text-[0.75rem] leading-6 text-ink/55">{r.text}</p>
                </div>
              </div>
            ))}
            <div className="rounded-2xl border border-dashed border-white/15 p-4 text-[0.72rem] leading-6 text-ink/45">
              زمان‌ها بدون ترافیک و با یک توقف کوتاه محاسبه شده‌اند. جمعه‌ها و
              تعطیلات، ۳۰ تا ۹۰ دقیقه اضافه کنید.
            </div>
          </div>
        </div>
      </section>

      {/* Food */}
      <section className="glass-band mt-20 py-16">
        <div className="wrap">
          <div className="max-w-2xl">
            <p className="eyebrow">سفرهٔ گیلان</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-ink sm:text-3xl">
              غذا، دلیل کافی برای رفتن
            </h2>
            <p className="mt-3 text-sm leading-8 text-ink/60">
              در ۵۰۰ مایل، برای هر مقصد گفته‌ایم چه بخورید، کجا و با چه بودجه‌ای.
              این‌ها شش چیزی است که هیچ سفری به گیلان بدون آن‌ها کامل نیست.
            </p>
          </div>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {foodHighlights.map((food) => (
              <div
                key={food.name}
                className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-xl transition hover:border-white/20 hover:bg-white/[0.07]"
              >
                <span className="text-2xl" aria-hidden="true">
                  {food.emoji}
                </span>
                <div>
                  <p className="font-display text-[0.92rem] font-bold text-ink">{food.name}</p>
                  <p className="mt-1 text-[0.72rem] leading-6 text-ink/50">{food.note}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-8 text-[0.72rem] text-ink/40">
            برای هر مقصد، فهرست غذا با محدودهٔ قیمت و مناسب‌بودن برای خانواده در
            صفحهٔ همان مقصد آمده است.
          </p>
        </div>
      </section>

      {/* Method */}
      <section className="wrap mt-20">
        <SectionHeading
          eyebrow="روش ما"
          title="کمتر، اما دقیق‌تر"
          description="این نسخهٔ اول یک راهنمای تحریری است؛ نه فهرست خودکار. برنامه‌ها با منطق ثابت و قابل‌بررسی ساخته می‌شوند."
          href="/about"
          linkLabel="دربارهٔ ۵۰۰ مایل"
        />
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {method.map((item, index) => (
            <div key={item.title} className="card p-5">
              <span className="num font-display text-2xl font-extrabold text-clay-ink/70">
                {faNum(index + 1).padStart(2, "۰")}
              </span>
              <h3 className="mt-2 font-display text-[0.92rem] font-bold text-ink">
                {item.title}
              </h3>
              <p className="mt-2 text-[0.75rem] leading-7 text-ink/55">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Final CTA */}
      <section className="wrap mt-20">
        <div className="glass-strong relative overflow-hidden rounded-[2rem] px-6 py-12 sm:px-12">
          <div className="absolute -left-24 -top-24 h-64 w-64 rounded-full bg-saffron/20 blur-3xl" aria-hidden="true" />
          <div className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-clay/25 blur-3xl" aria-hidden="true" />
          <div className="relative flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <p className="text-[0.72rem] font-medium tracking-wide text-ink/60">
                همین حالا، بدون ثبت‌نام
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold text-ink sm:text-3xl">
                برنامهٔ آخر هفته‌ات را بساز
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-8 text-ink/60">
                مقصد، تعداد روز و بودجه را بگو؛ مسیر، توقف‌ها و هزینه را
                ساعت‌به‌ساعت تحویل بگیر.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/plan" className="glass-cta">
                شروع برنامه‌ریزی
                <ArrowLeft size={17} aria-hidden="true" />
              </Link>
              <Link href="/budget" className="btn-ghost">
                <Wallet size={16} aria-hidden="true" />
                محاسبهٔ هزینه
              </Link>
            </div>
          </div>
        </div>
        <p className="mt-4 text-center text-[0.65rem] text-ink/35">
          {site.name} — برآوردها تخمینی‌اند و جای میدانی‌شدن دارند. آخرین
          به‌روزرسانی: {site.updatedAt}
        </p>
      </section>
    </>
  );
}

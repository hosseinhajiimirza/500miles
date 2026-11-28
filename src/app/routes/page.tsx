import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Car, Clock, Fuel, MapPin, Route as RouteIcon } from "lucide-react";
import { routes } from "@/content/routes";
import { RouteMap } from "@/components/route-map";
import { SectionHeading } from "@/components/ui";
import { faNum, formatDuration, formatToman } from "@/lib/format";

export const metadata: Metadata = {
  title: "مقایسهٔ مسیرهای تهران به گیلان",
  description:
    "آزادراه تهران–رشت، جاده چالوس یا هراز؟ زمان، کیلومتر، عوارض، منظره و ریسک فصل‌ها را مقایسه کنید و بهترین مسیر را انتخاب کنید.",
  alternates: { canonical: "/routes" },
};

export default function RoutesPage() {
  return (
    <>
      <section className="wrap pt-10">
        <div className="max-w-2xl">
          <p className="eyebrow">سه راه، سه تجربه</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-forest sm:text-4xl">
            کدام مسیر به گیلان؟
          </h1>
          <p className="mt-4 text-[0.92rem] leading-9 text-ink/75">
            انتخاب مسیر فقط کیلومتر نیست؛ ترافیک، مه، منظره و زمان برگشت هم مهم
            است. این مقایسه بر اساس سفر از تهران تا رشت است؛ برای شهرهای دیگر
            گیلان، زمان را کمی بیشتر حساب کنید.
          </p>
        </div>

        <div className="mx-auto mt-8 max-w-4xl">
          <RouteMap />
        </div>
      </section>

      <section className="wrap mt-16">
        <SectionHeading
          eyebrow="جدول مقایسه"
          title="کدام برای سفر تو مناسب است"
          description="زمان‌ها بدون ترافیک و با یک توقف کوتاه است. جمعه‌ها و تعطیلات را جدا حساب کنید."
        />

        <div className="mt-6 card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-right text-[0.8rem]">
              <thead>
                <tr className="border-b border-line bg-cream/60">
                  <th className="px-4 py-4 font-semibold text-ink/75">معیار</th>
                  {routes.map((r) => (
                    <th key={r.slug} className="px-4 py-4 font-display text-[0.85rem] text-forest">
                      <span className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                        {r.name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {[
                  {
                    label: "فاصله",
                    values: routes.map((r) => `${faNum(r.km)} کیلومتر`),
                  },
                  {
                    label: "زمان",
                    values: routes.map((r) => formatDuration(r.minutes)),
                  },
                  {
                    label: "عوارض",
                    values: routes.map((r) => (r.toll === 0 ? "ندارد" : formatToman(r.toll))),
                  },
                  {
                    label: "منظره",
                    values: ["خنثی، آزادراه", "جنگل و دره، عالی", "کوه و دریا، خوب"],
                  },
                  {
                    label: "ریسک زمستان",
                    values: ["کم", "بالا", "متوسط"],
                  },
                  {
                    label: "مناسب برای",
                    values: routes.map((r) => r.bestFor),
                  },
                ].map((row) => (
                  <tr key={row.label}>
                    <td className="px-4 py-3.5 text-ink/75">{row.label}</td>
                    {row.values.map((value, index) => (
                      <td key={index} className="px-4 py-3.5 text-ink/75">
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="mt-3 flex items-start gap-2 text-[0.7rem] leading-6 text-ink/75">
          <AlertTriangle size={13} className="mt-1 shrink-0 text-clay" aria-hidden="true" />
          وضعیت لحظه‌ای جاده را قبل از حرکت از سامانهٔ ۱۴۱ راهداری یا خبرهای محلی
          چک کنید. در زمستان، زنجیرچرخ و لباس گرم همراه داشته باشید.
        </p>
      </section>

      <section className="wrap mt-16 space-y-6">
        {routes.map((route) => (
          <article key={route.slug} id={route.slug} className="card overflow-hidden scroll-mt-24">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-cream/40 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <span
                  className="grid h-10 w-10 place-items-center rounded-xl text-white"
                  style={{ background: route.color }}
                >
                  <RouteIcon size={18} aria-hidden="true" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-lg font-extrabold text-forest">{route.name}</h2>
                    <span className="chip">{route.badge}</span>
                  </div>
                  <p className="mt-0.5 text-[0.7rem] text-ink/75">{route.bestFor}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[0.7rem] text-ink/75">
                <span className="flex items-center gap-1 num">
                  <MapPin size={13} aria-hidden="true" /> {faNum(route.km)} کیلومتر
                </span>
                <span className="flex items-center gap-1 num">
                  <Clock size={13} aria-hidden="true" /> {formatDuration(route.minutes)}
                </span>
                <span className="flex items-center gap-1 num">
                  <Fuel size={13} aria-hidden="true" />
                  {route.toll === 0 ? "بدون عوارض" : formatToman(route.toll)}
                </span>
              </div>
            </header>

            <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[1.2fr_1fr]">
              <div>
                <p className="text-[0.85rem] leading-8 text-ink/75">{route.summary}</p>
                <ol className="mt-5 space-y-0">
                  {route.legs.map((leg, index) => (
                    <li key={`${leg.from}-${leg.to}`} className="relative flex gap-3 pb-6 last:pb-0">
                      <div className="flex w-6 shrink-0 flex-col items-center">
                        <span className="mt-1 h-2.5 w-2.5 rounded-full border-2 border-forest bg-paper" />
                        {index < route.legs.length - 1 && (
                          <span className="mt-1 w-px flex-1 bg-line-strong" aria-hidden="true" />
                        )}
                      </div>
                      <div className="flex-1">
                        <p className="text-[0.82rem] font-semibold text-ink/80">
                          {leg.from} → {leg.to}
                        </p>
                        <p className="mt-0.5 text-[0.68rem] text-ink/75 num">
                          {faNum(leg.km)} کیلومتر · {formatDuration(leg.minutes)}
                        </p>
                        {leg.stop && (
                          <p className="mt-1.5 inline-block rounded-lg bg-cream px-2.5 py-1 text-[0.68rem] text-clay-ink">
                            توقف پیشنهادی: {leg.stop}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-4">
                <div className="rounded-2xl border border-line bg-cream/50 p-4">
                  <p className="text-[0.7rem] font-semibold text-ink/75">
                    ریسک آب‌وهوا
                  </p>
                  <p className="mt-1 text-[0.76rem] leading-6 text-ink/75">{route.weatherRisk}</p>
                </div>
                <ul className="space-y-2">
                  {route.notes.map((note) => (
                    <li key={note} className="flex gap-2 text-[0.74rem] leading-6 text-ink/75">
                      <Car size={13} className="mt-1.5 shrink-0 text-moss" aria-hidden="true" />
                      {note}
                    </li>
                  ))}
                </ul>
                <Link
                  href={`/plan?to=rasht&days=3&month=2&tier=mid&party=family&route=${route.slug}`}
                  className="btn-primary w-full !py-2.5 text-[0.78rem]"
                >
                  برنامه با این مسیر
                  <ArrowLeft size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="wrap mt-16">
        <div className="rounded-[2rem] bg-forest p-6 text-paper sm:p-10">
          <h2 className="font-display text-2xl font-extrabold">اگر شک داری، آزادراه را بگیر</h2>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-paper/65">
            برای سفر دو روزه، آزادراه تهران–رشت مطمئن‌ترین انتخاب است: کوتاه‌تر،
            بدون پیچ‌های کوهستانی و کم‌ریسک‌تر در زمستان. جاده چالوس را برای سفر
            سه‌روزه و فصل‌های بهار و پاییز بگذار.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/plan?to=rasht&days=3&month=2&tier=mid&party=family" className="btn bg-paper text-forest hover:bg-cream">
              برنامهٔ سه‌روزهٔ رشت
              <ArrowLeft size={16} aria-hidden="true" />
            </Link>
            <Link href="/destinations" className="btn border border-paper/25 text-paper hover:bg-paper/10">
              انتخاب مقصد
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

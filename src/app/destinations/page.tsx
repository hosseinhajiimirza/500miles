import type { Metadata } from "next";
import { destinations } from "@/content/destinations";
import { DestinationGrid } from "@/components/destination-grid";
import { Scene } from "@/components/scene";
import { faNum } from "@/lib/format";

export const metadata: Metadata = {
  title: "مقصدهای گیلان",
  description:
    "شش مقصد منتخب گیلان برای سفر آخر هفته: رشت، لاهیجان، بندر انزلی، ماسوله، قلعه رودخان و آستارا. با دیدنی‌ها، غذا، بهترین زمان و هزینه.",
  alternates: { canonical: "/destinations" },
};

export default function DestinationsPage() {
  return (
    <>
      <section className="wrap pt-10">
        <div className="relative overflow-hidden rounded-[2rem] border border-line">
          <div className="absolute inset-0">
            <Scene variant="lahijan" decorative />
          </div>
          <div className="absolute inset-0 bg-gradient-to-l from-forest/80 via-forest/45 to-forest/15" />
          <div className="relative max-w-2xl px-6 py-14 sm:px-10 sm:py-20">
            <p className="eyebrow !text-saffron">۶ مقصد · ۱۲ ماه · ۳ مسیر</p>
            <h1 className="mt-3 font-display text-3xl font-extrabold text-paper text-glow sm:text-4xl">
              کجای گیلان؟
            </h1>
            <p className="mt-4 text-[0.92rem] leading-9 text-paper/75">
              از بازار رشت تا آبشار لاتون. هر مقصد با دیدنی‌های انتخاب‌شده،
              غذای محلی، بهترین ماه سفر و برآورد هزینه — بدون لیست‌های تکراری.
            </p>
            <p className="mt-5 flex flex-wrap gap-2 text-[0.7rem] text-paper/60">
              <span className="rounded-full border border-paper/20 px-3 py-1">
                {faNum(destinations.length)} مقصد کامل
              </span>
              <span className="rounded-full border border-paper/20 px-3 py-1">
                {faNum(destinations.reduce((sum, d) => sum + d.pois.length, 0))} دیدنی
                منتخب
              </span>
              <span className="rounded-full border border-paper/20 px-3 py-1">
                {faNum(destinations.reduce((sum, d) => sum + d.food.length, 0))} پیشنهاد
                غذایی
              </span>
            </p>
          </div>
        </div>
      </section>

      <section className="wrap mt-10 pb-4">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="eyebrow">فهرست</p>
            <h2 className="mt-1 font-display text-xl font-extrabold text-mint">
              همهٔ مقصدها
            </h2>
          </div>
          <p className="text-[0.72rem] text-ink/75">
            {faNum(destinations.length)} مقصد ·{" "}
            {faNum(destinations.reduce((sum, d) => sum + d.pois.length, 0))} دیدنی
            ·{" "}
            {faNum(destinations.reduce((sum, d) => sum + d.food.length, 0))}{" "}
            پیشنهاد غذایی
          </p>
        </div>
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
      </section>
    </>
  );
}

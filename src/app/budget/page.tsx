import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Calculator, Info, Users, Wallet } from "lucide-react";
import { BudgetCalculator } from "@/components/budget-calculator";
import { PRICING, TIERS } from "@/lib/budget";
import { site } from "@/content/site";
import { faNum, formatToman } from "@/lib/format";

export const metadata: Metadata = {
  title: "محاسبهٔ هزینهٔ سفر به گیلان",
  description:
    "هزینهٔ سفر آخر هفته به گیلان را برای خانواده، زوج یا دوستان حساب کنید: اقامت، غذا، سوخت، بلیط و هزینه‌های جانبی.",
  alternates: { canonical: "/budget" },
};

export default function BudgetPage() {
  return (
    <>
      <section className="wrap pt-10">
        <div className="max-w-2xl">
          <p className="eyebrow">شفاف و قابل تغییر</p>
          <h1 className="mt-3 font-display text-3xl font-extrabold text-mint text-glow sm:text-4xl">
            سفر چقدر خرج دارد؟
          </h1>
          <p className="mt-4 text-[0.92rem] leading-9 text-ink/75">
            به‌جای یک عدد کلی، هزینه را جدا می‌کنیم: اقامت، غذا، سوخت و بلیط.
            سطح سفر و تعداد نفرات را تغییر بده و ببین کدام بخش بیشترین سهم را
            دارد.
          </p>
        </div>
      </section>

      <section className="wrap mt-8">
        <BudgetCalculator />
      </section>

      <section className="wrap mt-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Wallet,
              title: "اقامت",
              text: `از ${formatToman(TIERS.economy.lodging)} تا ${formatToman(TIERS.comfort.lodging)} برای هر اتاق در شب.`,
            },
            {
              icon: Users,
              title: "غذا",
              text: `از ${formatToman(TIERS.economy.food)} تا ${formatToman(TIERS.comfort.food)} به ازای هر نفر در روز.`,
            },
            {
              icon: Calculator,
              title: "مسیر",
              text: `${formatToman(PRICING.fuelPerKm + PRICING.wearPerKm)} برای هر کیلومتر (سوخت و استهلاک) + عوارض آزادراه.`,
            },
            {
              icon: Info,
              title: "جانبی",
              text: `${faNum(PRICING.miscRate * 100)}٪ برای خرید، پارکینگ و هزینه‌های پیش‌بینی‌نشده.`,
            },
          ].map((item) => (
            <div key={item.title} className="card p-5">
              <item.icon size={18} className="text-moss" aria-hidden="true" />
              <h2 className="mt-3 font-display text-sm font-bold text-mint">{item.title}</h2>
              <p className="mt-1.5 text-[0.72rem] leading-6 text-ink/75">{item.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-5 text-[0.75rem] leading-7 text-ink/75">
          <p className="font-semibold text-ink/75">این اعداد چطور به‌دست آمده‌اند؟</p>
          <p className="mt-1">
            قیمت‌ها بر اساس پرس‌وجوی میدانی و بررسی اقامتگاه‌ها در {site.updatedAt}{" "}
            تخمین زده شده و به تومان است. در تعطیلات نوروز و اوج تابستان، اقامت
            می‌تواند ۳۰ تا ۵۰ درصد بیشتر شود. مبلغ بلیط دیدنی‌ها از فهرست همان
            مقصد می‌آید و برای هر نفر حساب می‌شود.
          </p>
        </div>
      </section>

      <section className="wrap mt-14">
        <div className="flex flex-col items-start justify-between gap-5 glass-strong rounded-[2rem] p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="font-display text-xl font-extrabold text-mint">
              می‌خواهی همین عددها در برنامهٔ سفرت بیاید؟
            </h2>
            <p className="mt-1.5 text-[0.8rem] text-ink/75">
              برنامه‌ساز، هزینه را برای همان تعداد روز و همان مقصد حساب می‌کند.
            </p>
          </div>
          <Link href="/plan" className="btn-primary shrink-0">
            ساخت برنامهٔ سفر
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </>
  );
}

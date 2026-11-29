import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass, Database, HeartHandshake, Map, Sparkles } from "lucide-react";
import { method, site } from "@/content/site";
import { SectionHeading } from "@/components/ui";

export const metadata: Metadata = {
  title: "درباره و روش کار",
  description:
    "۵۰۰ مایل چطور برنامهٔ سفر می‌سازد، داده‌ها از کجا می‌آیند و چه محدودیت‌هایی دارد. شفاف دربارهٔ نسخهٔ اول.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <>
      <section className="wrap pt-10">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div>
            <p className="eyebrow">دربارهٔ ۵۰۰ مایل</p>
            <h1 className="mt-3 font-display text-3xl font-extrabold text-mint text-glow sm:text-4xl">
              راهنمای سفر، به اندازهٔ یک آخر هفته
            </h1>
            <p className="mt-4 max-w-2xl text-[0.92rem] leading-9 text-ink/75">
              ۵۰۰ مایل با یک سؤال ساده شروع شد: «جمعه صبح از تهران راه بیفتم،
              شنبه شب برگردم — دقیقاً کجا بروم، چه ببینم و چقدر خرج کنم؟»
              پاسخ‌های موجود یا خیلی کلی بودند یا پر از جاهایی که ارزش وقت
              نداشتند. اینجا آن پاسخ را مرحله‌به‌مرحله ساخته‌ایم.
            </p>
            <p className="mt-3 text-[0.72rem] text-ink/75">
              نسخهٔ ۰.۱ · آخرین به‌روزرسانی: {site.updatedAt}
            </p>
          </div>

          <div className="card p-5">
            <div className="flex items-center gap-2">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/10 text-mint">
                <Compass size={17} aria-hidden="true" />
              </span>
              <p className="font-display text-sm font-bold text-mint">اصل کار ما</p>
            </div>
            <ul className="mt-4 space-y-3 text-[0.78rem] leading-7 text-ink/75">
              <li>• کمتر نشان بده، دقیق‌تر نشان بده.</li>
              <li>• زمان رانندگی را واقعی حساب کن، نه خوش‌بینانه.</li>
              <li>• هزینه را جدا کن تا قابل کنترل باشد.</li>
              <li>• جایی که داده نداریم، صادق باشیم.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="wrap mt-16">
        <SectionHeading
          eyebrow="روش"
          title="برنامه چطور ساخته می‌شود"
          description="برنامه‌ساز یک تابع ثابت است: ورودی‌ها را می‌گیرد، دیدنی‌ها را بر اساس اولویت و مناسب‌بودن انتخاب می‌کند و با زمان‌های واقعی می‌چیند. هیچ عددی از هوش مصنوعی حدس زده نمی‌شود."
        />
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {method.map((item, index) => (
            <div key={item.title} className="card p-5">
              <span className="num font-display text-xl font-extrabold text-clay-ink/80">
                {["۰۱", "۰۲", "۰۳", "۰۴"][index] ?? index + 1}
              </span>
              <h2 className="mt-2 font-display text-[0.95rem] font-bold text-mint">
                {item.title}
              </h2>
              <p className="mt-2 text-[0.78rem] leading-7 text-ink/75">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="wrap mt-16">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="card p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <Database size={17} className="text-moss" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-mint">داده‌ها و محدودیت‌ها</h2>
            </div>
            <div className="mt-4 space-y-3 text-[0.8rem] leading-8 text-ink/75">
              <p>
                نسخهٔ اول با دادهٔ تحریریهٔ دستی ساخته شده است: برای هر مقصد،
                دیدنی‌ها و غذاها با تحقیق و مقایسه انتخاب شده‌اند. فاصله و زمان
                مسیرها تقریبی و بر اساس مسیرهای رایج است.
              </p>
              <p>
                قیمت‌ها تخمینی‌اند و تاریخ دارند. نام و ساعت دقیق رستوران‌ها هنوز
                میدانی تأیید نشده؛ به همین دلیل فعلاً محدودهٔ غذا و محله را
                پیشنهاد می‌دهیم، نه یک برند خاص.
              </p>
              <p>
                در نسخهٔ بعد: اتصال به OpenStreetMap برای جاذبه‌ها، مسیریابی
                واقعی با OSRM، دادهٔ زندهٔ آب‌وهوا و امکان ذخیرهٔ برنامه با حساب
                کاربری.
              </p>
            </div>
          </div>

          <div className="card p-6">
            <div className="flex items-center gap-2">
              <HeartHandshake size={17} className="text-clay" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-mint">همکاری</h2>
            </div>
            <p className="mt-3 text-[0.78rem] leading-7 text-ink/75">
              اگر در گیلان زندگی می‌کنی، رستوران یا اقامتگاه می‌شناسی، یا جایی از
              این راهنما قدیمی شده، بنویس. دقت این سایت با تجربهٔ محلی بهتر
              می‌شود.
            </p>
            <a
              href={`mailto:${site.email}`}
              className="btn-ghost mt-4 w-full !py-2.5 text-[0.75rem]"
            >
              {site.email}
            </a>
          </div>
        </div>
      </section>

      <section className="wrap mt-16">
        <div className="glass-strong rounded-[2rem] p-6 sm:p-9">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Sparkles size={18} className="text-clay" aria-hidden="true" />
              <h2 className="font-display text-lg font-extrabold text-mint">قدم بعدی</h2>
            </div>
            <span className="chip">نسخهٔ ۰.۱</span>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              { title: "دادهٔ میدانی", text: "تأیید ساعت و آدرس رستوران‌ها و اقامتگاه‌ها با کمک افراد محلی." },
              { title: "مسیر زنده", text: "اتصال به مسیریابی واقعی و هشدار ترافیک/بسته‌شدن جاده." },
              { title: "ذخیره و اشتراک", text: "حساب کاربری، ذخیرهٔ برنامه و همکاری با همسفران." },
            ].map((item) => (
              <div key={item.title} className="rounded-2xl bg-white/[0.05] p-4">
                <p className="font-display text-[0.82rem] font-bold text-mint">{item.title}</p>
                <p className="mt-1 text-[0.72rem] leading-6 text-ink/75">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/plan" className="btn-primary">
              ساخت اولین برنامه
              <ArrowLeft size={16} aria-hidden="true" />
            </Link>
            <Link href="/destinations" className="btn-ghost">
              <Map size={15} aria-hidden="true" />
              دیدن مقصدها
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

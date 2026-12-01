import Link from "next/link";
import { ArrowLeft, Compass, MapPin } from "lucide-react";
import { Scene } from "@/components/scene";

export default function NotFound() {
  return (
    <section className="wrap py-16">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto h-48 w-full max-w-md overflow-hidden rounded-[2rem] border border-line">
          <Scene variant="masuleh" decorative />
        </div>
        <p className="eyebrow mt-8 justify-center">۴۰۴</p>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-mint text-glow">
          این مسیر به جایی نمی‌رسد
        </h1>
        <p className="mx-auto mt-3 max-w-md text-[0.85rem] leading-8 text-ink/75">
          صفحه‌ای که دنبالش بودی پیدا نشد. شاید مقصد را عوض کرده‌ایم یا لینک
          قدیمی است.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn-primary">
            بازگشت به خانه
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
          <Link href="/destinations" className="btn-ghost">
            <MapPin size={15} aria-hidden="true" />
            دیدن مقصدها
          </Link>
          <Link href="/plan" className="btn-ghost">
            <Compass size={15} aria-hidden="true" />
            ساخت برنامه
          </Link>
        </div>
      </div>
    </section>
  );
}

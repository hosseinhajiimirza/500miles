import Link from "next/link";
import { LogoLink } from "./logo";
import { destinations } from "@/content/destinations";
import { site } from "@/content/site";

export function SiteFooter() {
  return (
    <footer className="no-print relative z-10 mt-24 border-t border-white/10 bg-black/25 backdrop-blur-2xl">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <LogoLink inverted />
          <p className="mt-5 max-w-sm text-sm leading-8 text-ink/60">
            راهنمای سفر آخر هفته از تهران به گیلان؛ با برنامهٔ ساعت‌به‌ساعت،
            برآورد هزینه و بهترین زمان سفر. ساخته‌شده برای سفر واقعی، نه لیست
            توریستی.
          </p>
        </div>

        <nav aria-label="مقصدها">
          <h2 className="font-display text-sm font-bold text-ink">مقصدها</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {destinations.map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/destinations/${d.slug}`}
                  className="text-ink/55 transition hover:text-ink"
                >
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="راهنما">
          <h2 className="font-display text-sm font-bold text-ink">راهنما</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/routes" className="text-ink/55 hover:text-ink">
                مقایسهٔ مسیرها
              </Link>
            </li>
            <li>
              <Link href="/plan" className="text-ink/55 hover:text-ink">
                ساخت برنامهٔ سفر
              </Link>
            </li>
            <li>
              <Link href="/budget" className="text-ink/55 hover:text-ink">
                محاسبهٔ هزینه
              </Link>
            </li>
            <li>
              <Link href="/about" className="text-ink/55 hover:text-ink">
                روش کار و منابع
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-white/10">
        <div className="wrap flex flex-col gap-3 py-5 text-[0.75rem] text-ink/45 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {site.name} — اطلاعات قیمت و ساعت‌ها تخمینی است. آخرین
            به‌روزرسانی: {site.updatedAt}
          </p>
          <p className="flex gap-4">
            <span>{site.email}</span>
            <span aria-hidden="true">·</span>
            <span>ساخته‌شده با ☕ و چای گیلان</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

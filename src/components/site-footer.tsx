import Link from "next/link";
import { LogoLink } from "./logo";
import { destinations } from "@/content/destinations";
import { site } from "@/content/site";

export function SiteFooter() {
  return (
    <footer className="no-print mt-24 bg-forest text-paper/80">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <LogoLink inverted />
          <p className="mt-5 max-w-sm text-sm leading-8 text-paper/60">
            راهنمای سفر آخر هفته از تهران به گیلان؛ با برنامهٔ ساعت‌به‌ساعت،
            برآورد هزینه و بهترین زمان سفر. ساخته‌شده برای سفر واقعی، نه لیست
            توریستی.
          </p>
        </div>

        <nav aria-label="مقصدها">
          <h2 className="font-display text-sm font-bold text-paper">مقصدها</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            {destinations.map((d) => (
              <li key={d.slug}>
                <Link
                  href={`/destinations/${d.slug}`}
                  className="text-paper/60 transition hover:text-paper"
                >
                  {d.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="راهنما">
          <h2 className="font-display text-sm font-bold text-paper">راهنما</h2>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li>
              <Link href="/routes" className="text-paper/60 hover:text-paper">
                مقایسهٔ مسیرها
              </Link>
            </li>
            <li>
              <Link href="/plan" className="text-paper/60 hover:text-paper">
                ساخت برنامهٔ سفر
              </Link>
            </li>
            <li>
              <Link href="/budget" className="text-paper/60 hover:text-paper">
                محاسبهٔ هزینه
              </Link>
            </li>
            <li>
              <Link href="/about" className="text-paper/60 hover:text-paper">
                روش کار و منابع
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-paper/10">
        <div className="wrap flex flex-col gap-3 py-5 text-[0.75rem] text-paper/65 sm:flex-row sm:items-center sm:justify-between">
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

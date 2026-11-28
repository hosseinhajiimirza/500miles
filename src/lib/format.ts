const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

/** تبدیل ارقام لاتین به فارسی */
export function faDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)] ?? d);
}

export function faNum(n: number): string {
  return new Intl.NumberFormat("fa-IR", { useGrouping: true }).format(
    Math.round(n),
  );
}

export function formatToman(n: number, withUnit = true): string {
  const value = faNum(n);
  return withUnit ? `${value} تومان` : value;
}

/** ۱٬۲۰۰٬۰۰۰ → «۱٫۲ میلیون» برای فضاهای کوچک */
export function shortToman(n: number): string {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    const rounded = m >= 10 ? Math.round(m) : Math.round(m * 10) / 10;
    return `${faDigits(String(rounded).replace(".", "٫"))} میلیون`;
  }
  if (n >= 1_000) {
    const k = Math.round(n / 1_000);
    return `${faNum(k)} هزار`;
  }
  return faNum(n);
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${faNum(m)} دقیقه`;
  if (m === 0) return `${faNum(h)} ساعت`;
  return `${faNum(h)} ساعت و ${faNum(m)} دقیقه`;
}

/** دقیقه از نیمه‌شب → «۰۷:۳۰» */
export function formatClock(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return `${faDigits(String(h).padStart(2, "0"))}:${faDigits(String(mm).padStart(2, "0"))}`;
}

export const MONTH_NAMES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

export function monthName(month: number): string {
  return MONTH_NAMES[Math.min(11, Math.max(0, month - 1))] ?? "فروردین";
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** تاریخ امروز به تقویم جلالی، مثل «۷ آذر ۱۴۰۵» */
export function todayFa(): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  } catch {
    return "۱۴۰۵";
  }
}

export function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many;
}

/** شمارهٔ ماه جلالی امروز (۱ تا ۱۲) */
export function currentJalaliMonth(date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US-u-ca-persian", {
      month: "numeric",
    }).formatToParts(date);
    const raw = parts.find((p) => p.type === "month")?.value;
    const month = Number(raw);
    return month >= 1 && month <= 12 ? month : 1;
  } catch {
    return 1;
  }
}

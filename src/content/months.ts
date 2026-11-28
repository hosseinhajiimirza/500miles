import type { MonthProfile } from "./types";

const base: Array<Omit<MonthProfile, "month">> = [
  {
    score: 7,
    headline: "بهار و نوروز",
    note: "شالیزارها آب می‌گیرند و جاده‌ها شلوغ‌اند. صبح زود حرکت کنید.",
  },
  {
    score: 10,
    headline: "بهترین ماه سال",
    note: "چای تازه، دشت‌های سبز و هوای معتدل. اقامت را زودتر رزرو کنید.",
  },
  {
    score: 9,
    headline: "سبزی همه‌جا",
    note: "شالیزارها پرآب و روزها بلند است؛ بارش کمتر از فروردین.",
  },
  {
    score: 7,
    headline: "ساحل، نه جنگل",
    note: "شرجی شروع می‌شود. ساحل و آبشار خنک، جنگل شرجی است.",
  },
  {
    score: 6,
    headline: "شلوغ و شرجی",
    note: "اوج گرما و شلوغی ساحل. اگر می‌آیید، اقامت را ماه‌ها قبل بگیرید.",
  },
  {
    score: 8,
    headline: "برنج و نسیم",
    note: "فصل برداشت برنج؛ شب‌ها خنک و بازارها پرجنب‌وجوش.",
  },
  {
    score: 10,
    headline: "جنگل طلایی",
    note: "کم‌باران‌ترین ماه؛ بهترین زمان برای پیاده‌روی و قلعه‌گردی.",
  },
  {
    score: 8,
    headline: "پاییز رنگی",
    note: "برگ‌های نارنجی، باران‌های کوتاه و قیمت‌های کمتر.",
  },
  {
    score: 6,
    headline: "باران و خلوت",
    note: "سفر ارزان است، اما باران جدی است؛ لباس ضدآب ببرید.",
  },
  {
    score: 4,
    headline: "زمستان خیس",
    note: "سرد و بارانی؛ گردنه‌ها و مسیرهای کوهستانی برفی‌اند.",
  },
  {
    score: 4,
    headline: "کمترین مسافر",
    note: "طبیعت خاموش است و بعضی اقامتگاه‌ها تعطیل‌اند.",
  },
  {
    score: 6,
    headline: "بهار زودرس",
    note: "شکوفه‌ها می‌رسند اما قیمت‌ها و شلوغی پیش‌نوروز بالاست.",
  },
];

export function makeMonths(
  shift: Partial<Record<number, number>> = {},
  notes: Partial<Record<number, string>> = {},
): MonthProfile[] {
  return base.map((item, index) => {
    const month = index + 1;
    return {
      month,
      score: Math.max(1, Math.min(10, item.score + (shift[month] ?? 0))),
      headline: item.headline,
      note: notes[month] ?? item.note,
    };
  });
}

export function bestMonthsOf(months: MonthProfile[]): number[] {
  return months.filter((m) => m.score >= 9).map((m) => m.month);
}

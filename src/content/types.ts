export type SceneKey =
  | "hero"
  | "rasht"
  | "lahijan"
  | "anzali"
  | "masuleh"
  | "rudkhan"
  | "astara";

export type PoiKind =
  | "nature"
  | "historic"
  | "culture"
  | "food"
  | "beach"
  | "family"
  | "adventure";

export type BudgetTier = "economy" | "mid" | "comfort";
export type Party = "family" | "couple" | "friends";
export type RouteSlug = "azadrah" | "chalus" | "haraz";

export interface MonthProfile {
  /** ۱ = فروردین … ۱۲ = اسفند */
  month: number;
  score: number;
  headline: string;
  note: string;
}

export interface Poi {
  id: string;
  name: string;
  kind: PoiKind;
  /** خلاصهٔ یک‌خطی برای کارت */
  summary: string;
  /** توضیح کوتاه تحریریه */
  body: string;
  durationMin: number;
  /** هزینهٔ ورودی به تومان برای هر نفر؛ صفر یعنی رایگان */
  feeToman: number;
  familyFriendly: boolean;
  indoor: boolean;
  highlight?: boolean;
  /** ۱ = اولویت بالاتر برای برنامه‌ریز */
  priority: number;
}

export type MealRole = "breakfast" | "lunch" | "dinner" | "snack";

export interface FoodSpot {
  dish: string;
  where: string;
  priceBand: "اقتصادی" | "متوسط" | "بالا";
  note: string;
  familyFriendly: boolean;
  /** نقش پیشنهادی در برنامهٔ روزانه */
  meal: MealRole;
}

export interface Destination {
  slug: string;
  name: string;
  province: string;
  kicker: string;
  tagline: string;
  intro: string[];
  scene: SceneKey;
  coords: { lat: number; lng: number };
  tags: string[];
  bestMonths: number[];
  months: MonthProfile[];
  pois: Poi[];
  food: FoodSpot[];
  familyNotes: string[];
  tips: { title: string; body: string }[];
  nearby: string[];
  /** ضریب قیمت نسبت به میانگین گیلان */
  priceIndex: number;
  drive: {
    /** کیلومتر از تهران */
    km: number;
    /** دقیقه، با مسیر پیشنهادی */
    minutes: number;
  };
  /** یک جملهٔ «چرا برویم» برای کارت‌ها */
  reason: string;
}

export interface RouteLeg {
  from: string;
  to: string;
  km: number;
  minutes: number;
  stop?: string;
}

export interface RouteOption {
  slug: RouteSlug;
  name: string;
  badge: string;
  color: string;
  km: number;
  minutes: number;
  toll: number;
  summary: string;
  bestFor: string;
  legs: RouteLeg[];
  notes: string[];
  /** مختصات ساده برای نقشهٔ شماتیک */
  path: [number, number][];
  weatherRisk: string;
}

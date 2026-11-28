import type { BudgetTier, Party, RouteSlug } from "@/content/types";

export const TIERS: Record<
  BudgetTier,
  { label: string; lodging: number; food: number; hint: string }
> = {
  economy: {
    label: "اقتصادی",
    lodging: 1_800_000,
    food: 450_000,
    hint: "اقامتگاه ساده یا خانهٔ محلی، غذای محلی",
  },
  mid: {
    label: "متوسط",
    lodging: 4_200_000,
    food: 900_000,
    hint: "هتل سه‌ستاره یا اقامتگاه خوب، رستوران",
  },
  comfort: {
    label: "راحت",
    lodging: 9_000_000,
    food: 1_700_000,
    hint: "هتل چهارستاره، رستوران‌های بهتر",
  },
};

export const PARTIES: Record<
  Party,
  { label: string; travelers: number; rooms: number; icon: string }
> = {
  family: { label: "خانواده", travelers: 4, rooms: 2, icon: "👨‍👩‍👧" },
  couple: { label: "زوج", travelers: 2, rooms: 1, icon: "👩‍❤️‍👨" },
  friends: { label: "دوستان", travelers: 3, rooms: 2, icon: "🧑‍🤝‍🧑" },
};

export const PRICING = {
  fuelPerKm: 700,
  wearPerKm: 250,
  tollRoundTrip: 600_000,
  miscRate: 0.08,
  /** بازهٔ عدم قطعیت برای نمایش */
  rangeRate: 0.15,
} as const;

export interface BudgetInput {
  days: number;
  tier: BudgetTier;
  party: Party;
  priceIndex: number;
  roundTripKm: number;
  routeSlug: RouteSlug;
  /** مجموع بلیط هر نفر برای دیدنی‌های انتخاب‌شده */
  activityPerPerson: number;
  travelers?: number;
  rooms?: number;
}

export interface BudgetBreakdown {
  lodging: number;
  food: number;
  transport: number;
  activities: number;
  misc: number;
  total: number;
  perPerson: number;
  low: number;
  high: number;
  travelers: number;
  rooms: number;
  nights: number;
}

const round = (n: number) => Math.round(n / 10_000) * 10_000;

export function estimateBudget(input: BudgetInput): BudgetBreakdown {
  const travelers = input.travelers ?? PARTIES[input.party].travelers;
  const rooms = input.rooms ?? PARTIES[input.party].rooms;
  const nights = Math.max(0, input.days - 1);
  const tier = TIERS[input.tier];

  const lodging = round(tier.lodging * rooms * nights * input.priceIndex);
  const food = round(tier.food * travelers * input.days * input.priceIndex);
  const transport = round(
    input.roundTripKm * (PRICING.fuelPerKm + PRICING.wearPerKm) +
      (input.routeSlug === "azadrah" ? PRICING.tollRoundTrip : 0),
  );
  const activities = round(input.activityPerPerson * travelers);
  const subtotal = lodging + food + transport + activities;
  const misc = round(subtotal * PRICING.miscRate);
  const total = round(subtotal + misc);

  return {
    lodging,
    food,
    transport,
    activities,
    misc,
    total,
    perPerson: round(total / travelers),
    low: round(total * (1 - PRICING.rangeRate)),
    high: round(total * (1 + PRICING.rangeRate)),
    travelers,
    rooms,
    nights,
  };
}

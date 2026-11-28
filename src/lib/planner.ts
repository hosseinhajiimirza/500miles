import { destinations, getDestination } from "@/content/destinations";
import {
  destinationOffsetMin,
  getRoute,
  routes,
} from "@/content/routes";
import type {
  BudgetTier,
  Destination,
  FoodSpot,
  MealRole,
  Party,
  Poi,
  RouteOption,
  RouteSlug,
} from "@/content/types";
import { estimateBudget, type BudgetBreakdown } from "./budget";
import { formatClock, formatDuration, formatToman, monthName } from "./format";

export interface PlanInput {
  destination: string;
  days: number;
  month: number;
  tier: BudgetTier;
  party: Party;
  route?: RouteSlug;
}

export type ItemKind =
  | "depart"
  | "drive"
  | "stop"
  | "arrive"
  | "meal"
  | "checkin"
  | "poi"
  | "rest"
  | "note";

export interface PlanItem {
  kind: ItemKind;
  time: number;
  endTime?: number;
  title: string;
  meta?: string;
  detail?: string;
  poiId?: string;
}

export interface PlanDay {
  index: number;
  label: string;
  title: string;
  summary: string;
  items: PlanItem[];
}

export interface Plan {
  destination: Destination;
  route: RouteOption;
  days: number;
  month: number;
  tier: BudgetTier;
  party: Party;
  driveMinutes: number;
  roundTripKm: number;
  selectedPois: Poi[];
  planDays: PlanDay[];
  budget: BudgetBreakdown;
  warnings: string[];
  packing: string[];
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

export function routeMinutesTo(
  destination: Destination,
  route: RouteOption,
): number {
  const offset = destinationOffsetMin[destination.slug] ?? 0;
  return route.minutes + offset;
}

export function routeKmTo(destination: Destination, route: RouteOption): number {
  if (route.slug === "azadrah") return destination.drive.km;
  return destination.drive.km + 70;
}

function poiCount(days: number): number {
  if (days <= 2) return 2;
  if (days === 3) return 4;
  return 6;
}

function selectPois(destination: Destination, days: number, party: Party): Poi[] {
  const sorted = [...destination.pois].sort((a, b) => a.priority - b.priority);
  const pool =
    party === "family" ? sorted.filter((p) => p.familyFriendly) : sorted;
  const count = Math.min(poiCount(days), pool.length);
  return pool.slice(0, count);
}

function pickFood(destination: Destination, role: MealRole): FoodSpot {
  const order: Record<MealRole, MealRole[]> = {
    breakfast: ["breakfast", "snack", "lunch", "dinner"],
    lunch: ["lunch", "dinner", "snack", "breakfast"],
    dinner: ["dinner", "lunch", "snack", "breakfast"],
    snack: ["snack", "breakfast", "lunch", "dinner"],
  };
  for (const candidate of order[role]) {
    const found = destination.food.find((food) => food.meal === candidate);
    if (found) return found;
  }
  return destination.food[0]!;
}

function meal(
  time: number,
  name: "صبحانه" | "ناهار" | "شام",
  destination: Destination,
  role: MealRole,
): PlanItem {
  const spot = pickFood(destination, role);
  return {
    kind: "meal",
    time,
    endTime: time + 60,
    title: `${name}: ${spot.dish}`,
    meta: `${spot.where} · ${spot.priceBand}`,
    detail: spot.note,
  };
}

function addDrive(
  items: PlanItem[],
  time: number,
  from: string,
  to: string,
  km: number,
  minutes: number,
): number {
  items.push({
    kind: "drive",
    time,
    endTime: time + minutes,
    title: `${from} → ${to}`,
    meta: `${km.toLocaleString("fa-IR")} کیلومتر · ${formatDuration(minutes)}`,
  });
  return time + minutes;
}

export function buildPlan(input: PlanInput): Plan {
  const destination = getDestination(input.destination) ?? destinations[0]!;
  const days = clamp(Math.round(input.days), 2, 4);
  const month = clamp(Math.round(input.month), 1, 12);
  const pickedRoute: RouteSlug = input.route ?? "azadrah";
  const route = getRoute(pickedRoute) ?? routes[0]!;

  const selectedPois = selectPois(destination, days, input.party);
  const oneWayMinutes = routeMinutesTo(destination, route);
  const oneWayKm = routeKmTo(destination, route);
  const roundTripKm = oneWayKm * 2;

  const activityPerPerson = selectedPois.reduce((sum, p) => sum + p.feeToman, 0);

  const budget = estimateBudget({
    days,
    tier: input.tier,
    party: input.party,
    priceIndex: destination.priceIndex,
    roundTripKm,
    routeSlug: route.slug,
    activityPerPerson,
  });

  const planDays: PlanDay[] = [];
  const used: Poi[] = [];

  // ---------- روز اول ----------
  const day1: PlanItem[] = [];
  let t = 7 * 60;
  day1.push({
    kind: "depart",
    time: t,
    title: `حرکت از تهران`,
    meta: `مسیر: ${route.name}`,
    detail: "باک پر، لاستیک و آب رادیاتور را چک کنید. صبحانه را در راه بخورید.",
  });
  const firstLeg = route.legs[0];
  if (firstLeg) {
    t = addDrive(
      day1,
      t,
      firstLeg.from,
      firstLeg.to,
      firstLeg.km,
      firstLeg.minutes,
    );
    if (firstLeg.stop) {
      day1.push({
        kind: "stop",
        time: t,
        endTime: t + 35,
        title: `توقف: ${firstLeg.stop}`,
        meta: "۳۵ دقیقه · صبحانه/قدم زدن",
      });
      t += 35;
    }
  }
  const remainingMin = Math.max(
    30,
    oneWayMinutes - (firstLeg?.minutes ?? 0),
  );
  t = addDrive(
    day1,
    t,
    firstLeg?.to ?? "تهران",
    destination.name,
    oneWayKm - (firstLeg?.km ?? 0),
    remainingMin,
  );
  day1.push({
    kind: "arrive",
    time: t,
    title: `رسیدن به ${destination.name}`,
    meta: `حدود ${formatClock(t)}`,
  });
  t += 20;
  day1.push(meal(t, "ناهار", destination, "lunch"));
  t += 80;
  day1.push({
    kind: "checkin",
    time: t,
    endTime: t + 30,
    title: "تحویل اتاق و استراحت کوتاه",
    meta: "نیم ساعت",
  });
  t += 40;

  const day1Poi = selectedPois[0];
  if (day1Poi && t < 17 * 60) {
    day1.push({
      kind: "poi",
      time: t,
      endTime: t + day1Poi.durationMin,
      title: day1Poi.name,
      meta: `${formatDuration(day1Poi.durationMin)} · ${day1Poi.feeToman === 0 ? "رایگان" : formatToman(day1Poi.feeToman)}`,
      detail: day1Poi.summary,
      poiId: day1Poi.id,
    });
    used.push(day1Poi);
    t += day1Poi.durationMin + 20;
  } else if (day1Poi) {
    day1.push({
      kind: "note",
      time: t,
      title: `اگر انرژی داشتید: ${day1Poi.name}`,
      detail: `${day1Poi.summary} — فردا صبح هم می‌شود.`,
    });
    t += 20;
  }

  day1.push(meal(Math.max(t, 19 * 60 + 30), "شام", destination, "dinner"));
  day1.push({
    kind: "note",
    time: 21 * 60,
    title: `قدم زدن شبانه در ${destination.name}`,
    detail: "برنامهٔ فردا را مرور کنید و برای صبحانه جای خوبی پیدا کنید.",
  });

  planDays.push({
    index: 1,
    label: "روز اول",
    title: "راه، رسیدن و اولین نفس",
    summary: `${formatDuration(oneWayMinutes)} رانندگی از تهران تا ${destination.name}.`,
    items: day1,
  });

  // ---------- روزهای میانی ----------
  for (let d = 2; d < days; d += 1) {
    const day: PlanItem[] = [];
    let tt = 8 * 60;
    day.push(meal(tt, "صبحانه", destination, "breakfast"));
    tt += 60;

    const morning = selectedPois[used.length];
    if (morning) {
      day.push({
        kind: "poi",
        time: tt,
        endTime: tt + morning.durationMin,
        title: morning.name,
        meta: `${formatDuration(morning.durationMin)} · ${morning.feeToman === 0 ? "رایگان" : formatToman(morning.feeToman)}`,
        detail: morning.body,
        poiId: morning.id,
      });
      used.push(morning);
      tt += morning.durationMin + 30;
    }

    const midday = selectedPois[used.length];
    if (midday && tt < 12 * 60 + 30) {
      day.push({
        kind: "poi",
        time: tt,
        endTime: tt + midday.durationMin,
        title: midday.name,
        meta: `${formatDuration(midday.durationMin)} · ${midday.feeToman === 0 ? "رایگان" : formatToman(midday.feeToman)}`,
        detail: midday.summary,
        poiId: midday.id,
      });
      used.push(midday);
      tt += midday.durationMin + 20;
    }

    day.push(meal(Math.max(tt, 13 * 60 + 15), "ناهار", destination, "lunch"));
    day.push({
      kind: "rest",
      time: 15 * 60,
      endTime: 16 * 60,
      title: "استراحت در اقامتگاه",
      meta: "یک ساعت · چای و تجدید قوا",
    });
    tt = 16 * 60 + 30;

    const evening = selectedPois[used.length];
    if (evening) {
      day.push({
        kind: "poi",
        time: tt,
        endTime: tt + evening.durationMin,
        title: evening.name,
        meta: `${formatDuration(evening.durationMin)} · ${evening.feeToman === 0 ? "رایگان" : formatToman(evening.feeToman)}`,
        detail: evening.summary,
        poiId: evening.id,
      });
      used.push(evening);
    }

    day.push(meal(19 * 60 + 30, "شام", destination, "dinner"));
    day.push({
      kind: "note",
      time: 21 * 60,
      title: "گشت آزاد و خرید سوغات",
      detail: "کلوچه، چای و برنج محلی را همین امشب بخرید تا فردا وقت کم نیاورید.",
    });

    planDays.push({
      index: d,
      label: `روز ${["", "اول", "دوم", "سوم", "چهارم"][d] ?? d}`,
      title: "گشت کامل مقصد",
      summary: "بدون جابه‌جایی طولانی؛ همه‌چیز نزدیک است.",
      items: day,
    });
  }

  // ---------- روز آخر ----------
  const last: PlanItem[] = [];
  let lt = 8 * 60;
  last.push(meal(lt, "صبحانه", destination, "breakfast"));
  lt += 50;
  last.push({
    kind: "checkin",
    time: lt,
    endTime: lt + 30,
    title: "تسویه و بارگذاری ماشین",
    meta: "۳۰ دقیقه",
  });
  lt += 40;

  const lastPoi = selectedPois[used.length];
  if (lastPoi) {
    last.push({
      kind: "poi",
      time: lt,
      endTime: lt + lastPoi.durationMin,
      title: lastPoi.name,
      meta: `${formatDuration(lastPoi.durationMin)} · ${lastPoi.feeToman === 0 ? "رایگان" : formatToman(lastPoi.feeToman)}`,
      detail: lastPoi.summary,
      poiId: lastPoi.id,
    });
    used.push(lastPoi);
    lt += lastPoi.durationMin + 15;
  }

  last.push(meal(Math.max(lt, 12 * 60 + 30), "ناهار", destination, "lunch"));
  const departTime = oneWayMinutes > 300 ? 12 * 60 + 45 : 14 * 60;
  last.push({
    kind: "depart",
    time: departTime,
    title: "حرکت به سمت تهران",
    meta: "قبل از تاریکی راه بیفتید",
    detail:
      oneWayMinutes > 300
        ? "مسیر طولانی است؛ زودتر حرکت کنید و در راه استراحت کنید."
        : "یک توقف کوتاه در مسیر برای چای و کشش پا بگذارید.",
  });
  const returnStop = oneWayMinutes > 240 ? 20 : 0;
  const returnArrival =
    departTime + oneWayMinutes + returnStop;
  last.push({
    kind: "arrive",
    time: returnArrival,
    title: "رسیدن به تهران",
    meta: `حدود ${formatClock(returnArrival)}`,
  });

  planDays.push({
    index: days,
    label: `روز ${["", "اول", "دوم", "سوم", "چهارم"][days] ?? days}`,
    title: "خداحافظی و برگشت",
    summary: "صبح آرام، ناهار و راه برگشت.",
    items: last,
  });

  const warnings: string[] = [];
  if (oneWayMinutes >= 300 && days === 2) {
    warnings.push(
      `این مقصد ${formatDuration(oneWayMinutes)} رانندگی از تهران دارد؛ سفر دو روزه فشرده می‌شود. حداقل سه روز پیشنهاد می‌شود.`,
    );
  }
  if (route.weatherRisk.startsWith("بالا") && (month >= 10 || month <= 3)) {
    warnings.push(
      "در این ماه جادهٔ چالوس ممکن است به‌خاطر برف یا ریزش سنگ بسته باشد. آزادراه انتخاب امن‌تری است.",
    );
  }
  if (month === 1) {
    warnings.push(
      "تعطیلات نوروز: جاده‌ها و اقامتگاه‌ها شلوغ‌اند. رزرو را قطعی کنید و صبح زود حرکت کنید.",
    );
  }
  if ((month === 4 || month === 5) && destination.scene === "anzali") {
    warnings.push(
      "تیر و مرداد اوج شرجی و شلوغی ساحل است؛ اگر تحمل گرما ندارید، اردیبهشت یا مهر را انتخاب کنید.",
    );
  }
  if (input.party === "family" && destination.pois.some((p) => !p.familyFriendly)) {
    warnings.push(
      "در این مقصد یک گزینهٔ پیاده‌روی سخت وجود دارد که برای خانواده با کودک مناسب نیست و در برنامه قرار نگرفته است.",
    );
  }

  const packing = buildPacking(month, destination, input.party);

  return {
    destination,
    route,
    days,
    month,
    tier: input.tier,
    party: input.party,
    driveMinutes: oneWayMinutes,
    roundTripKm,
    selectedPois: used,
    planDays,
    budget,
    warnings,
    packing,
  };
}

function buildPacking(
  month: number,
  destination: Destination,
  party: Party,
): string[] {
  const items = [
    "کارت بانکی و پول نقد کافی",
    "شارژر، پاوربانک و کیسهٔ ضدآب موبایل",
    "داروهای همراه و جعبهٔ کمک‌های اولیه",
  ];
  if (month <= 3) {
    items.push("بارانی یا پونچو، کفش ضدآب و لباس لایه‌ای");
  } else if (month <= 6) {
    items.push("ضدآفتاب، کلاه لبه‌دار و دافع حشرات");
  } else if (month <= 9) {
    items.push("بارانی سبک و یک ژاکت برای شب");
  } else {
    items.push("لباس گرم، بارانی و چراغ‌قوه");
  }
  if (
    destination.slug === "masuleh" ||
    destination.slug === "rudkhan" ||
    destination.slug === "astara"
  ) {
    items.push("کفش کوهنوردی یا کتانی چسبنده، آب و خوراکی سبک");
  }
  if (party === "family") {
    items.push("دستمال مرطوب، تنقلات کودک و لباس اضافه");
  }
  items.push(`بهترین ماه برای این مقصد: ${destination.bestMonths.map(monthName).join("، ")}`);
  return items;
}

export function planToQuery(plan: {
  destination: string;
  days: number;
  month: number;
  tier: BudgetTier;
  party: Party;
  route?: RouteSlug;
}): string {
  const params = new URLSearchParams({
    to: plan.destination,
    days: String(plan.days),
    month: String(plan.month),
    tier: plan.tier,
    party: plan.party,
  });
  if (plan.route) params.set("route", plan.route);
  return `/plan?${params.toString()}`;
}

export function describePlan(plan: Plan): string {
  return `${plan.destination.name} · ${plan.days} روز · ${monthName(plan.month)}`;
}

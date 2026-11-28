import { describe, expect, it } from "vitest";
import { buildPlan, routeMinutesTo } from "./planner";
import { destinations, getDestination } from "@/content/destinations";
import { getRoute } from "@/content/routes";

describe("buildPlan", () => {
  it("برای هر مقصد و هر تعداد روز یک برنامهٔ معتبر می‌سازد", () => {
    for (const d of destinations) {
      for (const days of [2, 3, 4]) {
        const plan = buildPlan({
          destination: d.slug,
          days,
          month: 2,
          tier: "mid",
          party: "couple",
        });
        expect(plan.planDays).toHaveLength(days);
        expect(plan.budget.total).toBeGreaterThan(0);
        expect(plan.selectedPois.length).toBeGreaterThan(0);
        expect(plan.planDays[0]?.items.length).toBeGreaterThan(0);
      }
    }
  });

  it("برنامهٔ خانواده دیدنی‌های سخت را حذف می‌کند", () => {
    const plan = buildPlan({
      destination: "masuleh",
      days: 3,
      month: 5,
      tier: "mid",
      party: "family",
    });
    expect(plan.selectedPois.some((p) => p.id === "masuleh-highland")).toBe(false);
  });

  it("برای مقصد دور و سفر دو روزه هشدار می‌دهد", () => {
    const plan = buildPlan({
      destination: "astara",
      days: 2,
      month: 4,
      tier: "mid",
      party: "family",
    });
    expect(plan.warnings.length).toBeGreaterThan(0);
    expect(plan.warnings.join(" ")).toContain("سه روز");
  });

  it("سفر زمستانی با جاده چالوس را هشدار می‌دهد", () => {
    const plan = buildPlan({
      destination: "rasht",
      days: 3,
      month: 12,
      tier: "mid",
      party: "family",
      route: "chalus",
    });
    expect(plan.warnings.join(" ")).toContain("چالوس");
  });

  it("زمان مسیر با انتخاب مسیر تفاوت دارد", () => {
    const rasht = getDestination("rasht")!;
    const azadrah = getRoute("azadrah")!;
    const chalus = getRoute("chalus")!;
    expect(routeMinutesTo(rasht, chalus)).toBeGreaterThan(
      routeMinutesTo(rasht, azadrah),
    );
  });

  it("تعداد دیدنی‌ها با طول سفر زیاد می‌شود", () => {
    const short = buildPlan({
      destination: "rasht",
      days: 2,
      month: 2,
      tier: "mid",
      party: "family",
    });
    const long = buildPlan({
      destination: "rasht",
      days: 4,
      month: 2,
      tier: "mid",
      party: "family",
    });
    expect(long.selectedPois.length).toBeGreaterThan(short.selectedPois.length);
  });

  it("صبحانه از فهرست صبحانه انتخاب می‌شود، نه شام", () => {
    const plan = buildPlan({
      destination: "rasht",
      days: 3,
      month: 2,
      tier: "mid",
      party: "family",
    });
    const breakfast = plan.planDays[1]?.items.find(
      (item) => item.kind === "meal" && item.title.startsWith("صبحانه"),
    );
    expect(breakfast?.title).toContain("چای");
    expect(breakfast?.title).not.toContain("ماهی");
  });

  it("همهٔ پیشنهادهای غذایی نقش وعده دارند", () => {
    for (const destination of destinations) {
      for (const food of destination.food) {
        expect(food.meal).toBeTruthy();
      }
    }
  });

  it("مقصد نامعتبر را به اولین مقصد برمی‌گرداند", () => {
    const plan = buildPlan({
      destination: "unknown",
      days: 3,
      month: 2,
      tier: "mid",
      party: "family",
    });
    expect(plan.destination.slug).toBe(destinations[0]!.slug);
  });
});

import { describe, expect, it } from "vitest";
import { estimateBudget, PRICING } from "./budget";

const base = {
  days: 3,
  tier: "mid" as const,
  party: "family" as const,
  priceIndex: 1,
  roundTripKm: 660,
  routeSlug: "azadrah" as const,
  activityPerPerson: 300_000,
};

describe("estimateBudget", () => {
  it("جمع بخش‌ها با کل برابر است", () => {
    const budget = estimateBudget(base);
    const sum =
      budget.lodging +
      budget.food +
      budget.transport +
      budget.activities +
      budget.misc;
    expect(budget.total).toBe(Math.round(sum / 10_000) * 10_000);
  });

  it("شب‌ها و نفرات را درست می‌شمارد", () => {
    const budget = estimateBudget(base);
    expect(budget.nights).toBe(2);
    expect(budget.travelers).toBe(4);
    expect(budget.rooms).toBe(2);
  });

  it("سطح راحت از اقتصادی گران‌تر است", () => {
    const economy = estimateBudget({ ...base, tier: "economy" });
    const comfort = estimateBudget({ ...base, tier: "comfort" });
    expect(comfort.total).toBeGreaterThan(economy.total);
  });

  it("عوارض فقط برای آزادراه اضافه می‌شود", () => {
    const azadrah = estimateBudget(base);
    const chalus = estimateBudget({ ...base, routeSlug: "chalus" });
    expect(azadrah.transport - chalus.transport).toBe(PRICING.tollRoundTrip);
  });

  it("بازهٔ هزینه حول عدد اصلی است", () => {
    const budget = estimateBudget(base);
    expect(budget.low).toBeLessThan(budget.total);
    expect(budget.high).toBeGreaterThan(budget.total);
  });
});

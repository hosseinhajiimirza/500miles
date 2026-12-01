import { describe, expect, it } from "vitest";
import { buildOverpassQuery, createToolRunner, distanceKm } from "./tools";
import { makeTravelConfig } from "./tests/helpers";

type Call = { url: string; init?: RequestInit };

function fakeFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const calls: Call[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    const payload = await handler(url, init);
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return { fn, calls };
}

const NOMINATIM = [
  {
    name: "رشت",
    display_name: "شهر رشت, گیلان, ایران",
    lat: "37.2808",
    lon: "49.5832",
    addresstype: "city",
  },
];

describe("distanceKm", () => {
  it("computes Tehran → Rasht approximately", () => {
    const value = distanceKm(
      { lat: 35.6892, lon: 51.389 },
      { lat: 37.2808, lon: 49.5832 },
    );
    expect(value).toBeGreaterThan(230);
    expect(value).toBeLessThan(260);
  });
});

describe("buildOverpassQuery", () => {
  it("builds a category-scoped around query", () => {
    const query = buildOverpassQuery("food", 37.28, 49.58, 3_000);
    expect(query).toContain("amenity");
    expect(query).toContain("around:3000,37.28000,49.58000");
    expect(query).toContain("out center");
  });
});

describe("travel tools", () => {
  it("geocodes Iranian places", async () => {
    const { fn, calls } = fakeFetch(() => NOMINATIM);
    const tools = createToolRunner(makeTravelConfig(), fn);

    const result = await tools.run("geocode_place", '{"query":"رشت"}');
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("رشت");
    expect(result.summary).toContain("lat=37.28080");
    expect(calls[0]?.url).toContain("nominatim.openstreetmap.org");
    expect(calls[0]?.url).toContain("countrycodes=ir");
  });

  it("returns a weather forecast", async () => {
    const { fn } = fakeFetch((url) => {
      if (url.includes("nominatim")) return NOMINATIM;
      return {
        daily: {
          time: ["2026-12-01"],
          weather_code: [61],
          temperature_2m_max: [13],
          temperature_2m_min: [9],
          precipitation_probability_max: [80],
          wind_speed_10m_max: [12],
        },
      };
    });
    const tools = createToolRunner(makeTravelConfig(), fn);

    const result = await tools.run("get_weather", '{"place":"رشت","days":1}');
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("باران");
    expect(result.summary).toContain("13/9");
  });

  it("plans a driving route", async () => {
    const { fn } = fakeFetch((url) => {
      if (url.includes("nominatim")) return NOMINATIM;
      return { routes: [{ distance: 329_303, duration: 15_560 }] };
    });
    const tools = createToolRunner(makeTravelConfig(), fn);

    const result = await tools.run(
      "plan_route",
      '{"origin":"تهران","destination":"رشت"}',
    );
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("329");
    expect(result.summary).toContain("کیلومتر");
    expect(result.summary).toContain("ساعت");
  });

  it("lists places from Overpass", async () => {
    const { fn } = fakeFetch((url) => {
      if (url.includes("nominatim")) return NOMINATIM;
      return {
        elements: [
          {
            type: "node",
            lat: 37.281,
            lon: 49.584,
            tags: { name: "کافه نمونه", cuisine: "coffee_shop" },
          },
        ],
      };
    });
    const tools = createToolRunner(makeTravelConfig(), fn);

    const result = await tools.run(
      "find_places",
      '{"place":"رشت","category":"food","radius_km":2}',
    );
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("کافه نمونه");
    expect(result.summary).toContain("OpenStreetMap");
  });

  it("degrades gracefully when a place is unknown", async () => {
    const { fn } = fakeFetch(() => []);
    const tools = createToolRunner(makeTravelConfig(), fn);

    const result = await tools.run("geocode_place", '{"query":"جای ناموجود"}');
    expect(result.ok).toBe(false);
    expect(result.summary).toContain("پیدا نشد");
  });

  it("only exposes web_search when Tavily is configured", async () => {
    const without = createToolRunner(makeTravelConfig(), fakeFetch(() => ({})).fn);
    expect(without.specs.map((spec) => spec.function.name)).not.toContain("web_search");

    const { fn } = fakeFetch(() => ({
      results: [{ title: "قیمت اقامتگاه", url: "https://example.com", content: "۱ میلیون" }],
    }));
    const withSearch = createToolRunner(
      makeTravelConfig({ tavilyApiKey: "tvly-test" }),
      fn,
    );
    expect(withSearch.specs.map((spec) => spec.function.name)).toContain("web_search");

    const result = await withSearch.run("web_search", '{"query":"قیمت اقامتگاه رشت"}');
    expect(result.ok).toBe(true);
    expect(result.summary).toContain("example.com");
  });

  it("rejects invalid tool arguments without throwing", async () => {
    const tools = createToolRunner(makeTravelConfig(), fakeFetch(() => ({})).fn);
    const result = await tools.run("get_weather", "{not json");
    expect(result.ok).toBe(false);
    expect(result.summary).toContain("JSON");
  });
});

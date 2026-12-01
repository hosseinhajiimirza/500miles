/**
 * Live-data tools for the travel assistant.
 *
 * Free, keyless sources where possible:
 *   - Nominatim (geocoding)
 *   - Open-Meteo (weather)
 *   - OSRM (driving routes)
 *   - Overpass / OpenStreetMap (places, restaurants, stays)
 * Optional: Tavily web search for prices/availability (`TAVILY_API_KEY`).
 *
 * Results are compact text for the model plus a Persian label for the UI.
 */

import type { ToolResult, ToolRunner, ToolSpec } from "./types";
import type { TravelConfig } from "./config";

type FetchLike = typeof fetch;
type Category = "attraction" | "food" | "stay" | "nature";

const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const OSRM_URL = "https://router.project-osrm.org/route/v1/driving";
const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const TAVILY_URL = "https://api.tavily.com/search";

const TOOL_LABELS: Record<string, string> = {
  geocode_place: "جست‌وجوی مکان",
  get_weather: "آب‌وهوا",
  plan_route: "مسیر و زمان رانندگی",
  find_places: "جست‌وجوی دیدنی، رستوران و اقامتگاه",
  web_search: "جست‌وجوی وب برای قیمت و دسترسی",
};

const CATEGORY_FILTERS: Record<Category, string[]> = {
  attraction: ['["tourism"~"^(attraction|viewpoint|museum|gallery|zoo|theme_park)$"]'],
  food: ['["amenity"~"^(restaurant|cafe|fast_food|ice_cream)$"]'],
  stay: ['["tourism"~"^(hotel|guest_house|apartment|chalet|hostel|motel|resort)$"]'],
  nature: [
    '["leisure"~"^(park|garden|nature_reserve)$"]',
    '["natural"~"^(peak|waterfall|spring|beach)$"]',
  ],
};

class ToolError extends Error {}

const WMO_FA: Record<number, string> = {
  0: "صاف",
  1: "عمدتاً صاف",
  2: "کمی ابری",
  3: "ابری",
  45: "مه",
  48: "مه یخ‌زده",
  51: "ریزباران سبک",
  53: "ریزباران",
  55: "ریزباران شدید",
  56: "ریزباران یخ‌زده",
  57: "ریزباران یخ‌زده شدید",
  61: "باران سبک",
  63: "باران",
  65: "باران شدید",
  66: "باران یخ‌زده",
  67: "باران یخ‌زده شدید",
  71: "برف سبک",
  73: "برف",
  75: "برف شدید",
  77: "دانه‌های برف",
  80: "رگبار سبک",
  81: "رگبار",
  82: "رگبار شدید",
  85: "رگبار برف",
  86: "رگبار برف شدید",
  95: "رعدوبرق",
  96: "رعدوبرق با تگرگ",
  99: "رعدوبرق شدید با تگرگ",
};

type CacheEntry = { value: unknown; expiresAt: number };

class Cache {
  private readonly entries = new Map<string, CacheEntry>();

  get<T>(key: string): T | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.value as T;
  }

  set(key: string, value: unknown, ttlMs: number): void {
    if (this.entries.size > 300) {
      for (const [entryKey, entry] of this.entries) {
        if (entry.expiresAt <= Date.now()) this.entries.delete(entryKey);
      }
    }
    this.entries.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** Haversine distance in kilometres. */
export function distanceKm(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLon = ((b.lon - a.lon) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** The exact Overpass QL used for a category; exported for tests. */
export function buildOverpassQuery(
  category: Category,
  lat: number,
  lon: number,
  radiusMeters: number,
): string {
  const filters = CATEGORY_FILTERS[category];
  const statements = filters
    .map((filter) => `nwr${filter}(around:${radiusMeters},${lat.toFixed(5)},${lon.toFixed(5)});`)
    .join("\n  ");
  return `[out:json][timeout:20];\n(\n  ${statements}\n);\nout center 40;`;
}

type Place = { name: string; lat: number; lon: number; tags: Record<string, unknown> };

function parseOverpass(payload: unknown): Place[] {
  if (!isRecord(payload) || !Array.isArray(payload.elements)) return [];
  const places: Place[] = [];
  for (const element of payload.elements) {
    if (!isRecord(element) || !isRecord(element.tags)) continue;
    const name = asString(element.tags.name || element.tags["name:fa"]).trim();
    if (!name) continue;
    const lat = asNumber(element.lat) ?? asNumber(isRecord(element.center) ? element.center.lat : null);
    const lon = asNumber(element.lon) ?? asNumber(isRecord(element.center) ? element.center.lon : null);
    if (lat === null || lon === null) continue;
    places.push({ name, lat, lon, tags: element.tags });
  }
  return places;
}

function placeLine(place: Place, origin: { lat: number; lon: number }): string {
  const tags = place.tags;
  const extras = [
    tags.cuisine ? `cuisine=${asString(tags.cuisine)}` : "",
    tags.stars ? `stars=${asString(tags.stars)}` : "",
    tags.opening_hours ? `hours=${asString(tags.opening_hours)}` : "",
    tags.website ? `site=${asString(tags.website)}` : "",
    tags.phone ? `tel=${asString(tags.phone)}` : "",
  ].filter(Boolean);
  return `${place.name} — ${distanceKm(origin, place).toFixed(1)}km — (${place.lat.toFixed(
    4,
  )},${place.lon.toFixed(4)})${extras.length ? ` [${extras.join(" | ")}]` : ""}`;
}

function weatherText(code: number): string {
  return WMO_FA[code] ?? `کد ${code}`;
}

function hoursMinutes(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h} ساعت و ${m} دقیقه` : `${m} دقیقه`;
}

export function createToolRunner(
  config: TravelConfig,
  fetchImpl: FetchLike = fetch,
): ToolRunner {
  const cache = new Cache();

  let lastNominatim = 0;
  let nominatimQueue: Promise<unknown> = Promise.resolve();

  async function fetchWithTimeout(
    url: string,
    init: RequestInit,
    timeoutMs: number,
    signal?: AbortSignal,
  ): Promise<Response> {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    return fetchImpl(url, {
      ...init,
      signal: combined,
      headers: {
        "user-agent": config.userAgent,
        accept: "application/json",
        ...init.headers,
      },
      cache: "no-store",
    });
  }

  async function readJson(response: Response): Promise<unknown> {
    if (!response.ok) {
      throw new ToolError(`سرویس بیرونی خطا داد (${response.status}).`);
    }
    return response.json().catch(() => {
      throw new ToolError("پاسخ سرویس بیرونی قابل خواندن نبود.");
    });
  }

  /** Nominatim asks for at most one request per second. */
  function scheduleNominatim<T>(task: () => Promise<T>): Promise<T> {
    const run = nominatimQueue.then(async () => {
      const wait = Math.max(0, 1_100 - (Date.now() - lastNominatim));
      if (wait > 0) await sleep(wait);
      lastNominatim = Date.now();
      return task();
    });
    nominatimQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function geocode(query: string, signal?: AbortSignal) {
    const trimmed = query.trim();
    if (!trimmed) throw new ToolError("نام مکان خالی است.");
    const key = `geo:${trimmed.toLowerCase()}`;
    const cached = cache.get<{
      name: string;
      display: string;
      lat: number;
      lon: number;
      type: string;
    }[]>(key);
    if (cached) return cached;

    const url = new URL(NOMINATIM_URL);
    url.searchParams.set("q", trimmed);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("limit", "3");
    url.searchParams.set("countrycodes", "ir");
    url.searchParams.set("accept-language", "fa");

    const payload = await scheduleNominatim(() =>
      fetchWithTimeout(url.toString(), { method: "GET" }, 12_000, signal).then(readJson),
    );

    if (!Array.isArray(payload)) throw new ToolError("پاسخ مکان‌یاب نامعتبر بود.");
    const results = payload.flatMap((item) => {
      if (!isRecord(item)) return [];
      const lat = asNumber(item.lat);
      const lon = asNumber(item.lon);
      if (lat === null || lon === null) return [];
      return [
        {
          name: asString(item.name) || asString(item.display_name),
          display: asString(item.display_name),
          lat,
          lon,
          type: asString(item.addresstype || item.type),
        },
      ];
    });
    if (results.length === 0) {
      throw new ToolError(`مکانی با نام «${trimmed}» در ایران پیدا نشد.`);
    }
    cache.set(key, results, 24 * 3_600_000);
    return results;
  }

  async function runTool(
    name: string,
    args: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<string> {
    switch (name) {
      case "geocode_place": {
        const query = asString(args.query).trim();
        const results = await geocode(query, signal);
        return [
          `مکان‌یابی «${query}»:`,
          ...results.map(
            (place, index) =>
              `${index + 1}. ${place.display} — lat=${place.lat.toFixed(5)}, lon=${place.lon.toFixed(
                5,
              )} (${place.type})`,
          ),
        ].join("\n");
      }

      case "get_weather": {
        const place = asString(args.place).trim();
        const requestedDays = Math.round(asNumber(args.days) ?? 5);
        const days = Math.min(16, Math.max(1, requestedDays));
        const [location] = await geocode(place, signal);
        if (!location) throw new ToolError("مکان پیدا نشد.");

        const key = `weather:${location.lat.toFixed(3)}:${location.lon.toFixed(3)}:${days}`;
        const cached = cache.get<string>(key);
        if (cached) return cached;

        const url = new URL(OPEN_METEO_URL);
        url.searchParams.set("latitude", String(location.lat));
        url.searchParams.set("longitude", String(location.lon));
        url.searchParams.set(
          "daily",
          "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max",
        );
        url.searchParams.set("timezone", "Asia/Tehran");
        url.searchParams.set("forecast_days", String(days));

        const payload = await fetchWithTimeout(
          url.toString(),
          { method: "GET" },
          12_000,
          signal,
        ).then(readJson);

        if (!isRecord(payload) || !isRecord(payload.daily)) {
          throw new ToolError("پاسخ سرویس آب‌وهوا نامعتبر بود.");
        }
        const daily = payload.daily;
        const times = Array.isArray(daily.time) ? daily.time : [];
        const codes = Array.isArray(daily.weather_code) ? daily.weather_code : [];
        const maxes = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max : [];
        const mins = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min : [];
        const rains = Array.isArray(daily.precipitation_probability_max)
          ? daily.precipitation_probability_max
          : [];
        const winds = Array.isArray(daily.wind_speed_10m_max) ? daily.wind_speed_10m_max : [];

        const lines = times.slice(0, days).map((time, index) => {
          const code = Math.round(asNumber(codes[index]) ?? -1);
          return `- ${asString(time)}: ${weatherText(code)}، دما ${asNumber(maxes[index]) ?? "?"}/${
            asNumber(mins[index]) ?? "?"
          }°C، بارش ${asNumber(rains[index]) ?? "?"}٪، باد ${asNumber(winds[index]) ?? "?"} km/h`;
        });

        const summary = `هوای ${location.name} (${days} روز آینده، منطقهٔ زمانی تهران):\n${lines.join(
          "\n",
        )}`;
        cache.set(key, summary, 30 * 60_000);
        return summary;
      }

      case "plan_route": {
        const originQuery = asString(args.origin).trim();
        const destinationQuery = asString(args.destination).trim();
        const [origin] = await geocode(originQuery, signal);
        const [destination] = await geocode(destinationQuery, signal);
        if (!origin || !destination) throw new ToolError("مبدأ یا مقصد پیدا نشد.");

        const key = `route:${origin.lat.toFixed(3)},${origin.lon.toFixed(
          3
        )}:${destination.lat.toFixed(3)},${destination.lon.toFixed(3)}`;
        const cached = cache.get<string>(key);
        if (cached) return cached;

        const url = `${OSRM_URL}/${origin.lon.toFixed(5)},${origin.lat.toFixed(
          5,
        )};${destination.lon.toFixed(5)},${destination.lat.toFixed(
          5,
        )}?overview=false&alternatives=true`;
        const payload = await fetchWithTimeout(url, { method: "GET" }, 15_000, signal).then(
          readJson,
        );

        if (!isRecord(payload) || !Array.isArray(payload.routes) || payload.routes.length === 0) {
          throw new ToolError("مسیریابی خودرویی برای این مبدأ و مقصد پیدا نشد.");
        }
        const routes = payload.routes
          .flatMap((route) => {
            if (!isRecord(route)) return [];
            const distance = asNumber(route.distance);
            const duration = asNumber(route.duration);
            if (distance === null || duration === null) return [];
            return [{ distance, duration }];
          })
          .slice(0, 3);

        const summary = [
          `مسیر رانندگی ${origin.name} → ${destination.name} (OSRM، بدون ترافیک لحظه‌ای):`,
          ...routes.map(
            (route, index) =>
              `${index + 1}. ${(route.distance / 1000).toFixed(0)} کیلومتر، ${hoursMinutes(
                route.duration / 60,
              )}`,
          ),
        ].join("\n");
        cache.set(key, summary, 60 * 60_000);
        return summary;
      }

      case "find_places": {
        const place = asString(args.place).trim();
        const rawCategory = asString(args.category).trim();
        const category: Category = (["attraction", "food", "stay", "nature"] as Category[]).includes(
          rawCategory as Category,
        )
          ? (rawCategory as Category)
          : "attraction";
        const radiusKm = Math.min(30, Math.max(0.3, asNumber(args.radius_km) ?? 4));
        const limit = Math.min(20, Math.max(1, Math.round(asNumber(args.limit) ?? 8)));

        const [location] = await geocode(place, signal);
        if (!location) throw new ToolError("مکان پیدا نشد.");

        const key = `places:${category}:${location.lat.toFixed(
          3,
        )},${location.lon.toFixed(3)}:${radiusKm}`;
        const cached = cache.get<string>(key);
        if (cached) return cached;

        const failureKey = `fail:places:${category}:${location.lat.toFixed(
          2,
        )},${location.lon.toFixed(2)}`;
        const cachedFailure = cache.get<string>(failureKey);
        if (cachedFailure) throw new ToolError(cachedFailure);

        const query = buildOverpassQuery(
          category,
          location.lat,
          location.lon,
          Math.round(radiusKm * 1000),
        );

        // Query the mirrors in parallel and take the first usable answer.
        // Sequential retries used to cost up to 60s per tool call on a bad
        // network, which made the whole agent loop time out.
        const attempts = OVERPASS_MIRRORS.map(async (mirror) => {
          const response = await fetchWithTimeout(
            mirror,
            {
              method: "POST",
              headers: { "content-type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({ data: query }).toString(),
            },
            9_000,
            signal,
          );
          const payload = await readJson(response);
          const parsed = parseOverpass(payload);
          if (parsed.length === 0) throw new ToolError("پاسخی از این میرور نرسید.");
          return parsed;
        });

        let places: Place[] = [];
        try {
          places = await Promise.any(attempts);
        } catch (error) {
          const message =
            error instanceof AggregateError
              ? error.errors
                  .map((item) => (item instanceof Error ? item.message : String(item)))
                  .join(" | ")
              : error instanceof Error
                ? error.message
                : "خطای نامشخص";
          const summary = `جست‌وجوی مکان‌ها ناموفق بود (${message.slice(0, 160)}).`;
          cache.set(failureKey, summary, 60_000);
          throw new ToolError(summary);
        }

        const seenNames = new Set<string>();
        const unique = places
          .filter((candidate) => {
            const name = candidate.name.trim();
            if (seenNames.has(name)) return false;
            seenNames.add(name);
            return true;
          })
          .sort((a, b) => distanceKm(location, a) - distanceKm(location, b))
          .slice(0, limit);

        const categoryFa =
          category === "food"
            ? "رستوران/کافه"
            : category === "stay"
              ? "اقامتگاه"
              : category === "nature"
                ? "طبیعت‌گردی"
                : "جاذبه";
        const summary = [
          `${categoryFa} نزدیک ${location.name} (شعاع ${radiusKm} کیلومتر، دادهٔ OpenStreetMap، بدون قیمت زنده):`,
          ...unique.map((place, index) => `${index + 1}. ${placeLine(place, location)}`),
        ].join("\n");
        cache.set(key, summary, 15 * 60_000);
        return summary;
      }

      case "web_search": {
        if (!config.tavilyApiKey) {
          throw new ToolError(
            "جست‌وجوی وب پیکربندی نشده است؛ قیمت‌ها و دسترسی لحظه‌ای را نمی‌توان تأیید کرد.",
          );
        }
        const query = asString(args.query).trim();
        if (!query) throw new ToolError("عبارت جست‌وجو خالی است.");

        const key = `web:${query.toLowerCase()}`;
        const cached = cache.get<string>(key);
        if (cached) return cached;

        const response = await fetchWithTimeout(
          TAVILY_URL,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${config.tavilyApiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              query,
              search_depth: "basic",
              max_results: 5,
              include_answer: false,
            }),
          },
          15_000,
          signal,
        );
        const payload = await readJson(response);
        const results =
          isRecord(payload) && Array.isArray(payload.results) ? payload.results : [];
        if (results.length === 0) throw new ToolError("نتیجهٔ وب پیدا نشد.");

        const summary = [
          `نتایج وب برای «${query}» (به تاریخ و منبع توجه کن):`,
          ...results.slice(0, 5).flatMap((item, index) => {
            if (!isRecord(item)) return [];
            const title = asString(item.title) || "بدون عنوان";
            const url = asString(item.url);
            const content = asString(item.content).replace(/\s+/g, " ").slice(0, 260);
            return [`${index + 1}. ${title} — ${url}\n   ${content}`];
          }),
        ].join("\n");
        cache.set(key, summary, 20 * 60_000);
        return summary;
      }

      default:
        throw new ToolError(`ابزار ناشناخته: ${name}`);
    }
  }

  const specs: ToolSpec[] = [
    {
      type: "function",
      function: {
        name: "geocode_place",
        description:
          "Resolve an Iranian place name (city, village, landmark) to coordinates. Use before routes or local searches when unsure.",
        parameters: {
          type: "object",
          properties: { query: { type: "string", description: "Place name in Persian or English" } },
          required: ["query"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "get_weather",
        description:
          "Live weather forecast (up to 16 days) for an Iranian place. Always use for weather or trip-date questions.",
        parameters: {
          type: "object",
          properties: {
            place: { type: "string" },
            days: { type: "integer", minimum: 1, maximum: 16 },
          },
          required: ["place"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "plan_route",
        description:
          "Driving distance and duration between two Iranian places using live OSRM routing. Use for road-trip and time questions.",
        parameters: {
          type: "object",
          properties: { origin: { type: "string" }, destination: { type: "string" } },
          required: ["origin", "destination"],
          additionalProperties: false,
        },
      },
    },
    {
      type: "function",
      function: {
        name: "find_places",
        description:
          "Find nearby attractions, restaurants/cafes, stays (hotels, guest houses, chalets) or nature spots from OpenStreetMap. No live prices.",
        parameters: {
          type: "object",
          properties: {
            place: { type: "string" },
            category: {
              type: "string",
              enum: ["attraction", "food", "stay", "nature"],
            },
            radius_km: { type: "number", minimum: 0.3, maximum: 30 },
            limit: { type: "integer", minimum: 1, maximum: 20 },
          },
          required: ["place", "category"],
          additionalProperties: false,
        },
      },
    },
    ...(config.tavilyApiKey
      ? [
          {
            type: "function" as const,
            function: {
              name: "web_search",
              description:
                "Search the live web for current prices, hotel availability, events or recent conditions. Prefer official sources and include dates.",
              parameters: {
                type: "object",
                properties: { query: { type: "string" } },
                required: ["query"],
                additionalProperties: false,
              },
            },
          },
        ]
      : []),
  ];

  return {
    specs,
    label: (name) => TOOL_LABELS[name] ?? name,
    async run(name, rawArguments, signal): Promise<ToolResult> {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      let args: Record<string, unknown>;
      try {
        const parsed = JSON.parse(rawArguments || "{}") as unknown;
        args = isRecord(parsed) ? parsed : {};
      } catch {
        return { ok: false, summary: "آرگومان‌های ابزار JSON معتبر نبود." };
      }

      try {
        // Hard cap per tool call so a slow public API cannot stall the agent.
        const cap = AbortSignal.timeout(25_000);
        const combined = signal ? AbortSignal.any([signal, cap]) : cap;
        const summary = await runTool(name, args, combined);
        return { ok: true, summary };
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") throw error;
        return {
          ok: false,
          summary:
            error instanceof ToolError
              ? error.message
              : "دریافت دادهٔ زنده ناموفق بود؛ بدون تأیید منبع، عدد یا قیمت نساز.",
        };
      }
    },
  };
}

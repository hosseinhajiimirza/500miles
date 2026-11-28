import puppeteer from "puppeteer-core";
import { mkdirSync } from "node:fs";

const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = "docs/screens";

mkdirSync(OUT, { recursive: true });

const scenarios = [
  {
    name: "home-mobile",
    path: "/",
    width: 390,
    height: 844,
    fullPage: false,
  },
  {
    name: "plan-mobile",
    path: "/plan?to=rasht&days=3&month=2&tier=mid&party=family",
    width: 390,
    height: 900,
    fullPage: false,
  },
  {
    name: "destinations-mobile",
    path: "/destinations",
    width: 390,
    height: 900,
    fullPage: false,
  },
  {
    name: "home-desktop",
    path: "/",
    width: 1440,
    height: 1000,
    fullPage: false,
  },
  {
    name: "plan-desktop",
    path: "/plan?to=rasht&days=3&month=2&tier=mid&party=family",
    width: 1440,
    height: 1100,
    fullPage: false,
  },
  {
    name: "destination-desktop",
    path: "/destinations/rasht",
    width: 1440,
    height: 1100,
    fullPage: false,
  },
  {
    name: "routes-desktop",
    path: "/routes",
    width: 1440,
    height: 1000,
    fullPage: false,
  },
  {
    name: "budget-desktop",
    path: "/budget",
    width: 1440,
    height: 1000,
    fullPage: false,
  },
];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--no-first-run", "--no-default-browser-check", "--hide-scrollbars"],
});

const results = [];

for (const s of scenarios) {
  const page = await browser.newPage();
  const errors = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("pageerror", (e) => errors.push(e.message));

  await page.setViewport({
    width: s.width,
    height: s.height,
    deviceScaleFactor: 2,
  });
  await page.goto(BASE + s.path, { waitUntil: "networkidle0" });
  await page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent =
      "*,*::before,*::after{animation:none!important;transition:none!important}";
    document.head.appendChild(style);
  });
  await new Promise((r) => setTimeout(r, 350));

  const metrics = await page.evaluate(() => ({
    vw: window.innerWidth,
    scrollW: document.documentElement.scrollWidth,
    scrollH: document.documentElement.scrollHeight,
    h1: document.querySelector("h1")?.textContent?.trim(),
  }));

  await page.screenshot({
    path: `${OUT}/${s.name}.png`,
    fullPage: s.fullPage,
  });
  results.push({ name: s.name, ...metrics, errors });
  await page.close();
}

await browser.close();

for (const r of results) {
  const overflow = r.scrollW > r.vw ? ` OVERFLOW +${r.scrollW - r.vw}px` : "";
  console.log(`${r.name}: ${r.vw}px, h=${r.scrollH}px${overflow}`);
  if (r.errors.length) console.log("  errors:", r.errors.slice(0, 3));
}

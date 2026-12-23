#!/usr/bin/env node
// The basemap must really draw. MapLibre 6 under webpack failed to find its tile worker:
// overlays rendered, the map behind them was blank, and every other check passed.
// Usage: node scripts/test-basemap.mjs [base-url]   (WAIT_S=90 on a slow connection)
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
let failed = false;

await Promise.all(["/", "/lopburi"].map(async (path) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  let vectorTiles = 0;
  let workerError = false;
  page.on("response", (r) => {
    if (r.ok() && /protobuf|mapbox-vector-tile/.test(r.headers()["content-type"] ?? "")) vectorTiles += 1;
  });
  page.on("console", (m) => {
    if (/Worker failed to load/.test(m.text())) workerError = true;
  });
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const until = Date.now() + Number(process.env.WAIT_S ?? 25) * 1000;
  while (vectorTiles === 0 && Date.now() < until) await page.waitForTimeout(500);
  await page.waitForTimeout(2_000);
  const ok = vectorTiles > 0 && !workerError;
  console.log(`${ok ? "PASS" : "FAIL"} ${path} vector tiles=${vectorTiles} workerError=${workerError}`);
  failed ||= !ok;
}));
// browser.close() can hang on the map's GPU process, and exiting ends the browser anyway.
process.exit(failed ? 1 : 0);

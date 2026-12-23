#!/usr/bin/env node
// When /api/operations/dashboard fails, the operations column must say so, not shimmer forever.
// Usage: node scripts/test-ops-unavailable.mjs [url] [screenshot-dir]
import { chromium } from "playwright";

const url = process.argv[2] ?? "http://127.0.0.1:3000/";
const shots = process.argv[3];
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
let failed = false;

for (const [width, height] of [[1440, 900], [390, 844]]) {
  const page = await browser.newPage({ viewport: { width, height } });
  let hits = 0;
  await page.route("**/api/operations/dashboard*", (route) => {
    hits += 1;
    return route.fulfill({ status: 500, headers: { "access-control-allow-origin": "*" }, body: "" });
  });
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  let ok = true;
  try {
    // The request only fires after hydration; clicking earlier is a no-op.
    await page.waitForRequest("**/api/operations/dashboard*", { timeout: 45_000 });
    if (width < 1280) await page.getByRole("button", { name: "Brief", exact: true }).click({ timeout: 30_000 });
    await page.locator("aside", { hasText: "Daily brief" }).getByText("No record from Operations feed right now.").locator("visible=true").first().waitFor({ timeout: 45_000 });
  } catch {
    ok = false;
  }
  if (hits === 0) ok = false; // a page that never asked proves nothing
  if (shots) await page.screenshot({ path: `${shots}/ops-${new URL(url).hostname}-${width}.png` });
  console.log(`${ok ? "PASS" : "FAIL"} ${width}x${height} operations requests=${hits}`);
  failed ||= !ok;
  await page.close();
}
// browser.close() can hang on the map's GPU process, and exiting ends the browser anyway.
process.exit(failed ? 1 : 0);

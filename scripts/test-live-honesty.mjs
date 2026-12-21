// The wall is read as fact. When every upstream is dead, live mode must return
// nothing: no aircraft, ships, AQI, waves, flood gauges, arrivals or news.
// Runs the real route code with fetch cut off. Run: node scripts/test-live-honesty.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

for (const key of ["DATABASE_URL", "AVIATION_STACK_KEY", "MARINETRAFFIC_API_URL", "AISHUB_API_URL"]) delete process.env[key];
globalThis.fetch = async () => { throw new Error("offline"); };
console.error = () => {};
console.warn = () => {};

const entry = `
export { GET as flights } from "./src/app/api/flights/route";
export { GET as airQuality } from "./src/app/api/air-quality/route";
export { GET as waterways } from "./src/app/api/waterways/route";
export { GET as marine } from "./src/app/api/marine-conditions/route";
export { GET as trend } from "./src/app/api/governor/trend/route";
export { GET as fires } from "./src/app/api/fires/route";
export { GET as movements } from "./src/app/api/movements/route";
export { loadFlightArrivals } from "./src/lib/airport-arrivals";
export { loadMaritimeSecurity } from "./src/lib/war-room-integrations";
export { loadThailandIncidents, loadThailandEconomics } from "./src/lib/thailand-monitor";
export { loadIntelligencePackages } from "./src/lib/intelligence";
export { openMeteoMarineModule } from "./src/modules/environmental/open-meteo-marine";
export { toStations, statusFromSituation } from "./src/modules/thailand/thai-flood-stations";
export { getAllModules } from "./src/modules/registry";
`;
const dir = mkdtempSync(join(process.cwd(), "node_modules/.live-honesty-"));
try {
  await build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: "ts" },
    bundle: true, platform: "node", format: "esm", packages: "external",
    alias: { "next/server": "next/server.js" },
    outfile: join(dir, "m.mjs"), loader: { ".geojson": "json" }, logLevel: "error",
  });
  const m = await import(join(dir, "m.mjs"));
  const req = (path) => {
    const url = new URL(`http://localhost${path}`);
    return Object.assign(new Request(url), { nextUrl: url });
  };
  const json = async (res) => (await res).json();

  assert.deepEqual(await json(m.flights(req("/"))), [], "no aircraft");
  assert.deepEqual(await json(m.airQuality(req("/"))), [], "no AQI");
  assert.deepEqual(await json(m.fires(req("/"))), [], "no fires");
  assert.deepEqual(await json(m.movements(req("/"))), [], "no movements");
  const water = await json(m.waterways(req("/")));
  assert.deepEqual([water.status, water.stations], ["unavailable", []], "no flood gauges");
  assert.equal((await m.marine(req("/"))).status, 503, "no beach reading");
  const trend = await json(m.trend(req("/?range=30d")));
  assert.deepEqual([trend.source, trend.dataPoints, trend.currentPct], ["unavailable", [], null], "no trend line");

  const arrivals = await m.loadFlightArrivals({ scenario: "live" });
  assert.deepEqual([arrivals.source, arrivals.arrivals], ["unavailable", []], "no arrivals board");
  const drill = await m.loadFlightArrivals({ scenario: "tourism-surge-weekend" });
  assert.ok(drill.arrivals.length > 0 && drill.mode === "modeled", "drills still run, labelled modelled");

  const ships = await m.loadMaritimeSecurity({ scenario: "live" });
  assert.deepEqual([ships.mode, ships.vessels], ["degraded", []], "no ships");
  assert.deepEqual(await m.loadThailandIncidents(), [], "no incidents");
  assert.deepEqual(await m.openMeteoMarineModule.fetchData(), [], "no waves");

  // Every registered module either fails or comes back empty. None improvises.
  const modules = m.getAllModules();
  const results = await Promise.allSettled(modules.map((mod) => mod.fetchData()));
  const inventing = modules.filter((mod, i) => {
    const r = results[i];
    return r.status === "fulfilled" && (Array.isArray(r.value) ? r.value.length > 0 : r.value != null);
  });
  assert.deepEqual(inventing.map((mod) => mod.id), [], "modules inventing data while offline");

  // A null reading is a gap, and a rain gauge is not a water level.
  const at = { tele_station_lat: 7.8, tele_station_long: 98.3, id: 1, min_bank: null };
  assert.deepEqual(m.toStations([{ station: at, waterlevel_msl: null }], []), []);
  const [level] = m.toStations([{ station: at, waterlevel_msl: "0.01", situation_level: 3 }], []);
  assert.deepEqual([level.status, level.bankLevel, level.trend], ["normal", null, null]);
  const [rain] = m.toStations([], [{ station: at, rain_24h: 71.5 }]);
  assert.deepEqual([rain.waterLevel, rain.capacity, rain.status], [null, null, "watch"]);
  assert.equal(m.statusFromSituation(5), "critical");
  assert.ok(modules.length > 15, "registry loaded");
  console.log(`live-honesty: all checks passed (${modules.length} modules)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
process.exit(0);

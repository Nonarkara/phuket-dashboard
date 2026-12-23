// The wall is read as fact. When every upstream is dead, live mode must return
// nothing: no aircraft, ships, AQI, waves, flood gauges, arrivals or news.
// Runs the real route code with fetch cut off. Run: node scripts/test-live-honesty.mjs
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

for (const key of ["DATABASE_URL", "TMD_UID", "TMD_UKEY", "AVIATION_STACK_KEY", "MARINETRAFFIC_API_URL", "AISHUB_API_URL"]) delete process.env[key];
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
export { loadFlightArrivals, fromBoard, boardReach } from "./src/lib/airport-arrivals";
export { loadLopburiSocial } from "./src/lib/lopburi/social";
export { GET as nextDay } from "./src/app/api/next-24h/route";
export { phuketPoint, mayCallUnl } from "./src/lib/unl";
export { loadMaritimeSecurity } from "./src/lib/war-room-integrations";
export { loadThailandIncidents, loadThailandEconomics } from "./src/lib/thailand-monitor";
export { loadIntelligencePackages } from "./src/lib/intelligence";
export { openMeteoMarineModule } from "./src/modules/environmental/open-meteo-marine";
export { toStations, statusFromSituation } from "./src/modules/thailand/thai-flood-stations";
export { GET as environment } from "./src/app/api/environment/route";
export { GET as conflictTrends } from "./src/app/api/conflict-trends/route";
export { GET as trends } from "./src/app/api/trends/route";
export { GET as status } from "./src/app/api/status/route";
export { loadPublicCameraFeed } from "./src/lib/public-cameras";
export { loadOperationalWeather } from "./src/lib/weather-ops";
export { loadOperationsDashboard } from "./src/lib/operations-dashboard";
export { buildGovernorBrief, corridorPosture } from "./src/lib/governor";
export { PRESS_TOPICS } from "./src/lib/press-topics";
export { parseLiveBuses } from "./src/lib/pksb-live";
export { andamanSide, loadTmdWarnings } from "./src/lib/tmd-warnings";
export { loadLopburiFlood } from "./src/lib/lopburi/flood";
export { invalidateCache, cached } from "./src/lib/cache";
export { openMeteo } from "./src/lib/open-meteo";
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

  assert.equal(arrivals.coversMinutes, null, "a dead board covers nothing");

  // The board has no passenger count, and an old board reaches nowhere.
  const row = { flight: "SQ736", callsign: "SIA736", airline: "SQ", from: "SIN", scheduled: "2026-12-22T12:00:00Z", expected: "2026-12-22T12:20:00Z", landed: false, cancelled: false, aircraft: "A359" };
  const landing = m.fromBoard(row);
  assert.deepEqual([landing.origin, landing.scheduledTime, landing.estimatedTime, landing.status, landing.paxEstimate], ["Singapore", "19:00", "19:20", "delayed", null]);
  assert.equal(m.boardReach([row], Date.parse("2026-12-22T11:30:00Z")), 50);
  assert.equal(m.boardReach([row], Date.parse("2026-12-22T13:00:00Z")), 0);
  assert.equal(m.boardReach([], Date.now()), 0);

  const nextDay = await json(m.nextDay());
  assert.equal(nextDay.hours.length, 24);
  assert.ok(nextDay.hours.every((h) => h.waveM === null && h.windKph === null && h.rainMm === null), "no forecast is not a calm forecast");

  const lopburiNews = await m.loadLopburiSocial(null);
  assert.deepEqual([lopburiNews.source, lopburiNews.mentions], ["unavailable", []], "no Lopburi stories");

  // Paid routing: Phuket only, and it stops at the hourly ceiling.
  assert.deepEqual(m.phuketPoint({ lat: 7.88812, lng: 98.39841 }), { lat: 7.888, lng: 98.398 });
  assert.equal(m.phuketPoint({ lat: 13.75, lng: 100.5 }), null);
  assert.equal(m.phuketPoint({ lat: "7.9", lng: 98.4 }), null);
  assert.equal(m.phuketPoint(null), null);
  assert.equal(m.mayCallUnl(240), true);
  assert.equal(m.mayCallUnl(1), false);

  // Off Cloudflare the async form starts wrangler inside the server and breaks its connections.
  for (const file of ["src/lib/ingest.ts", "src/lib/unl.ts"]) {
    assert.doesNotMatch(readFileSync(file, "utf8"), /getCloudflareContext\(\{/, file);
  }

  // Two people asking at once share one request, and a failure is not remembered as an answer.
  let runs = 0;
  const slow = () => m.cached("test:shared", 60, async () => { runs += 1; await new Promise((r) => setTimeout(r, 20)); return runs; });
  assert.deepEqual(await Promise.all([slow(), slow()]), [1, 1]);
  await assert.rejects(m.cached("test:fails", 60, async () => { throw new Error("down"); }));
  assert.equal(await m.cached("test:fails", 60, async () => "back"), "back");

  const ships = await m.loadMaritimeSecurity({ scenario: "live" });
  assert.deepEqual([ships.mode, ships.vessels], ["degraded", []], "no ships");
  assert.deepEqual(await m.loadThailandIncidents(), [], "no incidents");
  assert.deepEqual(await m.openMeteoMarineModule.fetchData(), [], "no waves");

  // A dead feed is unknown. It is never good news.
  const cities = await json(m.environment(req("/")));
  assert.ok(cities.every((c) => c.temperature === null && c.aqi === null), "no city weather");
  const trends = await json(m.conflictTrends(req("/")));
  assert.deepEqual([trends.provincialData.current, trends.fatalities.data], [[], []], "no trend counts");
  assert.deepEqual((await json(m.trends(req("/")))).keywords, [], "no search terms");
  assert.equal("signal_strength" in (await json(m.status(req("/")))), false, "no made-up signal strength");

  const cams = await m.loadPublicCameraFeed();
  assert.equal(cams.verifiedLiveCount, 0, "no live cameras");
  assert.ok(cams.cameras.every((c) => c.operationalState !== "live" && !c.freshness.isFresh), "no camera called live");

  const weather = await m.loadOperationalWeather({ scenario: "live" });
  assert.deepEqual(
    [weather.mode, weather.status, weather.freshness.isFresh, weather.rainfallMm, weather.condition],
    ["degraded", "watch", false, null, "No weather reading"],
  );

  const ops = await m.loadOperationsDashboard({ scenario: "live" });
  assert.deepEqual([ops.trafficFriction.status, ops.trafficFriction.metrics[0].value], ["watch", "n/a"], "roads unknown");
  assert.equal(ops.trafficFriction.sourceSummary.mode, "degraded");
  const opsText = JSON.stringify(ops);
  for (const claim of ["enough slack to absorb", "No confirmed road incidents", "No road incidents", "below the watch level", "Operationally stable"])
    assert.ok(!opsText.includes(claim), `operations must not say "${claim}" with no feeds`);

  const brief = await m.buildGovernorBrief({ scenario: "live" });
  assert.equal(brief.posture.label, "Not enough live data");
  assert.ok(brief.topConcerns.every((c) => c.status !== "stable"), "no calm concern without a reading");
  assert.ok(!JSON.stringify(brief).includes("stable envelope"), "no calm corridor without a reading");

  const flood = await m.loadLopburiFlood(null);
  assert.deepEqual([flood.source, flood.dam, flood.stations, flood.summary.basinPosture], ["unavailable", null, [], "unknown"]);
  assert.ok((await m.loadLopburiFlood("red-monsoon-day")).dam.storagePct > 0, "Lopburi drill still runs");

  // Calm readings never add up to an alarm.
  const calm = Array.from({ length: 20 }, () => ({ status: "stable", weight: 18 }));
  assert.equal(m.corridorPosture(calm, calm), "stable");
  assert.equal(m.corridorPosture([...calm, { status: "watch", weight: 10 }]), "watch");
  assert.equal(m.corridorPosture([{ status: "intervene", weight: 10 }]), "intervene");
  assert.equal(m.corridorPosture([], Array(5).fill({ status: "watch" })), "watch");

  const at = { tele_station_lat: 7.8, tele_station_long: 98.3, id: 1, min_bank: null };

  // Lopburi reads ThaiWater's scale the same way: 2 is low water, 3 normal, 4 high.
  const gauge = (id, situation_level) => ({
    situation_level, waterlevel_msl: 129.8, storage_percent: 20.6, station: { ...at, id, min_bank: 133.6 },
  });
  const dead = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (!String(url).includes("waterlevel_load")) throw new Error("offline");
    return Response.json({ waterlevel_data: { data: [gauge(1, 2), gauge(2, 3), gauge(3, 4)] } });
  };
  m.invalidateCache("lopburi-flood-live");
  const gauges = await m.loadLopburiFlood(null);
  globalThis.fetch = dead;
  assert.deepEqual(gauges.stations.map((s) => s.status).sort(), ["normal", "normal", "warning"]);
  assert.equal(m.toStations([], [{ station: at, rain_24h: 17 }])[0].capacity, null);
  assert.deepEqual([gauges.stations[0].capacityPct, gauges.summary.basinPosture], [21, "elevated"]);

  // A bus is where it was seen in the last ten minutes. A parked one's old position is not on the map.
  const seen = (id, minutesAgo, speedKph, routeId) => ({ id, plate: id, lat: 7.9, lng: 98.3, speedKph, routeId, updatedAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() });
  const fleet = m.parseLiveBuses({ status: "live", vehicles: [
    seen("a", 1, 30, null), seen("b", 1, 0, "dragon-line"), seen("c", 1, 0, null), seen("d", 11, 30, null), { id: "e" }, null,
  ] });
  assert.deepEqual(fleet.map((bus) => [bus.id, bus.status]), [["a", "moving"], ["b", "dwelling"], ["c", "unknown"]]);
  assert.equal(m.parseLiveBuses({ status: "upstream_error", vehicles: [] }), null, "a silent tracker is not zero buses");
  assert.equal(m.parseLiveBuses({ status: "live", vehicles: [seen("a", 180, 30, null)] }), null, "a frozen tracker is not zero buses");

  // Every danger said about our sea is heard; the same danger said about the Gulf alone is not ours.
  const missed = [];
  for (const [ours, gulf, monsoon, dangers] of [
    [["ทะเลอันดามัน", "ทะเลอันดามันตอนบน", "ภูเก็ต", "จังหวัดพังงาและกระบี่"], "อ่าวไทย", "มรสุมกำลังแรงพัดปกคลุม", [
      "มีคลื่นสูง 2-4 เมตร", "มีคลื่นสูงมากกว่า 3 เมตร", "คลื่นลมมีกำลังแรง", "ทำให้คลื่นลมมีกำลังค่อนข้างแรง",
      "เรือเล็กควรงดออกจากฝั่ง", "ขอให้เรือเล็กงดออกจากฝั่ง", "ห้ามเรือเล็กออกจากฝั่ง", "ขอให้ชาวเรืองดการเดินเรือ", "มีพายุไซโคลน", "อาจเกิดสึนามิ"]],
    [["the Andaman Sea", "the upper Andaman Sea", "Phuket", "Phang Nga and Krabi"], "the Gulf", "The strong monsoon prevails over ", [
      "waves 3-4 meters high", "waves above 3 m", "rough seas are expected", "small boats keep ashore", "small boats should stay ashore",
      "small boats should not leave port", "small boats should not go out to sea", "a cyclone is approaching", "strong winds and waves"]],
  ]) {
    const thai = gulf === "อ่าวไทย";
    for (const danger of dangers) {
      for (const place of ours) for (const text of thai
        ? [`บริเวณ${place} ${danger}`, `${danger}บริเวณ${place}`, `${monsoon}${place} ประเทศไทย และอ่าวไทย ${danger}`, `${monsoon}${place}และภาคใต้ ${danger}`, `${monsoon}อ่าวไทย ประเทศไทย และ${place} ${danger}`, `${danger}บริเวณอ่าวไทย ภาคใต้ และ${place}`]
        : [`In ${place}, ${danger}.`, `${danger} in ${place}.`, `${monsoon}${place}, Thailand and the Gulf. ${danger}.`, `${monsoon}the Gulf, Thailand and ${place}. ${danger}.`, `${danger} in the Gulf, the South, and ${place}.`]
      ) if (m.andamanSide(text).sea === "stable") missed.push(text);
      const theirs = thai ? `บริเวณอ่าวไทย ${danger}` : `In the Gulf, ${danger}.`;
      if (m.andamanSide(theirs).sea !== "stable") missed.push(`not ours: ${theirs}`);
    }
  }
  assert.deepEqual(missed, []);

  // A word inside another word is not a topic.
  for (const [topic, yes, no] of [
    ["weather", ["Rain floods Patong", "Heavy rainfall", "ฝนตกหนัก", "หมอกฝน"], ["Scottish fitness trainer in coma", "Train to Phuket", "Brainstorming", "ฝึกฝน"]],
    ["marine", ["Tour boat crew held", "Ferries stop", "Rough sea", "Speedboat capsizes off Phuket", "เรือนักท่องเที่ยวล่มที่ภูเก็ต", "เรือน้ำมันอับปาง", "เรือนำเที่ยวล่ม", "เรือจม", "ขึ้นเรือ", "คลื่นทะเล"], ["Chelsea fans", "ทะเลาะกัน", "เรือนจำภูเก็ต", "โจมตี", "จมูก", "บ้านเรือนเสียหาย"]],
  ]) {
    for (const text of yes) assert.ok(m.PRESS_TOPICS[topic].test(text), text);
    for (const text of no) assert.ok(!m.PRESS_TOPICS[topic].test(text), text);
  }

  // Half a reading is not calm: waves answer, wind and everything else is silent.
  const clock = Date.now;
  Date.now = () => clock() + 120_000; // past the one-minute memory of a failure
  globalThis.fetch = async (url) => {
    if (!String(url).includes("marine-api.open-meteo.com")) throw new Error("offline");
    return Response.json({ current: { wave_height: 0.4, swell_wave_height: 0.3 } });
  };
  const half = await m.buildGovernorBrief({ scenario: "live" });
  globalThis.fetch = dead;
  Date.now = clock;
  assert.equal(half.posture.label, "Not enough live data");
  const sea = half.topConcerns.filter((c) => ["monsoon-risk", "marine-route-status"].includes(c.id));
  assert.deepEqual(sea.map((c) => [c.status, /n\/a/.test(c.metricValue)]), [["watch", true], ["watch", true]]);
  assert.match(sea[0].summary, /No wind reading/);
  assert.ok(half.corridorPriorities.every((c) => !c.summary.includes("elevated")), "a missing reading is not pressure");
  assert.ok(half.corridorPriorities.every((c) => c.status !== "stable" || !/coast|pier|corridor/i.test(c.whyNow)));

  // An alarm names the reading that raised it: a gust is not a rough sea.
  Date.now = () => clock() + 3_600_000; // past every cache
  globalThis.fetch = async (url) => {
    if (!/api\.open-meteo\.com\/v1\/forecast/.test(String(url)) || String(url).includes("marine-api")) throw new Error("offline");
    return Response.json({ current: { wind_speed_10m: 14, wind_gusts_10m: 40.3, precipitation: 0 } });
  };
  const gusty = await m.buildGovernorBrief({ scenario: "live" });
  globalThis.fetch = dead;
  Date.now = clock;
  const alarm = gusty.topConcerns.find((c) => c.id === "monsoon-risk");
  assert.equal(alarm.status, "intervene");
  assert.match(alarm.summary, /^Gusts of 40 km\/h at .+ No wave reading\.$/);

  // Weather office notices: [text, sea, land]. The first is the real notice of 23 December 2026.
  for (const [text, sea, land] of [
    ["อากาศหนาวเย็นบริเวณประเทศไทยตอนบน และคลื่นลมแรงบริเวณอ่าวไทย (มีผลกระทบจนถึงวันที่ 24 ธันวาคม 2569)", "stable", "stable"],
    ["คลื่นลมแรงบริเวณอ่าวไทยและทะเลอันดามัน", "intervene", "stable"],
    ["คลื่นลมบริเวณทะเลอันดามันมีกำลังแรง", "intervene", "stable"],
    ["ภูเก็ต พังงา กระบี่ คลื่นสูง 3 เมตร เรือเล็กควรงดออกจากฝั่ง", "intervene", "stable"],
    ["ทะเลอันดามันมีคลื่นสูงประมาณ 1 เมตร", "stable", "stable"],
    ["อ่าวไทยมีคลื่นสูง 2-3 เมตร เรือเล็กควรงดออกจากฝั่ง ส่วนทะเลอันดามันมีคลื่นสูงประมาณ 1 เมตร", "stable", "stable"],
    ["ฝนตกหนักถึงหนักมากบริเวณภาคใต้ฝั่งตะวันออก", "stable", "stable"],
    ["ฝนตกหนักบริเวณภาคใต้ฝั่งตะวันตก", "stable", "watch"],
    ["Scattered rain in Phuket and along the Andaman coast through Friday", "stable", "stable"],
    ["Small boats in the Gulf should stay ashore. Andaman waves about 1 meter.", "stable", "stable"],
    ["Wind waves in the Andaman Sea about 2-3 meters", "intervene", "stable"],
    ["Waves in the Andaman Sea 1.5 m.", "watch", "stable"],
    ["Strong monsoon over the Andaman Sea. Small boats should stay ashore.", "intervene", "stable"],
    ["Heavy rain in Phuket. Flooding near the airport road, says this report.", "stable", "watch"],
    ["Flash flood warning for Phuket", "stable", "intervene"],
    ["ทะเลอันดามันตอนบนมีคลื่นสูง 2-4 เมตร ขอให้เรือเล็กงดออกจากฝั่ง", "intervene", "stable"],
    ["Waves 3-4 meters high are likely in the upper Andaman Sea. All small boats keep ashore.", "intervene", "stable"],
    ["ขอให้ชาวเรือบริเวณทะเลอันดามันงดการเดินเรือ", "intervene", "stable"],
    ["จังหวัดระนอง ตรัง และสตูล มีคลื่นสูง 3 เมตร เรือเล็กควรงดออกจากฝั่ง", "intervene", "stable"],
    ["Typhoon over the South China Sea is moving toward Vietnam. It has no direct effect on Thailand.", "stable", "stable"],
    ["ภาคใต้มีฝนฟ้าคะนองบางแห่ง พายุไต้ฝุ่นบริเวณทะเลจีนใต้จะเคลื่อนขึ้นฝั่งประเทศเวียดนาม", "stable", "stable"],
    ["Earthquake in the Andaman Sea. No tsunami threat to Thailand.", "stable", "stable"],
    ["เกิดแผ่นดินไหวบริเวณทะเลอันดามัน ไม่มีผลกระทบทำให้เกิดสึนามิ", "stable", "stable"],
    ["เกิดสึนามิบริเวณทะเลอันดามัน", "intervene", "intervene"],
    ["มรสุมตะวันตกเฉียงใต้กำลังแรงพัดปกคลุมทะเลอันดามัน ประเทศไทย และอ่าวไทย ทำให้คลื่นลมมีกำลังแรง โดยมีคลื่นสูง 3-4 เมตร เรือเล็กควรงดออกจากฝั่ง", "intervene", "stable"],
    ["มรสุมตะวันตกเฉียงใต้พัดปกคลุมทะเลอันดามัน ประเทศไทย และอ่าวไทยทำให้คลื่นลมมีกำลังแรง", "intervene", "stable"],
    ["The strong southwest monsoon prevails over the Andaman Sea, Thailand and the Gulf. Waves 3-4 meters high.", "intervene", "stable"],
    ["มรสุมพัดปกคลุมทะเลอันดามัน ประเทศไทย และอ่าวไทย ทำให้คลื่นลมบริเวณอ่าวไทยมีกำลังแรง", "watch", "stable"],
    ["คลื่นลมแรงบริเวณอ่าวไทย ภาคใต้ และทะเลอันดามัน", "intervene", "stable"],
    ["Waves 3 meters high in the lower Gulf, the upper Gulf, and the Andaman Sea.", "intervene", "stable"],
    ["ฝนตกหนักถึงหนักมากบริเวณภาคกลาง ภาคตะวันออก และภาคใต้ฝั่งตะวันตก", "stable", "intervene"],
    ["ฝนตกหนักถึงหนักมาก บริเวณจังหวัดจันทบุรี ตราด ระนอง และพังงา", "stable", "intervene"],
    ["Waves in the Andaman Sea will be strengthening, 2-3 meters high.", "intervene", "stable"],
    ["Small boats in the lower Gulf keep ashore. The northeast monsoon prevails over the Gulf, the South and the Andaman Sea.", "watch", "stable"],
    ["เรือเล็กบริเวณอ่าวไทยควรงดออกจากฝั่ง ทะเลอันดามัน คลื่นสูงประมาณ 1 เมตร", "stable", "stable"],
    ["A depression over the lower Andaman Sea is likely to intensify into a cyclonic storm and move toward Myanmar.", "intervene", "intervene"],
    ["Over the Andaman Sea and the Gulf, winds will strengthen, with seas 2-4 meters high.", "intervene", "stable"],
    ["คลื่นลมแรงบริเวณอ่าวไทย ทะเลอันดามันปกติ", "stable", "stable"],
    ["ลมแรงและคลื่นสูง 3 เมตรในอ่าวไทย ตั้งแต่จังหวัดสุราษฎร์ธานีลงไป ฝั่งอันดามันปกติ", "stable", "stable"],
    ["พายุไต้ฝุ่นบริเวณทะเลฟิลิปปินส์ ไม่ส่งผลกระทบต่อภาคใต้และทะเลอันดามัน", "stable", "stable"],
    ["ภูเก็ต พังงา และกระบี่ มีเมฆบางส่วน ฝนเล็กน้อยบางแห่ง ทะเลมีคลื่นสูงต่ำกว่า 1 เมตร", "stable", "stable"],
    ["ฝนตกหนักถึงหนักมากบริเวณประเทศไทย", "stable", "watch"],
    ["ฝนตกหนักถึงหนักมากทั่วทุกภาคของประเทศไทย", "stable", "watch"],
    ["Very heavy rain and flash floods across Thailand.", "stable", "watch"],
    ["Very heavy rain in upper Thailand.", "stable", "stable"],
    ["Rough seas in the Gulf of Thailand.", "stable", "stable"],
    ["Tsunami warning issued. The Andaman coast will be affected.", "intervene", "intervene"],
    ["คลื่นลมแรง เรือเล็กควรงดออกจากฝั่ง จังหวัดที่ได้รับผลกระทบ ได้แก่ ระนอง พังงา ภูเก็ต", "intervene", "stable"],
    ["น้ำท่วมฉับพลัน จังหวัดที่จะได้รับผลกระทบ ภูเก็ต พังงา", "stable", "intervene"],
    ["ทะเลอันดามันมีคลื่นสูงกว่าปกติ", "watch", "stable"],
    ["Waves in the Andaman Sea are higher than normal.", "watch", "stable"],
    ["Rough seas, above normal, in the Andaman Sea.", "intervene", "stable"],
    ["Rough seas in the Gulf. The Andaman coast will not be affected.", "stable", "stable"],
    ["Waves in the Gulf 3 meters high, while waves in the Andaman Sea are about 1 meter.", "stable", "stable"],
    ["ห้ามเรือเล็กออกจากฝั่งบริเวณภูเก็ต", "intervene", "stable"],
    ["Small boats in the Andaman Sea should not go out to sea", "intervene", "stable"],
    ["Small boats off Phuket should not go out to sea during the storm.", "intervene", "stable"],
    ["Tsunami warning for the Andaman coast", "intervene", "intervene"],
    ["ประเทศไทยตอนบนมีอากาศหนาว สำหรับคลื่นลมบริเวณอ่าวไทยตอนล่างมีกำลังค่อนข้างแรง โดยมีคลื่นสูง 2-3 เมตร บริเวณที่มีฝนฟ้าคะนองคลื่นสูงมากกว่า 3 เมตร เนื่องจากมรสุมตะวันออกเฉียงเหนือกำลังค่อนข้างแรงพัดปกคลุมอ่าวไทยและภาคใต้ ชาวเรือบริเวณอ่าวไทยและทะเลอันดามัน ควรตรวจสอบเส้นทางและเดินเรือด้วยความระมัดระวัง ส่วนเรือเล็กบริเวณอ่าวไทยตอนล่างควรงดออกจากฝั่ง สำหรับประชาชนที่อาศัยบริเวณภาคใต้ฝั่งอ่าวไทยตอนล่างควรระวังอันตรายจากคลื่นที่ซัดเข้าหาฝั่ง", "watch", "stable"],
    ["The rather strong northeast monsoon prevails over the Gulf and the South. The rather strong wind force the waves in the lower Gulf up to be 2-3 meters high and above 3 meters high in thundershowers. All ships in the lower Gulf and the Andaman Sea should proceed with caution and keep off thundershowers, small boats in the lower Gulf keep ashore.", "watch", "stable"],
    ["อ่าวไทยมีคลื่นสูง 2-3 เมตร และทะเลอันดามันมีคลื่นสูงประมาณ 1 เมตร", "stable", "stable"],
    ["ภาคใต้มีฝนตกหนัก คลื่นลมบริเวณอ่าวไทยมีกำลังแรง", "stable", "watch"],
    ["คลื่นลมบริเวณทะเลอันดามันจะไม่แรง", "stable", "stable"],
    ["เรือเล็กบริเวณทะเลอันดามันห้ามออกจากฝั่ง", "intervene", "stable"],
    ["Small boats in the Andaman Sea should not leave port.", "intervene", "stable"],
    ["คลื่นสูง 2 - 4 ม. บริเวณทะเลอันดามัน", "intervene", "stable"],
    ["Tropical storm in the Andaman Sea moves toward Phuket.", "intervene", "intervene"],
    ["พายุไซโคลนบริเวณทะเลอันดามันจะเคลื่อนขึ้นฝั่ง", "intervene", "intervene"],
  ]) assert.deepEqual({ text, ...m.andamanSide(text) }, { text, sea, land });

  const thaiTime = (ms) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 19).replace("T", " ");
  const withNotice = async (title, hours, { issuedHoursAgo = 2, wind = true, sea = true } = {}) => {
    const now = clock() + hours * 3_600_000;
    Date.now = () => now;
    const issued = now - issuedHoursAgo * 3_600_000;
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.includes("marine-api") && sea) return Response.json({ current: { wave_height: 0.4 } });
      if (u.includes("api.open-meteo") && wind) return Response.json({ current: { wind_speed_10m: 8, wind_gusts_10m: 12 } });
      if (u.includes("data.tmd.go.th")) return new Response(
        `<status>200 OK</status><Warning><AnnounceDate>${thaiTime(issued)}</AnnounceDate><EffectEndDate>${thaiTime(issued + 12 * 3_600_000)}</EffectEndDate><TitleThai>Notice</TitleThai><DescriptionThai>${[...title].map((c) => `&#x${c.codePointAt(0).toString(16)};`).join("")}</DescriptionThai></Warning>`,
      );
      throw new Error("offline");
    };
    const brief = await m.buildGovernorBrief({ scenario: "live" });
    globalThis.fetch = dead;
    Date.now = clock;
    return Object.fromEntries(brief.topConcerns.map((c) => [c.id, c]));
  };
  const danger = "คลื่นลมแรงบริเวณทะเลอันดามัน";
  const storm = await withNotice(danger, 3);
  assert.equal(storm["monsoon-risk"].status, "intervene");
  assert.match(storm["marine-route-status"].metricValue, /^6 of 6 areas raised/);
  assert.equal((await withNotice(danger, 6, { wind: false, sea: false }))["monsoon-risk"].status, "intervene", "a warning stands without readings");
  const old = await withNotice(danger, 9, { issuedHoursAgo: 4 * 365 * 24 });
  assert.equal(old["monsoon-risk"].status, "stable", "a storm from 2022 is not today's warning");
  const gulf = await withNotice("คลื่นลมแรงบริเวณอ่าวไทย", 12);
  assert.equal(gulf["marine-route-status"].status, "stable");
  assert.match(gulf["monsoon-risk"].metricValue, /warnings 0$/, "the office answered, so none means none");
  assert.doesNotMatch(JSON.stringify(gulf), /busiest|busier/i, "no crowd count, no crowd claim");
  const noWind = await withNotice("-", 15, { wind: false });
  assert.match(noWind["marine-route-status"].metricValue, /^0 of 6 areas raised, 6 not reporting/);
  m.invalidateCache("tmd-warnings");

  // One request per reading, however many panels ask, and a failure is retried later.
  const offline = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return Response.json({ ok: 1 }); };
  await Promise.all([m.openMeteo("https://x.test/a"), m.openMeteo("https://x.test/a")]);
  await m.openMeteo("https://x.test/a");
  assert.equal(calls, 1, "Open-Meteo is called once per 15 minutes");
  globalThis.fetch = offline;

  // Every registered module either fails or comes back empty. None improvises.
  const modules = m.getAllModules();
  const results = await Promise.allSettled(modules.map((mod) => mod.fetchData()));
  const inventing = modules.filter((mod, i) => {
    const r = results[i];
    return r.status === "fulfilled" && (Array.isArray(r.value) ? r.value.length > 0 : r.value != null);
  });
  assert.deepEqual(inventing.map((mod) => mod.id), [], "modules inventing data while offline");

  // A null reading is a gap, and a rain gauge is not a water level.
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

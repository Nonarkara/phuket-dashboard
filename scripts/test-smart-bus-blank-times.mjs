// A run that skips the first stop has a null first time in the real timetable
// (rawai-to-airport.json, trips 1 and 2). That must never crash the bus engine,
// and no bus may be placed for a start time the timetable does not give.
// Usage: node scripts/test-smart-bus-blank-times.mjs
import assert from "node:assert/strict";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const root = join(import.meta.dirname, "..");
const { departures } = JSON.parse(
  readFileSync(join(root, "src/data/timetables/rawai-to-airport.json"), "utf8"),
);
const blank = departures.filter((d) => d.times[0] === null);
assert.ok(blank.length > 0, "timetable no longer has a blank first stop; this test proves nothing");

const outfile = join(root, `node_modules/.cache/smart-bus-engine-test-${process.pid}.mjs`);
try {
  buildSync({
    entryPoints: [join(root, "src/lib/smart-bus-engine.ts")],
    outfile, bundle: true, platform: "node", format: "esm",
  });
  process.chdir(root); // the engine reads public/data from the working directory
  const { calculateSmartBusPositions, firstStopDepartures } = await import(pathToFileURL(outfile));

  // Exactly the times the timetable prints: none dropped, none made up.
  const printed = departures.filter((d) => d.times[0] !== null).map((d) => d.times[0]);
  assert.deepEqual(
    firstStopDepartures(departures).map((m) =>
      `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`),
    printed,
  );
  console.log(`PASS ${printed.length} printed departures kept, ${blank.length} blank ones left out`);

  // Northbound buses the timetable puts on the road at a given minute.
  const onRoad = (min) => departures.filter(({ times: [t] }) => {
    if (t === null) return false;
    const [h, m] = t.split(":").map(Number);
    const age = min - (h * 60 + m);
    return age >= -1 && age <= 111;
  }).length;

  for (const clock of ["09:00", "14:00", "18:00"]) {
    const [h, m] = clock.split(":").map(Number);
    const buses = calculateSmartBusPositions(new Date(`2026-12-13T${clock}:00+07:00`));
    const northbound = buses.filter((b) => b.id.startsWith("smartbus-rawai-airport-nb-"));
    const expected = onRoad(h * 60 + m);
    assert.ok(expected > 0, `no scheduled northbound bus at ${clock}`);
    assert.equal(northbound.length, expected, `northbound buses at ${clock}`);
    for (const b of buses) {
      assert.ok([b.lat, b.lng, b.heading, b.speedKph].every(Number.isFinite), `bad number in ${b.id}`);
    }
    console.log(`PASS ${clock}: ${buses.length} buses, ${northbound.length} northbound`);
  }
} finally {
  rmSync(outfile, { force: true });
}

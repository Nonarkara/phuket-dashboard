import { NextResponse } from "next/server";
import { cached } from "../../../lib/cache";
import type { FlightData } from "../../../types/dashboard";

/**
 * Aircraft within about 250 km of Phuket, from two open networks of volunteer receivers.
 * Neither needs a key, so a wall left on all day cannot use up an allowance.
 *
 * OpenSky hears more here but gives 400 anonymous credits a day, and a box of 25 square
 * degrees costs one: every 4 minutes is 360. adsb.lol hears less but can be asked every
 * minute, so it refreshes whichever aircraft both of them hear.
 */
const OPENSKY_URL =
  "https://opensky-network.org/api/states/all?lamin=5.45&lomin=95.85&lamax=10.45&lomax=100.85";
const ADSB_URL = "https://api.adsb.lol/v2/lat/7.95/lon/98.35/dist/250";

const iso = (ms: number) => new Date(ms).toISOString();

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${new URL(url).host} ${res.status}`);
  return (await res.json()) as T;
}

type OpenSkyState = Array<string | number | boolean | null>;

async function loadOpenSky(): Promise<FlightData[]> {
  const { states } = await getJson<{ states: OpenSkyState[] | null }>(OPENSKY_URL);
  return (states ?? [])
    .filter((s) => typeof s[5] === "number" && typeof s[6] === "number" && s[8] === false)
    .map((s) => ({
      icao24: String(s[0]),
      callsign: String(s[1] ?? "").trim(),
      longitude: Number(s[5]),
      latitude: Number(s[6]),
      altitude: Number(s[7] ?? 0),
      velocity: Number(s[9] ?? 0) * 3.6,
      heading: Number(s[10] ?? 0),
      origin_country: String(s[2] ?? ""),
      on_ground: false,
      seen_at: iso(Number(s[3] ?? s[4]) * 1000),
    }));
}

interface AdsbAircraft {
  hex: string;
  flight?: string;
  t?: string;
  alt_baro?: number | "ground";
  gs?: number;
  track?: number;
  lat?: number;
  lon?: number;
  seen_pos?: number;
}

async function loadAdsb(): Promise<FlightData[]> {
  const { ac, now } = await getJson<{ ac: AdsbAircraft[]; now: number }>(ADSB_URL);
  return (ac ?? [])
    .filter((a) => typeof a.lat === "number" && typeof a.lon === "number" && typeof a.alt_baro === "number")
    .map((a) => ({
      icao24: a.hex,
      callsign: (a.flight ?? "").trim(),
      longitude: a.lon as number,
      latitude: a.lat as number,
      altitude: (a.alt_baro as number) * 0.3048,
      velocity: (a.gs ?? 0) * 1.852,
      heading: a.track ?? 0,
      origin_country: "",
      on_ground: false,
      aircraft_icao: a.t,
      seen_at: iso(now - (a.seen_pos ?? 0) * 1000),
    }));
}

/** A failure is remembered for a minute, so a dead network is not asked on every request. */
const orNothing = (load: () => Promise<FlightData[]>) => () =>
  load().catch((error) => {
    console.error("Aircraft feed:", error instanceof Error ? error.message : error);
    return [] as FlightData[];
  });

export async function GET() {
  const [openSky, adsb] = await Promise.all([
    cached("aircraft:opensky", 240, orNothing(loadOpenSky)),
    cached("aircraft:adsb", 60, orNothing(loadAdsb)),
  ]);

  const newest = new Map<string, FlightData>();
  for (const flight of [...openSky, ...adsb]) {
    const known = newest.get(flight.icao24);
    if (!known || (flight.seen_at ?? "") > (known.seen_at ?? "")) newest.set(flight.icao24, flight);
  }
  return NextResponse.json([...newest.values()]);
}

/**
 * UNL Global Isochrone Proxy — reachability polygons.
 *
 * Returns a polygon showing all locations reachable within X minutes from
 * an origin point. The governor's "what can a bus/ambulance/citizen reach
 * in 15/30/60 minutes?" question, answered with real GrabMaps road data.
 *
 * Request body: { lat, lng, mode?: 'car'|'pedestrian' }. Always 15, 30 and 60 minutes.
 * Response:     { isochrones: [{ minutes, geometry: GeoJSON }, ...] }
 */
import { NextRequest, NextResponse } from "next/server";
import { mayCallUnl, phuketPoint, unlCached, visitorMayCall } from "../../../../lib/unl";

const UNL_BASE = "https://api.unl.global/v1";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Inline geohash encoder (same as route.ts — single-purpose, no dep)
const BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz";
function geohashEncode(lat: number, lon: number, precision = 9): string {
  let minLat = -90,  maxLat = 90;
  let minLon = -180, maxLon = 180;
  let hash = "";
  let bits = 0, bit = 0, even = true;
  while (hash.length < precision) {
    if (even) {
      const mid = (minLon + maxLon) / 2;
      if (lon >= mid) { bits = (bits << 1) | 1; minLon = mid; }
      else            { bits = (bits << 1);     maxLon = mid; }
    } else {
      const mid = (minLat + maxLat) / 2;
      if (lat >= mid) { bits = (bits << 1) | 1; minLat = mid; }
      else            { bits = (bits << 1);     maxLat = mid; }
    }
    even = !even;
    if (++bit === 5) { hash += BASE32[bits]; bits = 0; bit = 0; }
  }
  return hash;
}

interface IsochroneRequest {
  lat: number;
  lng: number;
  mode?: "car" | "pedestrian";
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.UNL_API_KEY;
  const vpmId  = process.env.UNL_VPM_ID;

  if (!apiKey || !vpmId) {
    return NextResponse.json(
      { error: "Routing is not set up on this server" },
      { status: 503 },
    );
  }

  let body: IsochroneRequest;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const point = phuketPoint(body);
  if (!point) {
    return NextResponse.json({ error: "Pick a point in Phuket" }, { status: 400 });
  }
  if (!(await visitorMayCall(req))) {
    return NextResponse.json({ error: "Too many requests. Try again in a minute." }, { status: 429 });
  }

  const minutes = [15, 30, 60];
  const mode = body.mode === "pedestrian" ? "pedestrian" : "car";
  const origin = {
    type: "geohash" as const,
    geohash: geohashEncode(point.lat, point.lng, 9),
  };

  // Fetch all bands in parallel.
  // UNL schema (confirmed 2026-05-20): /v1/routing/isoline
  //   { origin: {type,geohash}, range: {type:'time', value:<seconds>}, transportMode }
  // Returns { isoline: { type:'Feature', geometry: {type:'Polygon', coordinates: [...]}}}
  const load = () => Promise.all(
    minutes.map(async (m): Promise<{ minutes: number; geometry?: unknown; error?: string }> => {
      try {
        const r = await fetch(`${UNL_BASE}/routing/isoline`, {
          method: "POST",
          headers: {
            "x-unl-api-key": apiKey,
            "x-unl-vpm-id":  vpmId,
            "Content-Type":  "application/json",
          },
          body: JSON.stringify({
            origin,
            range: { type: "time", value: m * 60 },
            transportMode: mode,
          }),
          signal: AbortSignal.timeout(20_000),
        });
        if (!r.ok) {
          console.error("UNL isoline", r.status);
          return { minutes: m, error: "no answer" };
        }
        const data = await r.json();
        // Normalise: return { minutes, geometry } so the client can render directly
        return {
          minutes: m,
          geometry: data?.isoline?.geometry ?? null,
        };
      } catch {
        return { minutes: m, error: "no answer" };
      }
    }),
  );

  let results: Awaited<ReturnType<typeof load>>;
  try {
    results = await unlCached(`iso:${origin.geohash}:${mode}`, async () => {
      if (!mayCallUnl(minutes.length)) throw new Error("hourly limit");
      const bands = await load();
      if (!bands.some((band) => band.geometry)) throw new Error("no answer"); // never cache a failure
      return bands;
    });
  } catch {
    return NextResponse.json({ error: "The routing service is not answering" }, { status: 503 });
  }

  return NextResponse.json({
    origin: { ...point, geohash: origin.geohash },
    mode,
    minutes,
    isochrones: results,
    provider: "UNL Global (GrabMaps SE Asia)",
    _ts: Date.now(),
  });
}

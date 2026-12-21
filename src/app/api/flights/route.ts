import { NextResponse } from "next/server";
import { cached } from "../../../lib/cache";
import type { FlightData } from "../../../types/dashboard";

const AIRLABS_KEY = process.env.AIRLABS_API_KEY ?? "";
// SE Asia bbox: SW(1°N,92°E) → NE(21.5°N,108°E)
const AIRLABS_URL = `https://airlabs.co/api/v9/flights?api_key=${AIRLABS_KEY}&bbox=1.0,92.0,21.5,108.0`;

// ponytail: free tier = 1000 calls/month — 90s cache ≈ 960 calls/day (upgrade key for tighter refresh)
const CACHE_TTL = 90;

interface AirlabsFlight {
  hex?: string;
  flag?: string;
  lat?: number;
  lng?: number;
  alt?: number;
  dir?: number;
  speed?: number;
  flight_iata?: string;
  flight_icao?: string;
  airline_iata?: string;
  aircraft_icao?: string;
  dep_iata?: string;
  arr_iata?: string;
  status?: string;
}

async function loadFlights(): Promise<FlightData[]> {
  if (!AIRLABS_KEY) return [];

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(AIRLABS_URL, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (!res.ok) return [];

    const payload = (await res.json()) as { response?: AirlabsFlight[] };
    const raw = payload.response ?? [];

    const flights: FlightData[] = raw
      .filter((f) => f.lat != null && f.lng != null && f.status === "en-route")
      .map((f) => ({
        icao24: f.hex ?? "",
        callsign: f.flight_iata ?? f.flight_icao ?? f.hex ?? "",
        longitude: f.lng ?? 0,
        latitude: f.lat ?? 0,
        altitude: f.alt ?? 0,
        velocity: f.speed ?? 0,
        heading: f.dir ?? 0,
        origin_country: f.flag ?? "",
        on_ground: false,
        flight_iata: f.flight_iata,
        airline_iata: f.airline_iata,
        aircraft_icao: f.aircraft_icao,
        dep_iata: f.dep_iata,
        arr_iata: f.arr_iata,
        flight_status: f.status,
      }));

    return flights;
  } catch {
    return [];
  }
}

export async function GET() {
  const flights = await cached("regional-flights:airlabs", CACHE_TTL, loadFlights);
  return NextResponse.json(flights);
}

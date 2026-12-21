/**
 * Phuket Marine Conditions — Open-Meteo Marine API
 * Wave height, swell, ocean current and a wave band (green/yellow/red) off Patong.
 * The band comes from a wave model. It is not the lifeguard flag on the beach.
 * Update cadence: every 6-12h. No auth required.
 */
import { NextResponse } from "next/server";

const MARINE_URL =
  "https://marine-api.open-meteo.com/v1/marine" +
  "?latitude=7.895&longitude=98.29" +
  "&hourly=wave_height,swell_wave_height,ocean_current_velocity,wave_direction,wave_period" +
  "&wind_speed_unit=ms&timezone=UTC&forecast_days=3";

export type BeachFlag = "green" | "yellow" | "red";

export interface MarineConditions {
  waveHeightM: number;
  swellHeightM: number;
  currentVelocityMs: number;
  waveDirectionDeg: number;
  wavePeriodSec: number;
  beachFlag: BeachFlag;
  beachFlagReason: string;
  forecastHourly: Array<{
    time: string;
    waveHeight: number;
    swellHeight: number;
    currentVelocity: number;
  }>;
  observedAt: string;
  source: "Open-Meteo Marine";
}

function calcFlag(wave: number, swell: number): { flag: BeachFlag; reason: string } {
  if (wave > 2 || swell > 1.5) return { flag: "red",    reason: `${wave.toFixed(1)}m waves in the model, high` };
  if (wave > 1 || swell > 0.5)  return { flag: "yellow", reason: `${wave.toFixed(1)}m waves in the model` };
  return                                  { flag: "green",  reason: `${wave.toFixed(1)}m waves in the model, low` };
}

export const dynamic = "force-dynamic";

// Simple in-memory cache — 30-minute TTL avoids rate-limiting
let _cache: { data: MarineConditions; ts: number } | null = null;
const CACHE_TTL_MS = 30 * 60 * 1000;

/** The last reading while it is under six hours old (it carries its own observedAt), else nothing. */
function lastKnownOrUnavailable() {
  if (_cache && Date.now() - _cache.ts < 6 * 60 * 60 * 1000) return NextResponse.json(_cache.data);
  return NextResponse.json({ ok: false, reason: "upstream_unavailable" }, { status: 503 });
}

export async function GET() {
  if (_cache && Date.now() - _cache.ts < CACHE_TTL_MS) {
    return NextResponse.json(_cache.data);
  }
  try {
    const res = await fetch(MARINE_URL, {
      signal: AbortSignal.timeout(9_000),
      headers: { Accept: "application/json" },
      // Next.js fetch cache: 30min ISR
      next: { revalidate: 1800 },
    });
    if (!res.ok) return lastKnownOrUnavailable();

    const raw = await res.json() as {
      hourly: {
        time: string[];
        wave_height: number[];
        swell_wave_height: number[];
        ocean_current_velocity: number[];
        wave_direction: number[];
        wave_period: number[];
      };
    };

    const h = raw.hourly;
    // timezone=UTC, so times read "2026-12-21T09:00". Compare in UTC, not Bangkok.
    const idx = h.time.indexOf(`${new Date().toISOString().slice(0, 13)}:00`);
    const wave = h.wave_height[idx];
    const swell = h.swell_wave_height[idx] ?? 0;
    // No reading is not a flat sea: never raise a flag from a missing number.
    if (typeof wave !== "number") return lastKnownOrUnavailable();
    const { flag, reason } = calcFlag(wave, swell);

    const response: MarineConditions = {
      waveHeightM:      Math.round(wave * 10) / 10,
      swellHeightM:     Math.round(swell * 10) / 10,
      currentVelocityMs: Math.round((h.ocean_current_velocity[idx] ?? 0) * 100) / 100,
      waveDirectionDeg:  Math.round(h.wave_direction[idx] ?? 0),
      wavePeriodSec:     Math.round((h.wave_period[idx] ?? 0) * 10) / 10,
      beachFlag:         flag,
      beachFlagReason:   reason,
      forecastHourly: h.time.slice(idx, idx + 24).map((t, i) => ({
        time:            t,
        waveHeight:      Math.round((h.wave_height[idx + i] ?? 0) * 10) / 10,
        swellHeight:     Math.round((h.swell_wave_height[idx + i] ?? 0) * 10) / 10,
        currentVelocity: Math.round((h.ocean_current_velocity[idx + i] ?? 0) * 100) / 100,
      })),
      observedAt: `${h.time[idx]}:00Z`,
      source: "Open-Meteo Marine",
    };

    _cache = { data: response, ts: Date.now() };
    return NextResponse.json(response);
  } catch {
    return lastKnownOrUnavailable();
  }
}

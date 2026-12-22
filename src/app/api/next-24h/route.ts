import { NextResponse } from "next/server";
import { openMeteo } from "../../../lib/open-meteo";
import type { NextDayResponse } from "../../../types/feeds";

/** Hour by hour for the next day: waves off Patong, wind and rain at the airport. */
const MARINE =
  "https://marine-api.open-meteo.com/v1/marine?latitude=7.895&longitude=98.29&hourly=wave_height&timezone=GMT&forecast_days=3";
const WEATHER =
  "https://api.open-meteo.com/v1/forecast?latitude=8.1132&longitude=98.3069&hourly=precipitation,wind_speed_10m&timezone=GMT&forecast_days=3";

interface Hourly<K extends string> {
  hourly?: { time: string[] } & Partial<Record<K, Array<number | null>>>;
}

export const dynamic = "force-dynamic";

export async function GET() {
  const [marine, weather] = await Promise.all([
    openMeteo<Hourly<"wave_height">>(MARINE),
    openMeteo<Hourly<"precipitation" | "wind_speed_10m">>(WEATHER),
  ]);

  // Matched on the hour itself, so one source running late cannot shift the other.
  const at = (time: string[] | undefined, values: Array<number | null> | undefined, hour: string) => {
    const value = values?.[time?.indexOf(hour) ?? -1];
    return typeof value === "number" ? value : null;
  };
  const start = Math.floor(Date.now() / 3_600_000) * 3_600_000;
  const hours = Array.from({ length: 24 }, (_, i) => {
    const time = new Date(start + i * 3_600_000).toISOString();
    const hour = time.slice(0, 16);
    return {
      time,
      waveM: at(marine?.hourly?.time, marine?.hourly?.wave_height, hour),
      windKph: at(weather?.hourly?.time, weather?.hourly?.wind_speed_10m, hour),
      rainMm: at(weather?.hourly?.time, weather?.hourly?.precipitation, hour),
    };
  });

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    hours,
    source: "Open-Meteo forecast",
  } satisfies NextDayResponse);
}

import { NextResponse } from "next/server";
import { openMeteo } from "../../../lib/open-meteo";

const MONITOR_LOCATIONS: {
  location: string;
  code: string;
  lat: number;
  lon: number;
}[] = [
  { location: "Phuket", code: "HKT", lat: 7.8804, lon: 98.3923 },
  { location: "Phang Nga", code: "PNA", lat: 8.4501, lon: 98.5311 },
  { location: "Krabi", code: "KBI", lat: 8.0863, lon: 98.9126 },
  { location: "Ranong", code: "RNG", lat: 9.9626, lon: 98.6388 },
  { location: "Surat Thani", code: "SNI", lat: 9.1397, lon: 99.3331 },
  { location: "Trang", code: "TRG", lat: 7.5594, lon: 99.6114 },
  { location: "Bangkok", code: "BKK", lat: 13.7563, lon: 100.5018 },
  { location: "Singapore", code: "SGP", lat: 1.3521, lon: 103.8198 },
];

/** A city with no reading keeps null. Nothing is filled in. */
export async function GET() {
  const cities = await Promise.all(
    MONITOR_LOCATIONS.map(async ({ code, location, lat, lon }) => {
      const [weather, air] = await Promise.all([
        openMeteo<{ current_weather?: { temperature?: number } }>(
          `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true`,
        ),
        openMeteo<{ current?: { us_aqi?: number } }>(
          `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`,
        ),
      ]);
      return {
        code,
        location,
        temperature: weather?.current_weather?.temperature ?? null,
        aqi: air?.current?.us_aqi ?? null,
      };
    }),
  );
  return NextResponse.json(cities);
}

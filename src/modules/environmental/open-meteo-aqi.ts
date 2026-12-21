import { selfUrl } from "../../lib/self-url";
import type { ModuleDefinition } from "../../types/modules";

interface AirQualityPoint {
  label: string;
  lat: number;
  lng: number;
  aqi: number;
  pm25: number;
  category: string;
}

export const openMeteoAqi: ModuleDefinition<AirQualityPoint[]> = {
  id: "open-meteo-aqi",
  label: "Air Quality (Open-Meteo)",
  category: "environmental",
  description:
    "Real-time US AQI and PM2.5 readings from Open-Meteo for 12 stations across Phuket, Andaman coast, Bangkok, and Singapore.",
  pollInterval: 300,
  uiType: "table",
  wrapsExisting: "/api/air-quality",
  tableColumns: [
    { key: "label", label: "Station" },
    { key: "aqi", label: "AQI" },
    { key: "pm25", label: "PM2.5" },
    { key: "category", label: "Category" },
  ],

  async fetchData() {
    const res = await fetch(selfUrl("/api/air-quality"), {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`AQI proxy: ${res.status}`);
    return (await res.json()) as AirQualityPoint[];
  },
};

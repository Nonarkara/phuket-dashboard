import { selfUrl } from "../../lib/self-url";
import type { ModuleDefinition } from "../../types/modules";

interface BusPosition {
  id: string;
  route: string;
  latitude: number;
  longitude: number;
  speed?: number;
  heading?: number;
  timestamp?: string;
}

export const pksbTransit: ModuleDefinition<BusPosition[]> = {
  id: "pksb-transit",
  label: "Phuket Smart Bus",
  category: "thailand",
  description:
    "Live positions and routes of Phuket Smart Bus (PKSB) transit vehicles.",
  pollInterval: 60,
  uiType: "table",
  wrapsExisting: "/api/transit/pksb",
  tableColumns: [
    { key: "route", label: "Route" },
    { key: "latitude", label: "Lat" },
    { key: "longitude", label: "Lng" },
    { key: "speed", label: "Speed" },
  ],

  async fetchData() {
    const res = await fetch(selfUrl("/api/transit/pksb"), {
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`PKSB proxy: ${res.status}`);
    const json = await res.json();
    if (json && Array.isArray(json.vehicles)) return json.vehicles as BusPosition[];
    if (Array.isArray(json)) return json as BusPosition[];
    return [];
  },
};

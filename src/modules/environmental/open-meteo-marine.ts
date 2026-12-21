// ─── Open-Meteo Marine API ──────────────────────────────────────
// Free, no API key. Wave height, period, direction, sea surface
// temperature, ocean currents.
//
// Critical for Phuket: fishermen's livelihoods depend on sea conditions.
// Coastal flooding risk from storm surge + spring tides + heavy rain.

import type { ModuleDefinition } from "../../types/modules";

export interface MarineReading {
  id: string;
  station: string;        // e.g. "Patong", "Rawai", "Sirinat"
  lat: number;
  lon: number;
  waveHeight: number;     // meters
  wavePeriod: number;     // seconds
  waveDirection: number;  // degrees
  swellHeight: number;
  sst: number;            // sea surface temperature °C
  currentVelocity: number; // m/s
  currentDirection: number;
  riskLevel: "calm" | "moderate" | "rough" | "very_rough" | "phenomenal";
  fishingAdvice: string;
  floodRisk: string;
  timestamp: string;
}

// Key coastal monitoring points around Phuket
const PHUKET_MARINE_STATIONS = [
  { id: "patong",    name: "Patong Bay",         lat: 7.8950, lon: 98.2900 },
  { id: "rawai",     name: "Rawai (Fishing)",    lat: 7.7770, lon: 98.3270 },
  { id: "sirinat",   name: "Sirinat National Park", lat: 8.1100, lon: 98.2900 },
  { id: "kata",      name: "Kata Beach",         lat: 7.8200, lon: 98.2960 },
  { id: "chalong",   name: "Chalong Bay (Pier)", lat: 7.8200, lon: 98.3550 },
  { id: "panwa",     name: "Cape Panwa",         lat: 7.8050, lon: 98.4030 },
];

function classifyWaves(h: number): MarineReading["riskLevel"] {
  if (h < 0.5) return "calm";
  if (h < 1.25) return "moderate";
  if (h < 2.5) return "rough";
  if (h < 4) return "very_rough";
  return "phenomenal";
}

// A wave model describes the sea. It does not clear a boat to leave port.
function fishingAdvice(h: number): string {
  const sea = h < 0.75 ? "Low waves" : h < 1.5 ? "Moderate waves" : h < 2.5 ? "High waves, small boats at risk" : "Very high waves";
  return `${sea} in the model. Check the TMD marine forecast before going out.`;
}

function floodRisk(h: number): string {
  if (h < 1.5) return "Low wave setup in the model.";
  if (h < 2.5) return "Watch low-lying shore at high tide.";
  if (h < 4)   return "High waves on the shore are possible. Follow DDPM notices, 1784.";
  return "Very high waves on the shore are possible. Follow DDPM notices, 1784.";
}

/** Manual timeout — race fetch against a setTimeout. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

async function fetchStation(lat: number, lon: number) {
  const url = `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}` +
    `&current=wave_height,wave_period,wave_direction,swell_wave_height,` +
    `sea_surface_temperature,ocean_current_velocity,ocean_current_direction` +
    `&length_unit=metric&timezone=Asia%2FBangkok`;
  const res = await withTimeout(fetch(url), 6000);
  if (!res || !res.ok) return null;
  return res.json();
}

export const openMeteoMarineModule: ModuleDefinition<MarineReading[]> = {
  id: "open-meteo-marine",
  label: "Coastal Marine Conditions",
  category: "environmental",
  description: "Wave height, sea temperature, currents around Phuket coast. Open-Meteo Marine API (free, no key).",
  pollInterval: 1800, // 30 minutes
  uiType: "table",
  tableColumns: [
    { key: "station", label: "Coast" },
    { key: "waveHeight", label: "Wave (m)" },
    { key: "sst", label: "SST °C" },
    { key: "riskLevel", label: "Sea State" },
  ],

  async fetchData() {
    const settled = await Promise.allSettled(
      PHUKET_MARINE_STATIONS.map((s) => fetchStation(s.lat, s.lon)),
    );
    const out: MarineReading[] = [];
    settled.forEach((result, i) => {
      if (result.status !== "fulfilled" || !result.value) return;
      const s = PHUKET_MARINE_STATIONS[i];
      const c = result.value?.current ?? {};
      if (typeof c.wave_height !== "number") return; // no reading is not a flat sea
      const waveH = c.wave_height;
      out.push({
        id: s.id,
        station: s.name,
        lat: s.lat,
        lon: s.lon,
        waveHeight: waveH,
        wavePeriod: Number(c.wave_period ?? 0),
        waveDirection: Number(c.wave_direction ?? 0),
        swellHeight: Number(c.swell_wave_height ?? 0),
        sst: Number(c.sea_surface_temperature ?? 0),
        currentVelocity: Number(c.ocean_current_velocity ?? 0),
        currentDirection: Number(c.ocean_current_direction ?? 0),
        riskLevel: classifyWaves(waveH),
        fishingAdvice: fishingAdvice(waveH),
        floodRisk: floodRisk(waveH),
        timestamp: c.time ?? new Date().toISOString(),
      });
    });
    return out;
  },
};

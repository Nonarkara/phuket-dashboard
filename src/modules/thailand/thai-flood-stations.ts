// ThaiWater / HII telemetry for Phuket (province 83): water level and 24 h rain.
// Open, no key. https://phuket.thaiwater.net
//
// Every field is what ThaiWater reported, or null. No default bank height, no
// guessed trend, and a rain gauge never becomes a water depth.

import type { ModuleDefinition } from "../../types/modules";

export interface FloodStation {
  id: string;
  name: string;
  district: string;
  lat: number;
  lon: number;
  /** Metres above sea level. Null for a rain gauge: rain is not depth. */
  waterLevel: number | null;
  /** Lowest bank, metres above sea level. */
  bankLevel: number | null;
  /** ThaiWater storage percentage of the channel. */
  capacity: number | null;
  /** Metres from the water to the top of the bank. */
  diffWlBank: number | null;
  status: "normal" | "watch" | "warning" | "critical";
  trend: "rising" | "falling" | "stable" | null;
  rainfall24h: number | null;
  agency: string | null;
  advice: string;
  timestamp: string | null;
}

const BASE = "https://api-v3.thaiwater.net/api/v1/thaiwater30/public";
const LEVEL_URL = `${BASE}/waterlevel_load?province_code=83`;
const RAIN_URL = `${BASE}/rain_24h?province_code=83`;

interface Names { th?: string; en?: string }
interface ThaiWaterRow {
  waterlevel_datetime?: string;
  waterlevel_msl?: string | number | null;
  waterlevel_msl_previous?: string | number | null;
  storage_percent?: string | number | null;
  diff_wl_bank?: string | number | null;
  situation_level?: number | null;
  rain_24h?: string | number | null;
  rainfall_datetime?: string;
  agency?: { agency_shortname?: Names };
  geocode?: { amphoe_name?: Names };
  station?: {
    id: number;
    tele_station_name?: Names;
    tele_station_lat?: number;
    tele_station_long?: number;
    min_bank?: number | null;
  };
}

export function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** ThaiWater prints Bangkok wall time with no zone. */
const bangkokIso = (t?: string) => (t ? `${t.replace(" ", "T")}:00+07:00` : null);

export const ADVICE: Record<FloodStation["status"], string> = {
  normal: "No flood signal at this station.",
  watch: "Watch this station.",
  warning: "High. Follow DDPM notices, call 1784.",
  critical: "At or over the bank. Follow DDPM notices, call 1784.",
};

/** ThaiWater's own scale: 1-3 low to normal, 4 high, 5 over the bank. */
export function statusFromSituation(level: number | null | undefined): FloodStation["status"] {
  return level === 5 ? "critical" : level === 4 ? "warning" : "normal";
}

/** TMD 24 h rain bands: 35 mm heavy, 90 mm very heavy. Rain alone is never "critical". */
export function statusFromRain(mm: number): FloodStation["status"] {
  return mm > 90 ? "warning" : mm > 35 ? "watch" : "normal";
}

export function toStations(levels: ThaiWaterRow[], rains: ThaiWaterRow[]): FloodStation[] {
  const out: FloodStation[] = [];
  const base = (row: ThaiWaterRow) => {
    const st = row.station;
    if (!st?.tele_station_lat || !st.tele_station_long) return null;
    return {
      name: st.tele_station_name?.th ?? st.tele_station_name?.en ?? `Station ${st.id}`,
      district: (row.geocode?.amphoe_name?.en ?? "Phuket").replace(/ District$/, ""),
      lat: st.tele_station_lat,
      lon: st.tele_station_long,
      agency: row.agency?.agency_shortname?.en ?? null,
    };
  };

  for (const row of levels) {
    const at = base(row);
    const level = num(row.waterlevel_msl);
    if (!at || level === null) continue;
    const before = num(row.waterlevel_msl_previous);
    const status = statusFromSituation(row.situation_level);
    out.push({
      ...at,
      id: `level-${row.station!.id}`,
      waterLevel: level,
      bankLevel: num(row.station!.min_bank),
      capacity: num(row.storage_percent),
      diffWlBank: num(row.diff_wl_bank),
      status,
      trend: before === null ? null : level > before ? "rising" : level < before ? "falling" : "stable",
      rainfall24h: null,
      advice: ADVICE[status],
      timestamp: bangkokIso(row.waterlevel_datetime),
    });
  }

  for (const row of rains) {
    const at = base(row);
    const mm = num(row.rain_24h);
    if (!at || mm === null) continue;
    const status = statusFromRain(mm);
    out.push({
      ...at,
      id: `rain-${row.station!.id}`,
      waterLevel: null,
      bankLevel: null,
      capacity: null,
      diffWlBank: null,
      status,
      trend: null,
      rainfall24h: mm,
      advice: ADVICE[status],
      timestamp: bangkokIso(row.rainfall_datetime),
    });
  }
  return out;
}

async function getRows(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    headers: { "User-Agent": "PhuketDashboard/1.0" },
    signal: AbortSignal.timeout(10_000),
    next: { revalidate: 180 },
  });
  if (!res.ok) throw new Error(`ThaiWater ${res.status}`);
  return res.json();
}

export const thaiFloodStationsModule: ModuleDefinition<FloodStation[]> = {
  id: "thai-flood-stations",
  label: "Phuket water level and rain (ThaiWater / HII)",
  category: "thailand",
  description: "Water level and 24 h rain from ThaiWater / HII telemetry in Phuket.",
  pollInterval: 300,
  uiType: "table",
  tableColumns: [
    { key: "name", label: "Station" },
    { key: "waterLevel", label: "Level (m MSL)" },
    { key: "rainfall24h", label: "Rain 24 h (mm)" },
    { key: "capacity", label: "Channel %" },
    { key: "status", label: "Status" },
  ],

  async fetchData() {
    const [levels, rains] = await Promise.allSettled([getRows(LEVEL_URL), getRows(RAIN_URL)]);
    if (levels.status === "rejected" && rains.status === "rejected") throw levels.reason;
    const levelRows =
      levels.status === "fulfilled"
        ? ((levels.value.waterlevel_data as { data?: ThaiWaterRow[] })?.data ?? [])
        : [];
    const rainRows = rains.status === "fulfilled" ? ((rains.value.data as ThaiWaterRow[]) ?? []) : [];
    return toStations(levelRows, rainRows);
  },
};

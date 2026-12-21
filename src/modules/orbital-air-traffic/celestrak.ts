import type { ModuleDefinition } from "../../types/modules";

interface TleEntry {
  name: string;
  line1: string;
  line2: string;
  noradId: string;
  epoch: string;
  inclination: number;
}

function parseTle(text: string): TleEntry[] {
  const lines = text.trim().split("\n");
  const entries: TleEntry[] = [];
  for (let i = 0; i + 2 < lines.length; i += 3) {
    const name = lines[i].trim();
    const line1 = lines[i + 1]?.trim() ?? "";
    const line2 = lines[i + 2]?.trim() ?? "";
    if (!line1.startsWith("1 ") || !line2.startsWith("2 ")) continue;
    const noradId = line1.substring(2, 7).trim();
    const epochYear = parseInt(line1.substring(18, 20));
    const epochDay = parseFloat(line1.substring(20, 32));
    const fullYear = epochYear > 56 ? 1900 + epochYear : 2000 + epochYear;
    const epoch = `${fullYear}-day-${Math.floor(epochDay)}`;
    const inclination = parseFloat(line2.substring(8, 16));
    entries.push({ name, line1, line2, noradId, epoch, inclination });
  }
  return entries;
}

export const celestrak: ModuleDefinition<TleEntry[]> = {
  id: "celestrak",
  label: "CelesTrak Satellite Tracking",
  category: "orbital-air-traffic",
  description:
    "Two-Line Element (TLE) data for active satellites and space debris from CelesTrak / NORAD catalog. Tracks overflight and revisit frequency.",
  pollInterval: 3600,
  uiType: "table",
  tableColumns: [
    { key: "name", label: "Satellite" },
    { key: "noradId", label: "NORAD ID" },
    { key: "inclination", label: "Incl." },
    { key: "epoch", label: "Epoch" },
  ],

  async fetchData() {
    // Active satellites — CelesTrak GP data (last 30 days, compact TLE)
    const url = "https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle";
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`CelesTrak: ${res.status}`);
    const text = await res.text();
    const entries = parseTle(text);
    // Return first 200 for dashboard use
    return entries.slice(0, 200);
  },
};

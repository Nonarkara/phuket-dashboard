"use client";

import { useState } from "react";
import { Layers, ChevronDown, ChevronUp } from "lucide-react";

interface LegendItem {
  label: string;
  colors: string[];
  shape: "circle" | "line" | "box" | "plane";
  description: string;
}

// Colours match src/services/map-engine.ts and BorderMap.tsx. Change them together.
const LEGEND_ITEMS: LegendItem[] = [
  { label: "Crash blackspots", colors: ["#ef4444", "#f59e0b"], shape: "circle", description: "Red is high risk, amber is medium. Click one for its slope and toll." },
  { label: "Road events", colors: ["#ef4444", "#f59e0b", "#3b82f6"], shape: "circle", description: "Crash, slow traffic, road works. Longdo and iTIC." },
  { label: "Water level and rain", colors: ["#22c55e", "#eab308", "#f97316", "#dc2626"], shape: "circle", description: "Normal, watch, high, over the bank. ThaiWater." },
  { label: "Rivers and canals", colors: ["#1d4ed8", "#06b6d4", "#fb923c"], shape: "line", description: "River, canal, drain." },
  { label: "Aircraft", colors: ["#0d1117", "#64748b"], shape: "plane", description: "Black is due to land here. Grey is passing. It points where it is heading." },
  { label: "Ships", colors: ["#38bdf8"], shape: "circle", description: "Ships sending an AIS signal." },
  { label: "Smart Bus", colors: ["#16b8b0"], shape: "circle", description: "Coloured by route, grey when parked. PKSB." },
  { label: "Selected area", colors: ["#38bdf8"], shape: "box", description: "The municipality or district you picked." },
];

function Swatch({ item }: { item: LegendItem }) {
  const w = item.colors.length * 11;
  return (
    <svg width={44} height="10" viewBox="0 0 44 10" aria-hidden="true" className="shrink-0">
      {item.shape === "box" ? (
        <rect x="1" y="1" width="16" height="8" fill="none" stroke={item.colors[0]} strokeWidth="1.5" strokeDasharray="2,2" />
      ) : (
        item.colors.map((color, i) =>
          item.shape === "plane" ? (
            <path key={color} d={`M${i * 14 + 6},0.5 l4,9 l-4,-2 l-4,2z`} fill={color} stroke="#fff" strokeWidth="1" />
          ) : item.shape === "line" ? (
            <line key={color} x1={i * 11} y1="5" x2={Math.min(w, i * 11 + 10)} y2="5" stroke={color} strokeWidth="2.5" />
          ) : (
            <circle key={color} cx={i * 11 + 5} cy="5" r="4" fill={color} />
          ),
        )
      )}
    </svg>
  );
}

export default function MapLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div className={`absolute bottom-3 left-3 max-w-[320px] ${open ? "z-[60]" : "z-20"}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="tap-44 flex items-center gap-1.5 border border-[var(--line-bright)] bg-[var(--panel-strong)] px-2.5 py-1.5 text-[11px] font-bold first-letter:uppercase text-[var(--ink)] backdrop-blur-xl transition-colors hover:border-[var(--ink)]"
        aria-expanded={open}
        aria-label="Toggle map legend"
      >
        <Layers size={12} className="text-[var(--cool)]" />
        <span className="map-legend-label">Legend</span>
        <span className="map-legend-label">{open ? <ChevronDown size={10} /> : <ChevronUp size={10} />}</span>
      </button>

      {open && (
        <div className="mt-1 border border-[var(--line-bright)] bg-[var(--panel-strong)] p-3 backdrop-blur-xl">
          <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
            {LEGEND_ITEMS.map((item) => (
              <div key={item.label} className="flex items-start gap-2">
                <div className="mt-0.5">
                  <Swatch item={item} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-[var(--ink)]">
                    {item.label}
                  </div>
                  <div className="text-[11px] leading-[15px] text-[var(--dim)]">
                    {item.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

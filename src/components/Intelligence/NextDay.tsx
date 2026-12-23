"use client";

import { useEffect, useState } from "react";
import { apiUrl } from "../../lib/asset-path";
import type { NextDayHour, NextDayResponse } from "../../types/feeds";

type Key = "waveM" | "windKph" | "rainMm";

/** `watch` is the level at which the rest of this wall starts saying "watch" (weather-ops, marine-conditions). */
const ROWS: Array<{ key: Key; label: string; unit: string; digits: number; bars?: boolean; watch: number }> = [
  { key: "waveM", label: "Waves", unit: "m", digits: 1, watch: 1 },
  { key: "windKph", label: "Wind", unit: "km/h", digits: 0, watch: 20 },
  { key: "rainMm", label: "Rain", unit: "mm", digits: 1, bars: true, watch: 5 },
];

const W = 240;
const H = 34;
const STEP = W / 24;

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

function Row({ row, hours, picked }: { row: (typeof ROWS)[number]; hours: NextDayHour[]; picked: number | null }) {
  const values = hours.map((hour) => hour[row.key]);
  const known = values.filter((value): value is number => value !== null);
  if (known.length < 2) {
    return (
      <div className="flex justify-between py-1.5 text-[11px]">
        <span className="font-bold text-[var(--ink)]">{row.label}</span>
        <span className="text-[var(--dim)]">No forecast right now</span>
      </div>
    );
  }

  const peak = Math.max(...known);
  const peakAt = values.indexOf(peak);
  const shown = picked ?? peakAt;
  const value = values[shown];
  const max = Math.max(peak, row.watch) * 1.1;
  const y = (v: number) => H - (v / max) * H;
  const text =
    picked === null && peak === 0
      ? "none forecast"
      : `${picked === null ? "peak " : ""}${value === null ? "n/a" : `${value.toFixed(row.digits)} ${row.unit}`} at ${clock(hours[shown].time)}`;

  // A gap in the forecast breaks the line instead of being drawn across.
  const path = values
    .map((v, i) => (v === null ? "" : `${(values[i - 1] ?? null) === null ? "M" : "L"}${(i + 0.5) * STEP},${y(v)}`))
    .join("");

  return (
    <div className="py-1">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="font-bold text-[var(--ink)]">{row.label}</span>
        <span className="font-mono text-[var(--ink)]">{text}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="mt-0.5 block h-[34px] w-full overflow-visible"
        role="img"
        aria-label={`${row.label}, next 24 hours: ${text}`}
      >
        <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line-bright)" vectorEffect="non-scaling-stroke" />
        <line
          x1="0" x2={W} y1={y(row.watch)} y2={y(row.watch)}
          stroke="var(--warn)" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"
        />
        {row.bars ? (
          values.map((v, i) =>
            v ? <rect key={i} x={i * STEP + 1} width={STEP - 2} y={y(v)} height={H - y(v)} fill="var(--cool)" /> : null,
          )
        ) : (
          <path d={path} fill="none" stroke="var(--cool)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        )}
        {picked !== null && (
          <line
            x1={(picked + 0.5) * STEP} x2={(picked + 0.5) * STEP} y1="0" y2={H}
            stroke="var(--ink)" vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
    </div>
  );
}

export default function NextDay() {
  const [data, setData] = useState<NextDayResponse | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch(apiUrl("/api/next-24h"))
        .then((res) => (res.ok ? res.json() : null))
        .then((next) => { if (!cancelled && next) setData(next as NextDayResponse); })
        .catch(() => {});
    void load();
    const id = setInterval(load, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (!data) return null;

  return (
    <div className="mt-3 border-t border-[var(--line)] pt-2">
      <h3 className="text-[11px] font-bold text-[var(--cool)]">Sea and sky, next 24 hours</h3>
      <div
        className="mt-1 touch-pan-y"
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const hour = Math.floor(((event.clientX - box.left) / box.width) * 24);
          setPicked(Math.min(23, Math.max(0, hour)));
        }}
        onPointerLeave={() => setPicked(null)}
      >
        {ROWS.map((row) => (
          <Row key={row.key} row={row} hours={data.hours} picked={picked} />
        ))}
        <div className="flex justify-between font-mono text-[11px] text-[var(--dim)]" aria-hidden="true">
          {[0, 6, 12, 18].map((i) => (
            <span key={i}>{i === 0 ? "now" : clock(data.hours[i].time)}</span>
          ))}
          <span>+24 h</span>
        </div>
      </div>
      <p className="mt-0.5 text-[11px] leading-4 text-[var(--dim)]">
        Dashed line: time to watch. Waves off Patong, wind and rain at the airport. {data.source}, a model, not a gauge.
      </p>
    </div>
  );
}

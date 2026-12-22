"use client";

// Top bar of the Lopburi war room — same slot and grammar as the
// Phuket top bar: identity block left, posture chips center, clock +
// scenario + dark toggle right.

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import type {
  CctvFeedResponse,
  LopburiFloodResponse,
} from "../../types/lopburi";
import { normalizeLopburiScenario } from "../../lib/lopburi/config";
import type { LopburiSocialResponse } from "../../lib/lopburi/social";
import { POSTURE_COLOR, sentenceCase } from "./format";

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    const first = setTimeout(update, 0);
    const id = setInterval(update, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return (
    <div className="whitespace-nowrap font-mono text-[13px] tabular-nums text-[var(--ink)] wall:text-[20px]">
      {now
        ? now.toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Bangkok" })
        : "--:--:--"}
      <span className="ml-1.5 text-[11px] text-[var(--dim)] wall:text-[13px]">ICT</span>
    </div>
  );
}

function Chip({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="flex shrink-0 flex-col justify-center border-l border-[var(--line)] px-3 py-1 first:border-l-0 lg:first:border-l">
      <span className="text-[11px] text-[var(--dim)] wall:text-[13px]">{label}</span>
      <span className="text-[13px] font-bold wall:text-[20px]" style={{ color: color ?? "var(--ink)" }}>
        {value}
      </span>
    </div>
  );
}

export default function LopburiTopBar({
  flood,
  social,
  cctv,
  scenarioId,
  isDark,
  onToggleDark,
}: {
  flood: LopburiFloodResponse | null;
  social: LopburiSocialResponse | null;
  cctv: CctvFeedResponse | null;
  scenarioId: string | null;
  isDark: boolean;
  onToggleDark: () => void;
}) {
  const is4K = useWarRoomScale();
  const posture = flood?.summary.basinPosture ?? null;
  const isDrill = normalizeLopburiScenario(scenarioId) !== null;
  const mentions = !social
    ? "—"
    : social.source === "unavailable"
      ? "No feed answering"
      : social.source === "scenario"
        ? `${social.counts.total} (drill)`
        : `${social.counts.total}`;

  return (
    <header className="flex flex-wrap items-stretch border-b border-[var(--line)] bg-[var(--bg-surface)]">
      {/* Identity */}
      <div className="flex min-w-0 flex-1 flex-col justify-center px-3 py-1.5">
        <span className="truncate text-[11px] font-bold text-[var(--dim)] wall:text-[13px]">
          Lopburi province<span className="hidden sm:inline"> · central plains command</span>
        </span>
        <h1 className="truncate text-[13px] font-bold text-[var(--ink)] sm:text-[16px] wall:text-[28px]">
          Lopburi Operations War Room
        </h1>
      </div>

      {/* Posture chips: a second row on tablets, in line from lg */}
      <div className="order-last hidden w-full border-t border-[var(--line)] md:flex lg:order-none lg:w-auto lg:border-t-0">
        <Chip
          label="Basin"
          value={posture ? sentenceCase(posture) : "—"}
          color={posture ? POSTURE_COLOR[posture] : undefined}
        />
        <Chip
          label="Gauges at warning"
          value={flood?.stations.length ? `${flood.summary.stationsWarning} of ${flood.summary.stationsReporting}` : "—"}
          color={flood && flood.summary.stationsWarning > 0 ? "var(--danger)" : undefined}
        />
        <Chip label="Pa Sak Dam" value={flood?.dam ? `${flood.dam.storagePct}% full` : "—"} />
        <Chip
          label="News mentions"
          value={mentions}
          color={social && social.counts.alerts > 0 ? "var(--warn)" : undefined}
        />
        <Chip label="Cameras live" value={cctv ? `${cctv.liveCount} of ${cctv.slots.length}` : "—"} />
      </div>

      {/* Clock + scenario + dark toggle */}
      <div className="flex items-center gap-3 border-l border-[var(--line)] px-3 py-1">
        <div className="flex flex-col items-end">
          <Clock />
          {isDrill && (
            <span className="border border-[var(--warn)] px-1 text-[11px] font-bold text-[var(--warn)] wall:text-[13px]">
              Drill<span className="hidden sm:inline">: modelled data</span>
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleDark}
          aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
          className="flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--line)] text-[var(--dim)] transition-colors hover:border-[var(--line-bright)] hover:text-[var(--ink)]"
        >
          {isDark ? <Sun size={is4K ? 20 : 16} /> : <Moon size={is4K ? 20 : 16} />}
        </button>
      </div>
    </header>
  );
}

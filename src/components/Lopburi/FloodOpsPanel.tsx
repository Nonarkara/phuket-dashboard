"use client";

// Right bar of the Lopburi war room — FloodDash operations desk.
// Same slot as the Phuket operations panel: basin KPIs, Pa Sak dam
// storage gauge, station list ranked by bank capacity, advisories.

import { Droplets, TrendingDown, TrendingUp, Minus, Waves } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import { SkeletonOpsPanel } from "../Skeleton";
import type {
  LopburiFloodResponse,
  LopburiFloodStation,
  FloodStationStatus,
} from "../../types/lopburi";
import { POSTURE_COLOR, sentenceCase, STATUS_COLOR } from "./format";

function TrendIcon({ trend, size }: { trend: LopburiFloodStation["trend"]; size: number }) {
  if (trend === "rising") return <TrendingUp size={size} className="text-[var(--danger)]" />;
  if (trend === "falling") return <TrendingDown size={size} className="text-[var(--success)]" />;
  return <Minus size={size} className="text-[var(--dim)]" />;
}

function CapacityBar({ pct, status }: { pct: number; status: FloodStationStatus }) {
  return (
    <div className="h-1 w-full border border-[var(--line)] bg-transparent">
      <div
        className="h-full"
        style={{ width: `${Math.min(100, pct)}%`, background: STATUS_COLOR[status] }}
      />
    </div>
  );
}

function StationRow({ station, is4K }: { station: LopburiFloodStation; is4K: boolean }) {
  const isRainGauge = station.bankLevelMsl === 0;
  return (
    <div className="border-l-2 px-3 py-2" style={{ borderLeftColor: STATUS_COLOR[station.status] }}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-[var(--ink)] wall:text-[16px]" lang="th">
            {station.name}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--dim)] wall:text-[13px]">
            <span>{station.district}</span>
            {station.river && <span>{station.river}</span>}
            <span>{station.agency}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <TrendIcon trend={station.trend} size={is4K ? 16 : 13} />
          <span
            className="border px-1 text-[11px] font-bold wall:text-[13px]"
            style={{ color: STATUS_COLOR[station.status], borderColor: STATUS_COLOR[station.status] }}
          >
            {sentenceCase(station.status)}
          </span>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 text-[11px] text-[var(--muted)] wall:text-[13px]">
        {isRainGauge ? (
          <span>
            Rain in 24 hours{" "}
            <span className="font-mono text-[var(--ink)]">
              {station.rainfall24h === null ? "n/a" : `${station.rainfall24h} mm`}
            </span>
          </span>
        ) : (
          <>
            <span>
              Water <span className="font-mono text-[var(--ink)]">{station.waterLevelMsl} m</span>
            </span>
            <span>
              Bank <span className="font-mono text-[var(--ink)]">{station.bankLevelMsl} m</span>
            </span>
          </>
        )}
        {station.capacityPct !== null && (
          <span>
            <span className="font-mono text-[var(--ink)]">{station.capacityPct}%</span> full
          </span>
        )}
      </div>
      {station.capacityPct !== null && (
        <div className="mt-1">
          <CapacityBar pct={station.capacityPct} status={station.status} />
        </div>
      )}
    </div>
  );
}

export default function FloodOpsPanel({ data }: { data: LopburiFloodResponse | null }) {
  const is4K = useWarRoomScale();

  if (!data) {
    return (
      <div className="h-full border-l border-[var(--line)] bg-[var(--bg-surface)]">
        <SkeletonOpsPanel />
      </div>
    );
  }

  const { summary, dam, stations } = data;
  const reporting = stations.length > 0;

  const advisories = stations
    .filter((s) => s.status === "warning" || s.status === "critical")
    .slice(0, 4);

  return (
    <aside className="flex h-full w-full flex-col border-l border-[var(--line)] bg-[var(--bg-surface)] text-[var(--ink)] select-none">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--line)] px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Waves size={is4K ? 18 : 13} className="text-[var(--cool)]" />
            <div>
              <div className="text-[13px] font-bold wall:text-[20px]">FloodDash</div>
              <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">Pa Sak and Lopburi basin</div>
            </div>
          </div>
          <span className={data.source === "live" ? "live-badge" : "text-[11px] font-bold text-[var(--warn)] wall:text-[13px]"}>
            {data.source === "live" ? "Live" : data.source === "scenario" ? "Drill data" : dam ? "No gauges" : "No feed"}
          </span>
        </div>

        {/* KPI row */}
        <div className="mt-2 grid grid-cols-4 divide-x divide-[var(--line)] border border-[var(--line)] text-center text-[13px] wall:text-[16px]">
          <div className="px-1 py-1.5">
            <div className="text-[var(--ink)] font-bold">{reporting ? summary.stationsReporting : "n/a"}</div>
            <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">gauges</div>
          </div>
          <div className="px-1 py-1.5">
            <div className="font-bold" style={{ color: summary.stationsWarning > 0 ? "var(--danger)" : "var(--ink)" }}>
              {reporting ? summary.stationsWarning : "n/a"}
            </div>
            <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">at warning</div>
          </div>
          <div className="px-1 py-1.5">
            <div className="text-[var(--ink)] font-bold">{summary.maxRainfall24h ?? "n/a"}</div>
            <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">max mm, 24 h</div>
          </div>
          <div className="px-1 py-1.5">
            <div className="font-bold" style={{ color: POSTURE_COLOR[summary.basinPosture] }}>
              {sentenceCase(summary.basinPosture)}
            </div>
            <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">basin</div>
          </div>
        </div>

        <p className="mt-2 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
          {summary.headline}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto no-scrollbar">
        {/* Pa Sak Jolasid dam card */}
        <div className="border-b border-[var(--line)] px-3 py-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--ink)] wall:text-[16px]">
              <Droplets size={is4K ? 16 : 13} className="text-[var(--cool)]" />
              Pa Sak Jolasid Dam
            </div>
            {dam?.spillwayOpen && (
              <span className="border border-[var(--danger)] px-1 text-[11px] font-bold text-[var(--danger)] wall:text-[13px]">
                Elevated release
              </span>
            )}
          </div>
          {dam ? (
          <>
          <div className="mt-2 flex items-baseline gap-2 font-mono text-[20px] wall:text-[28px]">
            <span className="font-bold text-[var(--ink)]">{dam.storagePct}%</span>
            <span className="text-[11px] text-[var(--dim)] [font-family:var(--font-ui)] wall:text-[13px]">
              {dam.storageMcm} of {dam.capacityMcm} million m³
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full border border-[var(--line)]">
            <div
              className="h-full"
              style={{
                width: `${Math.min(100, dam.storagePct)}%`,
                background: dam.storagePct >= 90 ? "var(--danger)" : dam.storagePct >= 80 ? "var(--warn)" : "var(--cool)",
              }}
            />
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-2 text-[11px] text-[var(--muted)] wall:text-[13px]">
            <span>
              In <span className="text-[var(--ink)]">{dam.inflowMcm} million m³ a day</span>
            </span>
            <span>
              Out <span className="text-[var(--ink)]">{dam.releaseMcm} million m³ a day</span>
            </span>
          </div>
          <p className="mt-1.5 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
            {dam.downstreamNote}
          </p>
          </>
          ) : (
            <p className="mt-1.5 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
              No record from the dam feed right now.
            </p>
          )}
        </div>

        {/* Advisories */}
        {advisories.length > 0 && (
          <div className="border-b border-[var(--line)] px-3 py-2.5">
            <div className="text-[13px] font-bold text-[var(--danger)] wall:text-[16px]">
              Active advisories
            </div>
            <ul className="mt-1.5 space-y-1.5">
              {advisories.map((s) => (
                <li key={`adv-${s.id}`} className="text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
                  <span className="font-semibold text-[var(--ink)]" lang="th">
                    {s.district}:
                  </span>{" "}
                  {s.advice}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Station list */}
        <div className="px-3 pt-2">
          <div className="text-[13px] font-bold text-[var(--ink)] wall:text-[16px]">
            Telemetry stations, fullest first
          </div>
          {!reporting && (
            <p className="mt-1 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
              No gauge is reporting right now.
            </p>
          )}
        </div>
        <div className="divide-y divide-[var(--line)]">
          {stations.slice(0, is4K ? 24 : 14).map((s) => (
            <StationRow key={s.id} station={s} is4K={is4K} />
          ))}
        </div>
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-[var(--line)] px-3 py-1.5">
        <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">
          {data.source === "scenario" ? "Modelled water levels for this drill, not gauge readings" : data.attribution}
        </div>
      </div>
    </aside>
  );
}

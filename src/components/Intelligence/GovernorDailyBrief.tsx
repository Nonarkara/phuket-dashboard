"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircle, CloudLightning, Scale, Check } from "lucide-react";
import { apiUrl } from "../../lib/asset-path";
import { phuketSlugLine } from "../../data/phuket-sciti-metrics";
import { Skeleton } from "../Skeleton";
import NextDay from "./NextDay";
import type { CoralWatchData, MarineConditions, AccidentForecast } from "../../types/feeds";
import {
  PHUKET_TOTALS,
  BANGKOK_TOTALS,
  PHUKET_DEATH_RATE_MULTIPLE,
  PHUKET_DISTRICTS,
  PHUKET_BY_VEHICLE,
  PHUKET_PEAK_HOURS,
  ROAD_SAFETY_ACTIONS,
  THAIRSC_PERIOD,
  THAIRSC_SOURCE_URL,
} from "../../data/phuket-road-safety";
import type {
  ExecutiveStatus,
  GovernorBrief,
  OperationsDashboardResponse,
} from "../../types/dashboard";

// These were duplicated locally as { th, en, zh } buckets, which is why the compiler
// stayed quiet when the feed moved to a flat 11-language items[] and this file blew
// up at runtime with "news.th is not iterable". One definition now, in src/types.
import type { MultilingualNewsResponse } from "../../types/news";

type ActionType =
  | "brief_press"
  | "intervene"
  | "frame_media"
  | "pre_position"
  | "hold_posture";

interface BriefItem {
  id: string;
  headline: string;
  why: string;
  source: string;
  href?: string;
  action: string;
  actionType: ActionType;
  publishedAt?: string;
}

function formatRelativeAge(iso?: string): string | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return null;
  const diffMin = Math.floor((Date.now() - t) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return "1d ago";
  if (diffDays < 7) return `${diffDays}d ago`;
  return null;
}

function buildActionDraft(item: BriefItem): string {
  const head = item.headline.trim();
  const ctx = (item.why ?? "").trim();
  const src = item.source ? `\nSource: ${item.source}` : "";
  const sciti = phuketSlugLine();
  switch (item.actionType) {
    case "brief_press":
      return `[${sciti} — public statement]

Re: ${head}

The Provincial Office is monitoring this situation and coordinating with the relevant agencies. ${ctx} We will provide further updates as warranted. Public safety remains our priority.${src}

— Office of the Governor of Phuket`;
    case "intervene":
      return `[Decision brief — immediate · ${sciti}]

Issue: ${head}
Why now: ${ctx}

Recommended action: immediate intervention by lead agency. Confirm action and brief-out by end of day.${src}`;
    case "frame_media":
      return `[${sciti} — release ready]

${head}

The province is delivering on its commitment. ${ctx}${src}

— Office of the Governor of Phuket`;
    case "pre_position":
      return `[Operations advisory — pre-positioning · ${sciti}]

${head}
${ctx}

Recommend lead agencies confirm readiness and resourcing within 4 hours. Report back before then.${src}`;
    case "hold_posture":
      return `[Operations — keep watching · ${sciti}]

${head}. ${ctx} Normal monitoring continues. No further action is needed now.${src}`;
  }
}

interface Props {
  brief: GovernorBrief | null;
  operations: OperationsDashboardResponse | null;
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export default function GovernorDailyBrief({ brief, operations }: Props) {
  const [news, setNews] = useState<MultilingualNewsResponse | null>(null);
  const [coralWatch, setCoralWatch] = useState<CoralWatchData | null>(null);
  const [marineConditions, setMarineConditions] = useState<MarineConditions | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/news/multilingual?t=${Date.now()}`),
        );
        if (!res.ok) return;
        const data = (await res.json()) as MultilingualNewsResponse;
        if (!cancelled) setNews(data);
      } catch {
        // silent
      }
    };
    void load();
    const interval = setInterval(() => void load(), 3 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // Coral watch + marine — fetch once, refresh hourly
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch(apiUrl("/api/coral-watch")).then((r) => r.ok ? r.json() : null),
      fetch(apiUrl("/api/marine-conditions")).then((r) => r.ok ? r.json() : null),
    ]).then(([coral, marine]) => {
      if (cancelled) return;
      if (coral) setCoralWatch(coral as CoralWatchData);
      if (marine) setMarineConditions(marine as MarineConditions);
    }).catch(() => {});
    const interval = setInterval(() => {
      if (cancelled) return;
      fetch(apiUrl("/api/coral-watch")).then((r) => r.ok ? r.json() : null).then((d) => !cancelled && d && setCoralWatch(d as CoralWatchData)).catch(() => {});
      fetch(apiUrl("/api/marine-conditions")).then((r) => r.ok ? r.json() : null).then((d) => !cancelled && d && setMarineConditions(d as MarineConditions)).catch(() => {});
    }, 60 * 60 * 1000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  // In a drill the sensors are modelled. Real news and a real sea must not be mixed into it.
  const drill = Boolean(brief && brief.scenario !== "live");
  const fires = drill ? computeFires(brief, null) : computeFires(brief, news, coralWatch, marineConditions);
  const wins = computeWins(brief);
  const risk = computeRisk(operations, drill ? null : marineConditions);
  const realityChecks = drill ? [] : computeRealityChecks(news, operations);
  const hottestZone = drill ? null : computeHottestZone(news);

  const postureLevel = brief?.posture?.level ?? null;
  const postureColor =
    postureLevel === "intervene"
      ? "var(--danger)"
      : postureLevel === "watch"
        ? "var(--warn)"
        : postureLevel === "stable"
          ? "var(--success)"
          : "var(--line)";
  const postureWord =
    postureLevel === "intervene"
      ? "Act"
      : postureLevel === "watch"
        ? "Watch"
        : postureLevel === "stable"
          ? "Calm"
          : "Waiting";

  return (
    <section className="border-b border-[var(--line)] bg-[var(--bg)] px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: postureColor }}
            aria-label={`Status: ${postureWord}`}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Today&apos;s brief
            </div>
            <div className="text-[13px] font-bold tracking-tight" style={{ color: postureLevel ? postureColor : "var(--dim)" }}>
              {postureWord}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-[11px] font-bold first-letter:uppercase text-[var(--dim)] text-right max-w-[160px] leading-[15px]">
          {brief?.posture?.label ?? ""}
        </div>
      </div>

      {hottestZone && (
        <div className="mt-2 flex items-center justify-between gap-2 border border-[var(--line)] bg-[var(--bg-raised)] px-2.5 py-1.5">
          <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
            Hottest zone today
          </span>
          <span className="font-mono text-[11px] font-bold first-letter:uppercase text-[var(--ink)]">
            {hottestZone.zone}{" "}
            <span className="text-[var(--dim)]">
              · {hottestZone.count} {hottestZone.count === 1 ? "story" : "stories"}
            </span>
          </span>
        </div>
      )}

      {realityChecks.length > 0 && (
        <div className="mt-3">
          <div className="flex items-center gap-1.5">
            <Scale size={11} className="text-[var(--cool)]" />
            <span className="text-[11px] font-bold first-letter:uppercase text-[var(--cool)]">
              Reality check: press against sensors
            </span>
          </div>
          <div className="mt-1.5 space-y-1.5">
            {realityChecks.map((check) => (
              <RealityCheckRow key={check.topic} check={check} />
            ))}
          </div>
        </div>
      )}

      <BriefBlock
        title="Act today"
        accent="var(--danger)"
        icon={<AlertCircle size={11} className="text-[var(--danger)]" />}
        items={fires}
        emptyText={
          brief?.posture.label === "Not enough live data"
            ? "Too few feeds are answering to say. Check by phone."
            : "Nothing in the feeds needs you now."
        }
      />

      <BriefBlock
        title="Good news to confirm"
        accent="var(--success)"
        icon={<Check size={11} className="text-[var(--success)]" />}
        items={wins}
        emptyText="Nothing confirmed yet."
      />

      <BriefBlock
        title="Weather and sea"
        accent="var(--warn)"
        icon={<CloudLightning size={11} className="text-[var(--warn)]" />}
        items={risk ? [risk] : []}
        emptyText={operations ? "No weather or sea warning right now." : "Waiting for the weather feed."}
      />

      {!drill && <NextDay />}

      <RoadSafetyBenchmark />

      <AccidentRiskForecast />

      <div className="mt-3 border-t border-[var(--line)] pt-2">
        <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
          Province baseline
        </div>
        <div className="mt-0.5 font-mono text-[11px] leading-4 text-[var(--muted)]">
          {phuketSlugLine()}
        </div>
        <div className="mt-0.5 text-[11px] first-letter:uppercase text-[var(--dim)]">
          Source: SLIC Smart City Thailand Index
        </div>
      </div>
    </section>
  );
}

function RoadSafetyBenchmark() {
  const accent = PHUKET_DEATH_RATE_MULTIPLE >= 3 ? "var(--danger)" : "var(--warn)";
  const maxDistrict = PHUKET_DISTRICTS.reduce((m, d) => (d.deaths > m.deaths ? d : m));

  return (
    <div className="mt-3 border-t border-[var(--line)] pt-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent }} />
          <span className="text-[11px] font-bold first-letter:uppercase" style={{ color: accent }}>
            Road safety · THAIRSC
          </span>
        </div>
        <span className="text-[11px] first-letter:uppercase text-[var(--dim)]">
          {THAIRSC_PERIOD}
        </span>
      </div>

      {/* Per-capita comparison */}
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {[
          { label: "Phuket", data: PHUKET_TOTALS, highlight: true },
          { label: "Bangkok", data: BANGKOK_TOTALS, highlight: false },
        ].map(({ label, data, highlight }) => (
          <div key={label} className="border border-[var(--line)] bg-[var(--bg-raised)] px-2 py-1.5">
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              {label} · pop {data.populationThousands}k
            </div>
            <div className="flex items-baseline gap-1.5">
              <span
                className="font-mono text-[20px] font-bold tabular-nums"
                style={{ color: highlight ? accent : "var(--ink)" }}
              >
                {data.deathsPer100k}
              </span>
              <span className="text-[11px] text-[var(--dim)] first-letter:uppercase">
                deaths/100k
              </span>
            </div>
            <div className="font-mono text-[11px] text-[var(--muted)]">
              {data.deaths.toLocaleString()} dead · {data.injuries.toLocaleString()} hurt
            </div>
          </div>
        ))}
      </div>
      <p className="mt-1 text-[11px] font-bold" style={{ color: accent }}>
        Phuket is <span className="font-mono">{PHUKET_DEATH_RATE_MULTIPLE.toFixed(1)}×</span> Bangkok&apos;s per-capita death rate.
      </p>

      {/* District breakdown */}
      <div className="mt-2">
        <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
          District breakdown
        </div>
        <div className="mt-1 space-y-1">
          {PHUKET_DISTRICTS.map((d) => {
            const isHot = d.district === maxDistrict.district;
            const barW = Math.round((d.deaths / maxDistrict.deaths) * 100);
            return (
              <div key={d.district} className="flex items-center gap-2">
                <div className="w-[78px] shrink-0">
                  <div className="text-[11px] font-semibold text-[var(--ink)] truncate">{d.district}</div>
                  <div className="text-[11px] text-[var(--dim)] truncate">{d.corridor}</div>
                </div>
                <div className="flex-1 flex items-center gap-1.5">
                  <div className="h-3 flex-1 overflow-hidden bg-[var(--bg-raised)] border border-[var(--line)]">
                    <div
                      className="h-full"
                      style={{
                        width: `${barW}%`,
                        backgroundColor: isHot ? accent : "var(--cool)",
                        opacity: 0.8,
                      }}
                    />
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--ink)] w-8 text-right">
                    {d.deaths}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Key stats row */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <div className="border border-[rgba(239,68,68,0.3)] bg-[rgba(239,68,68,0.06)] px-2 py-1">
          <div className="font-mono text-[11px] font-bold text-[var(--danger)]">{PHUKET_BY_VEHICLE.motorcycle}%</div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Motorcycle</div>
        </div>
        <div className="border border-[rgba(245,158,11,0.3)] bg-[rgba(245,158,11,0.06)] px-2 py-1">
          <div className="font-mono text-[11px] font-bold text-[var(--warn)]">{PHUKET_PEAK_HOURS}</div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Peak window</div>
        </div>
      </div>

      {/* Evidence-based actions */}
      <div className="mt-2 space-y-1.5">
        {ROAD_SAFETY_ACTIONS.map((a) => (
          <div key={a.stat} className="border-l-2 pl-2" style={{ borderLeftColor: accent }}>
            <div className="font-mono text-[11px] font-bold first-letter:uppercase" style={{ color: accent }}>
              {a.stat}
            </div>
            <div className="text-[11px] leading-4 text-[var(--muted)]">{a.action}</div>
          </div>
        ))}
      </div>

      <div className="mt-2 text-[11px] first-letter:uppercase text-[var(--dim)]">
        Source:{" "}
        <a href={THAIRSC_SOURCE_URL} target="_blank" rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-[var(--ink)]">
          THAIRSC · thairsc.com
        </a>
      </div>
    </div>
  );
}

const RISK_BAND_COLOR: Record<string, string> = {
  high: "var(--danger)",
  elevated: "var(--warn)",
  low: "var(--success)",
};

/**
 * 48h crash-risk forecast (next 24h shown) from TimesFM, precomputed offline.
 * Risk = THAIRSC time-of-day rhythm projected by TimesFM, modulated by rain —
 * ties the 3D slope view to "tonight + rain = elevated crash risk".
 */
function AccidentRiskForecast() {
  const [forecast, setForecast] = useState<AccidentForecast | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/phuket-accident-forecast.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no forecast"))))
      .then((d: AccidentForecast) => {
        if (!cancelled) setForecast(d);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (failed) return null;

  const next24 = forecast?.points.slice(0, 24) ?? [];
  const maxRisk = Math.max(1, ...next24.map((p) => p.riskHigh ?? p.risk));
  const peak = forecast?.peakWindow;
  const modelShort = forecast?.model.startsWith("TimesFM") ? "TimesFM" : "modeled";

  return (
    <div className="mt-3 border-t border-[var(--line)] pt-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <CloudLightning size={11} className="text-[var(--cool)]" />
          <span className="text-[11px] font-bold first-letter:uppercase text-[var(--cool)]">
            Crash-risk forecast · 48h
          </span>
        </div>
        <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)] [font-family:var(--font-mono)]">
          {modelShort}
        </span>
      </div>

      {!forecast ? (
        <div className="mt-2">
          <Skeleton width="100%" height="34px" />
        </div>
      ) : (
        <>
          <div className="mt-2 flex h-9 items-end gap-[2px]" aria-hidden="true">
            {next24.map((p) => {
              const color = RISK_BAND_COLOR[p.band] ?? "var(--success)";
              const hasBand = p.riskLow != null && p.riskHigh != null;
              return (
                <div
                  key={p.ts}
                  title={`${String(p.hour).padStart(2, "0")}:00 · risk ${p.risk} · rain ${p.rainMm}mm`}
                  className="relative flex h-full flex-1 items-end"
                >
                  {hasBand && (
                    <div
                      className="absolute inset-x-0"
                      style={{
                        bottom: `${Math.min(100, ((p.riskLow as number) / maxRisk) * 100)}%`,
                        height: `${Math.min(100, (((p.riskHigh as number) - (p.riskLow as number)) / maxRisk) * 100)}%`,
                        backgroundColor: color,
                        opacity: 0.22,
                      }}
                    />
                  )}
                  <div
                    className="relative w-full"
                    style={{
                      height: `${Math.max(6, (p.risk / maxRisk) * 100)}%`,
                      backgroundColor: color,
                      opacity: p.rainMm > 0.2 ? 1 : 0.62,
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between text-[11px] first-letter:uppercase text-[var(--dim)]">
            <span>next 24h</span>
            <span>band = p10–p90 · rain solid</span>
          </div>
          {peak && (
            <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted)]">
              Peak risk{" "}
              <span className="font-mono font-bold text-[var(--danger)]">
                {String(peak.hour).padStart(2, "0")}:00
              </span>{" "}
              ({peak.risk}/100{peak.rainMm > 0.2 ? `, ${peak.rainMm}mm rain` : ""}). Pre-position
              patrols on the Patong Hill descent.
            </p>
          )}
          <div className="mt-0.5 text-[11px] first-letter:uppercase text-[var(--dim)]">
            {forecast.source}
          </div>
        </>
      )}
    </div>
  );
}

function BriefBlock({
  title,
  accent,
  icon,
  items,
  emptyText,
}: {
  title: string;
  accent: string;
  icon: ReactNode;
  items: BriefItem[];
  emptyText: string;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center gap-1.5">
        {icon}
        <span
          className="text-[11px] font-bold first-letter:uppercase"
          style={{ color: accent }}
        >
          {title}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="mt-1 text-[11px] leading-4 text-[var(--muted)]">
          {emptyText}
        </p>
      ) : (
        <ol className="mt-1.5 space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className="border-l-2 pl-2"
              style={{ borderLeftColor: accent }}
            >
              <div className="text-[11px] font-bold leading-tight text-[var(--ink)]">
                <span className="mr-1 font-mono" style={{ color: accent }}>
                  {idx + 1}.
                </span>
                {item.href ? (
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    {item.headline}
                  </a>
                ) : (
                  item.headline
                )}
              </div>
              <div className="mt-0.5 text-[11px] leading-4 text-[var(--muted)]">
                {item.why}
              </div>
              <ActionButton accent={accent} item={item} />
              <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
                <span>
                  {item.source}
                  {formatRelativeAge(item.publishedAt) && (
                    <span className="ml-1.5 font-mono text-[var(--ink)]">
                      · {formatRelativeAge(item.publishedAt)}
                    </span>
                  )}
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function computeFires(
  brief: GovernorBrief | null,
  news: MultilingualNewsResponse | null,
  coralWatch?: CoralWatchData | null,
  marine?: MarineConditions | null,
): BriefItem[] {
  const items: BriefItem[] = [];

  // Coral bleaching alert — governor-level environmental emergency
  if (coralWatch?.isGovernorEvent) {
    items.push({
      id: "coral-bleaching",
      headline: `Reef bleaching ${coralWatch.baaLabel}, ${coralWatch.dhw} °C-weeks of heat stress`,
      why: coralWatch.governorMessage + ` Sea temp ${coralWatch.sstMax.toFixed(1)}°C.`,
      source: "NOAA Coral Reef Watch · Andaman Sea",
      action: "Marine emergency plan",
      actionType: "intervene",
    });
  }

  // Red flag beach conditions (wave > 2m)
  if (marine?.beachFlag === "red") {
    items.push({
      id: "beach-red-flag",
      headline: `High sea off Patong: ${marine.beachFlagReason}`,
      why: `Swell ${marine.swellHeightM}m, period ${marine.wavePeriodSec}s. This is a wave model. Lifeguards set the beach flag.`,
      source: "Open-Meteo Marine · Patong",
      action: "Call the lifeguards",
      actionType: "intervene",
    });
  }

  for (const concern of (brief?.topConcerns ?? []).filter(
    (c) => c.status === "intervene",
  )) {
    items.push({
      id: `concern-${concern.id}`,
      headline: truncate(`${concern.label}: ${concern.metricValue}`, 78),
      why: concern.whyNow || concern.summary,
      source: concern.sources?.[0] ?? "Governor brief",
      action: concern.action || "Act today",
      actionType: "intervene",
    });
  }

  if (news) {
    const allNews = news.items;
    const alerts = allNews.filter(
      (n) => n.severity === "alert" && n.publishedAt && Date.now() - Date.parse(n.publishedAt) < 48 * 3600_000,
    );
    const seen = new Set(items.map((i) => i.headline.toLowerCase()));
    for (const alert of alerts) {
      if (items.length >= 6) break;
      // Lead with the English rendering: the brief is read at a desk, and a raw
      // Cyrillic or Korean headline is not actionable there.
      const headline = truncate(alert.titleEn ?? alert.title, 78);
      const key = headline.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({
        id: `news-${alert.id}`,
        headline,
        why: `${alert.zone}. In the press, not yet confirmed by an agency.`,
        source: alert.source,
        href: alert.url,
        action: "Brief press",
        actionType: "brief_press",
        // publishedAt is null when a feed gave no parseable date; BriefItem treats
        // absent as unknown, and formatRelativeAge already handles undefined.
        publishedAt: alert.publishedAt ?? undefined,
      });
    }
  }

  return items.slice(0, 3);
}

function isWinnableMetric(value: string | undefined | null): boolean {
  if (!value) return false;
  const v = value.trim().toLowerCase();
  if (!v) return false;
  if (v.includes("data unavailable") || v.includes("n/a") || v === "--" || v === "—") return false;
  if (v === "0" || v.startsWith("0 of 0")) return false;
  return true;
}

function computeWins(brief: GovernorBrief | null): BriefItem[] {
  const items: BriefItem[] = [];

  for (const concern of (brief?.topConcerns ?? []).filter(
    (c) => c.status === "stable" && isWinnableMetric(c.metricValue),
  )) {
    items.push({
      id: `win-${concern.id}`,
      headline: `${concern.label}: stable`,
      why: concern.summary || "Reported stable by its source.",
      source: concern.sources?.[0] ?? "Governor brief",
      action: "Tell the press",
      actionType: "frame_media",
    });
    if (items.length >= 3) break;
  }

  return items.slice(0, 3);
}

function ActionButton({ accent, item }: { accent: string; item: BriefItem }) {
  const [copied, setCopied] = useState(false);
  const handleClick = async () => {
    try {
      await navigator.clipboard.writeText(buildActionDraft(item));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked — silent
    }
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      title="Click to copy a draft to clipboard"
      className="block min-h-[28px] cursor-pointer py-1 text-left text-[11px] font-bold leading-4 first-letter:uppercase hover:underline focus-visible:outline focus-visible:outline-1"
      style={{ color: accent }}
    >
      {copied ? "Copied" : item.action}
    </button>
  );
}

type Verdict =
  | "CONFIRMED"
  | "UNDERSTATED"
  | "OVERSTATED"
  | "CALM"
  | "INSUFFICIENT";

interface RealityCheck {
  topic: string;
  narrativeCount: number;
  topHeadline?: string;
  measuredLabel: string;
  measuredStatus: ExecutiveStatus;
  verdict: Verdict;
  blurb: string;
}

function verdictAccent(v: Verdict): string {
  if (v === "CONFIRMED") return "var(--danger)";
  if (v === "UNDERSTATED") return "var(--cool)";
  if (v === "OVERSTATED") return "var(--warn)";
  if (v === "CALM") return "var(--success)";
  return "var(--dim)";
}

function verdictBlurb(v: Verdict): string {
  if (v === "CONFIRMED") return "Press and sensors agree. Speak first.";
  if (v === "UNDERSTATED") return "Sensors show more than the press reports.";
  if (v === "OVERSTATED") return "The press reports more than sensors show.";
  if (v === "CALM") return "Quiet on both sides.";
  return "Not enough to compare.";
}

function RealityCheckRow({ check }: { check: RealityCheck }) {
  const accent = verdictAccent(check.verdict);
  return (
    <div className="border-l-2 pl-2" style={{ borderLeftColor: accent }}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold first-letter:uppercase text-[var(--ink)]">
          {check.topic}
        </span>
        <span
          className="font-mono text-[11px] font-bold first-letter:uppercase"
          style={{ color: accent }}
        >
          {check.verdict.toLowerCase()}
        </span>
      </div>
      <div className="mt-1 grid grid-cols-[64px_1fr] gap-x-2 text-[11px] leading-4">
        <span className="font-bold first-letter:uppercase text-[var(--dim)]">
          Narrative
        </span>
        <span className="truncate text-[var(--muted)]">
          {check.narrativeCount} {check.narrativeCount === 1 ? "story" : "stories"}
          {check.topHeadline ? ` · "${truncate(check.topHeadline, 48)}"` : ""}
        </span>
        <span className="font-bold first-letter:uppercase text-[var(--dim)]">
          Measured
        </span>
        <span className="truncate text-[var(--muted)]">
          {check.measuredLabel} · {check.measuredStatus}
        </span>
      </div>
      <p
        className="mt-1 text-[11px] leading-4"
        style={{ color: accent }}
      >
        {check.blurb}
      </p>
    </div>
  );
}

interface TopicSpec {
  name: string;
  pattern: RegExp;
  measured(ops: OperationsDashboardResponse): {
    label: string;
    status: ExecutiveStatus;
  } | null;
}

/** A dead feed measures nothing, so it can neither confirm nor contradict the press. */
const isMeasured = (c: { sourceSummary?: { mode?: string } } | null | undefined) =>
  !!c && c.sourceSummary?.mode !== "degraded";

const REALITY_TOPICS: TopicSpec[] = [
  {
    name: "Marine safety",
    pattern: /(marine|ferry|boat|drown|wave|jellyfish|sea\b|ทะเล|เรือ|จม)/i,
    measured: (ops) =>
      isMeasured(ops.marineConstraint)
        ? {
            label: ops.marineConstraint.label,
            status: ops.marineConstraint.status,
          }
        : null,
  },
  {
    name: "Weather",
    pattern: /(storm|rain|flood|thunder|monsoon|พายุ|ฝน|น้ำท่วม)/i,
    measured: (ops) =>
      isMeasured(ops.weatherConstraint)
        ? {
            label: ops.weatherConstraint.condition || "Weather",
            status: ops.weatherConstraint.status,
          }
        : null,
  },
  {
    name: "Tourism flow",
    pattern:
      /(tourist|hotel|overstay|scam|visitor|airport|นักท่องเที่ยว|โรงแรม|หลอก)/i,
    measured: (ops) =>
      isMeasured(ops.airportDemand)
        ? {
            label: "Airport demand",
            status: ops.airportDemand.status,
          }
        : null,
  },
];

function computeRealityChecks(
  news: MultilingualNewsResponse | null,
  operations: OperationsDashboardResponse | null,
): RealityCheck[] {
  const allNews = news?.items ?? [];
  // Without any news there is nothing to compare; silence is not "0 stories".
  if (!operations || allNews.length === 0) return [];

  return REALITY_TOPICS.flatMap((topic) => {
    const measured = topic.measured(operations);
    if (!measured) return [];
    const matched = allNews.filter((n) =>
      topic.pattern.test(`${n.title} ${n.titleEn ?? ""}`),
    );
    const negativeCount = matched.filter(
      (n) => n.severity === "alert" || n.severity === "watch",
    ).length;
    const top =
      matched.find((n) => n.severity === "alert") ??
      matched.find((n) => n.severity === "watch") ??
      matched[0];

    let verdict: Verdict;
    if (matched.length === 0 && measured.status === "stable") {
      verdict = "CALM";
    } else if (negativeCount >= 2 && measured.status !== "stable") {
      verdict = "CONFIRMED";
    } else if (negativeCount < 2 && measured.status !== "stable") {
      verdict = "UNDERSTATED";
    } else if (negativeCount >= 3 && measured.status === "stable") {
      verdict = "OVERSTATED";
    } else {
      verdict = "INSUFFICIENT";
    }

    return [
      {
        topic: topic.name,
        narrativeCount: matched.length,
        topHeadline: top ? (top.titleEn ?? top.title) : undefined,
        measuredLabel: measured.label,
        measuredStatus: measured.status,
        verdict,
        blurb: verdictBlurb(verdict),
      },
    ];
  });
}

function computeHottestZone(
  news: MultilingualNewsResponse | null,
): { zone: string; count: number } | null {
  if (!news) return null;
  const all = news.items;
  if (all.length === 0) return null;
  const counts = new Map<string, number>();
  for (const item of all) {
    if (!item.zone) continue;
    if (item.severity === "stable") continue;
    counts.set(item.zone, (counts.get(item.zone) ?? 0) + 1);
  }
  let top: { zone: string; count: number } | null = null;
  for (const [zone, count] of counts) {
    if (!top || count > top.count) top = { zone, count };
  }
  return top && top.count >= 2 ? top : null;
}

function computeRisk(
  operations: OperationsDashboardResponse | null,
  marine?: MarineConditions | null,
): BriefItem | null {
  // A yellow flag now, with a bigger sea in the next 24 h, comes first.
  if (marine?.beachFlag === "yellow") {
    const peakWave = Math.max(...marine.forecastHourly.slice(0, 24).map((h) => h.waveHeight));
    if (peakWave > 1.5) {
      return {
        id: "risk-marine-swell",
        headline: `Sea up to ${peakWave.toFixed(1)} m in the next 24 h`,
        why: `Current ${marine.waveHeightM}m waves, ${marine.wavePeriodSec}s period. Put lifeguards in place early.`,
        source: "Open-Meteo Marine · Andaman forecast",
        action: "Put teams in place",
        actionType: "pre_position",
      };
    }
  }
  if (!operations) return null;
  const weather = operations.weatherConstraint;
  if (weather?.mode === "degraded" && weather.status !== "intervene") {
    return {
      id: "risk-weather-blind",
      headline: "No weather reading",
      why: weather.summary,
      source: weather.sourceSummary?.mode === "modeled" ? "Drill model" : "Open-Meteo / TMD",
      action: "Check by phone",
      actionType: "hold_posture",
    };
  }
  if (weather && weather.status !== "stable") {
    return {
      id: "risk-weather",
      headline: weather.condition || "Weather watch",
      why: weather.summary,
      source: weather.sourceSummary?.mode === "modeled" ? "Drill model" : "Open-Meteo / TMD",
      action: "Put teams in place",
      actionType: "pre_position",
    };
  }
  const marineConstraint = operations.marineConstraint;
  if (marineConstraint && marineConstraint.status !== "stable") {
    return {
      id: "risk-marine",
      headline: marineConstraint.label,
      why: marineConstraint.summary,
      source: marineConstraint.sourceSummary?.label ?? "Marine forecast",
      action: "Put teams in place",
      actionType: "pre_position",
    };
  }
  if (weather) {
    return {
      id: "risk-weather-stable",
      headline: weather.condition || "Conditions normal",
      why: weather.summary,
      source: weather.sourceSummary?.mode === "modeled" ? "Drill model" : "Open-Meteo / TMD",
      action: "Carry on as normal",
      actionType: "hold_posture",
    };
  }
  return null;
}

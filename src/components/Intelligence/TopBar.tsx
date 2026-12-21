"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Skeleton } from "../Skeleton";
import Image from "next/image";
import { assetPath, apiUrl } from "../../lib/asset-path";
import { TrendingUp, TrendingDown, Minus, Moon, Sun } from "lucide-react";
import type {
  ExecutiveStatus,
  GovernorBrief,
  GovernorNarrativeResponse,
  PhuketVisitorOriginsResponse,
} from "../../types/dashboard";
import { glancePresentation, type GlanceLang, type OperatorGlance } from "../../lib/phone-glance";

interface TopBarProps {
  brief: GovernorBrief | null;
  /** A named drill is on: every number is modelled. */
  drill?: boolean;
  visitorOrigins: PhuketVisitorOriginsResponse | null;
  operatorGlance?: OperatorGlance | null;
  glanceLang?: GlanceLang;
  onOpenManual: () => void;
  onOpenArchitecture: () => void;
  onOpenDataExplorer: () => void;
  onOpenModuleSelector?: () => void;
  isDark?: boolean;
  onToggleDark?: () => void;
}

function formatMainClock() {
  return new Date().toLocaleTimeString("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatLocalClock(timezone: string): string {
  try {
    return new Date().toLocaleTimeString("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "--:--";
  }
}

function statusClasses(status: ExecutiveStatus) {
  if (status === "intervene") {
    return "border-[#ef4444] bg-[rgba(239,68,68,0.08)] text-[var(--danger)]";
  }

  if (status === "watch") {
    return "border-[#f59e0b] bg-[rgba(245,158,11,0.08)] text-[var(--warn)]";
  }

  return "border-[var(--line)] bg-[rgba(15,111,136,0.05)] text-[var(--cool)]";
}

function GlanceLine({
  glance,
  lang,
}: {
  glance: TopBarProps["operatorGlance"];
  lang: GlanceLang;
}) {
  const view = glancePresentation(lang, glance ?? null);
  return (
    <div className="phone-glance w-full min-w-0 text-[var(--muted)]" lang={lang} title={view.aria} aria-label={view.aria}>
      <div className="truncate">{view.corridor}</div>
      <div data-glance-counts="" className="flex w-full min-w-0 gap-2 whitespace-nowrap tabular-nums">
        {view.counts.map((count) => (
          <span key={count} className="shrink-0">
            {count}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function TopBar({
  brief,
  visitorOrigins,
  operatorGlance,
  glanceLang = "en",
  onOpenManual,
  onOpenArchitecture,
  onOpenDataExplorer,
  onOpenModuleSelector,
  isDark,
  onToggleDark,
  drill = false,
}: TopBarProps) {
  const [time, setTime] = useState("");
  const [narrative, setNarrative] = useState<GovernorNarrativeResponse | null>(null);
  const [showNarrativeDetail, setShowNarrativeDetail] = useState(false);
  const [showAdminMenu, setShowAdminMenu] = useState(false);
  const [trendRange, setTrendRange] = useState<string>("30d");
  const [trendData, setTrendData] = useState<{
    dataPoints: { date: string; positivePct: number }[];
    changeFromStart: number | null;
    trend: string;
    source: string;
  } | null>(null);

  const adminMenuRef = useRef<HTMLDivElement | null>(null);

  const loadTrend = async (range: string) => {
    try {
      const res = await fetch(apiUrl(`/api/governor/trend?range=${range}`));
      if (res.ok) setTrendData(await res.json());
    } catch { /* silent */ }
  };

  useEffect(() => {
    const tick = () => {
      setTime(formatMainClock());
    };

    tick();
    const clockInterval = setInterval(tick, 1000);

    return () => {
      clearInterval(clockInterval);
    };
  }, []);

  useEffect(() => {
    const loadNarrative = async () => {
      try {
        const res = await fetch(apiUrl("/api/governor/popularity"));
        if (res.ok) {
          const data = (await res.json()) as GovernorNarrativeResponse;
          if (data && typeof data.mentionCount === "number") {
            setNarrative(data);
          }
        }
      } catch { /* silent */ }
    };
    void loadNarrative();
    const interval = setInterval(() => {
      void loadNarrative();
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        showAdminMenu &&
        adminMenuRef.current &&
        !adminMenuRef.current.contains(event.target as Node)
      ) {
        setShowAdminMenu(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [showAdminMenu]);

  const feederOrigins = visitorOrigins?.origins ?? [];
  const visitorOriginSourceLabel =
    visitorOrigins?.sources.join(" / ") ?? "Curated Phuket feeder ranking";

  return (
    <header className="phone-topbar max-h-14 shrink-0 border-b border-[var(--line)] bg-[var(--bg-raised)] px-3 py-1 sm:max-h-none sm:px-5 sm:py-1.5 wall:py-2">
      <div className="flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Title + posture */}
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          {/* Logos */}
          <div className="phone-hide-logos hidden sm:flex items-center gap-1.5 shrink-0">
            <Image
              src={assetPath("/logos/slic.jpg")}
              alt="SLIC"
              width={50}
              height={24}
              className="h-6 wall:h-10 w-auto"
            />
            <Image
              src={assetPath("/logos/depa.jpg")}
              alt="depa"
              width={50}
              height={24}
              className="h-6 wall:h-10 w-auto"
            />
            <Image
              src={assetPath("/logos/smart-city-thailand.jpg")}
              alt="Smart City Thailand"
              width={70}
              height={24}
              className="h-6 wall:h-10 w-auto"
            />
          </div>
          <div className="hidden h-8 w-[1px] bg-[var(--line)] sm:block" />
          <div className="w-full min-w-0 xl:w-auto">
            <div className="phone-topbar-version truncate text-[11px] font-bold first-letter:uppercase text-[var(--dim)] wall:text-[13px]">Phuket Dashboard v7.0</div>
            <GlanceLine glance={operatorGlance} lang={glanceLang} />
            <div className="phone-war-title truncate text-[13px] font-bold tracking-tight text-[var(--ink)] wall:text-[20px] wall:leading-normal">
              Governor War Room
            </div>
          </div>
          <div className="hidden h-8 w-[1px] bg-[var(--line)] sm:block" />
          <div className="hidden items-center gap-1.5 border border-[var(--line)] px-2 py-1 lg:flex">
            <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">Posture</span>
            <span
              role="status"
              className={`border px-1.5 py-0.5 text-[11px] font-bold first-letter:uppercase ${statusClasses(
                brief?.posture.level ?? "watch",
              )}`}
            >
              {brief?.posture.label ?? "Waiting"}
            </span>
          </div>
          {/* Press tone. GDELT scores article tone; it is not an approval poll. */}
          {narrative && (
            <div className="relative hidden lg:block">
              <button
                type="button"
                onClick={() => {
                  setShowNarrativeDetail(!showNarrativeDetail);
                  if (!showNarrativeDetail && !trendData) loadTrend(trendRange);
                }}
                className="flex items-center gap-2 border border-[var(--line)] px-2.5 py-1 transition-colors hover:border-[var(--line-bright)]"
                title="Share of news articles about the governor with a positive tone (GDELT). Not a poll."
              >
                <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">Press tone</span>
                <div className="flex items-center gap-1.5">
                  <span className={`text-[13px] font-mono font-bold ${
                    !narrative.freshness.isFresh || narrative.positivePct == null
                      ? "text-[var(--dim)]"
                      : narrative.positivePct >= 50 ? "text-[var(--success)]" : "text-[var(--danger)]"
                  }`}>
                    {narrative.freshness.isFresh ? `${narrative.positivePct ?? "--"}%` : "n/a"}
                  </span>
                  {narrative.trend === "rising" ? (
                    <TrendingUp size={10} className="text-[var(--success)]" />
                  ) : narrative.trend === "declining" ? (
                    <TrendingDown size={10} className="text-[var(--danger)]" />
                  ) : (
                    <Minus size={10} className="text-[var(--dim)]" />
                  )}
                </div>
              </button>

              {/* Dropdown: tone trend chart + articles */}
              {showNarrativeDetail && (
                <div className="absolute left-0 top-full z-50 mt-1 w-80 border border-[var(--line)] bg-[var(--bg-raised)]">
                                    <div className="px-3 py-2 border-b border-[var(--line)]">
                    <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                      Press tone about the governor
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className={`text-[28px] font-mono font-bold ${
                        narrative.positivePct == null
                          ? "text-[var(--dim)]"
                          : narrative.positivePct >= 50 ? "text-[var(--success)]" : "text-[var(--danger)]"
                      }`}>
                        {narrative.positivePct ?? "--"}%
                      </span>
                      {trendData?.changeFromStart != null && (
                        <span className={`text-[11px] font-mono font-bold ${
                          trendData.changeFromStart > 0 ? "text-[var(--success)]" : trendData.changeFromStart < 0 ? "text-[var(--danger)]" : "text-[var(--dim)]"
                        }`}>
                          {trendData.changeFromStart > 0 ? "+" : ""}{trendData.changeFromStart}%
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--dim)]">
                      Positive share of {narrative.mentionCount} articles scored by GDELT. Not a poll.
                    </div>
                    <div className="mt-1.5 flex gap-2 text-[11px] font-bold first-letter:uppercase">
                      <span className="text-[var(--success)]">{narrative.positivePct ?? "--"}% pos</span>
                      <span className="text-[var(--dim)]">{narrative.neutralPct ?? "--"}% neutral</span>
                      <span className="text-[var(--danger)]">{narrative.negativePct ?? "--"}% neg</span>
                    </div>
                  </div>

                  {/* Sparkline chart */}
                  <div className="px-3 py-2 border-b border-[var(--line)]">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                        Trend
                      </span>
                      <div className="flex gap-1">
                        {(["7d", "30d", "90d"] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setTrendRange(r); loadTrend(r); }}
                            className={`px-1.5 py-0.5 text-[11px] font-bold first-letter:uppercase border transition-colors ${
                              trendRange === r
                                ? "border-[var(--ink)] text-[var(--ink)]"
                                : "border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)]"
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                    {trendData && trendData.dataPoints.length > 1 ? (
                      <ToneSparkline data={trendData.dataPoints} />
                    ) : (
                      <div className="h-[60px] flex items-center justify-center text-[11px] text-[var(--dim)]">
                        {trendData ? "No history stored yet" : <Skeleton width="100%" height="60px" />}
                      </div>
                    )}
                  </div>

                  {/* Articles */}
                  {narrative.articles.length > 0 && (
                    <div className="max-h-40 overflow-y-auto px-3 py-2 space-y-1.5">
                      {narrative.articles.slice(0, 5).map((art) => (
                        <a
                          key={art.url}
                          href={art.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block border-l-2 pl-2 py-0.5 hover:bg-[rgba(15,111,136,0.04)] transition-colors"
                          style={{
                            borderColor: art.tone === "positive" ? "var(--success)" : art.tone === "negative" ? "var(--danger)" : "var(--line)",
                          }}
                        >
                          <div className="text-[11px] font-semibold text-[var(--ink)] leading-4 line-clamp-2">{art.title}</div>
                          <div className="text-[11px] text-[var(--dim)] first-letter:uppercase mt-0.5">{art.source}</div>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Clock + utils */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          {drill && (
            <span className="border border-[var(--warn)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--warn)] wall:text-[20px]">
              Drill<span className="hidden sm:inline">: modelled data</span>
            </span>
          )}
          <div className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="font-mono text-[13px] font-bold tracking-normal text-[var(--ink)] wall:text-[28px] sm:text-[20px] sm:tracking-tighter">
              {time || "--:--:--"}
            </span>
            <span className="hidden font-mono text-[11px] first-letter:uppercase text-[var(--dim)] wall:text-[13px] sm:inline">
              ICT
            </span>
          </div>
          <div className="hidden h-6 w-[1px] bg-[var(--line)] sm:block" />
          {onToggleDark && (
            <button
              type="button"
              onClick={onToggleDark}
              className="hidden border border-[var(--line)] px-2 py-1 text-[var(--dim)] transition-colors hover:text-[var(--ink)] sm:block"
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            >
              {isDark ? <Sun size={12} /> : <Moon size={12} />}
            </button>
          )}
          <Link
            href="/walkthrough"
            className="hidden border border-[var(--cool)] bg-[rgba(15,111,136,0.06)] px-2.5 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--cool)] transition-colors hover:bg-[var(--cool)] hover:text-white sm:flex sm:items-center sm:gap-1.5"
            title="Location Scout 3D: manga line-art walkthrough of Phuket Old Town & Patong"
          >
            <span>探</span>
            <span>Location Scout 3D</span>
          </Link>
          <Link
            href="/showcase"
            className="hidden border border-[var(--line)] px-2.5 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--dim)] transition-colors hover:border-[var(--line-bright)] hover:text-[var(--ink)] sm:block"
            title="Showcase: design notes and drill scenarios"
          >
            Showcase
          </Link>
          <div ref={adminMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowAdminMenu((current) => !current)}
              aria-expanded={showAdminMenu}
              aria-haspopup="menu"
              data-control-classification="opens panel"
              className="tap-44 border border-[var(--line)] px-2 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--ink)] transition-colors hover:border-[var(--line-bright)] hover:bg-[rgba(17,17,17,0.04)] sm:px-2.5"
            >
              Admin
            </button>
            {showAdminMenu && (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-1 min-w-[180px] border border-[var(--line)] bg-[var(--bg-raised)] p-1.5"
              >
                <Link
                  href="/walkthrough"
                  onClick={() => setShowAdminMenu(false)}
                  role="menuitem"
                  className="block w-full border border-transparent px-2 py-1.5 text-left text-[11px] font-medium text-[var(--cool)] transition-colors hover:border-[var(--line)] hover:bg-[rgba(15,111,136,0.06)]"
                >
                  探 Location Scout 3D Walkthrough
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminMenu(false);
                    onOpenManual();
                  }}
                  role="menuitem"
                  data-control-classification="opens panel"
                  className="block w-full border border-transparent px-2 py-1.5 text-left text-[11px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line)] hover:bg-[rgba(17,17,17,0.03)]"
                >
                  Manual
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminMenu(false);
                    onOpenArchitecture();
                  }}
                  role="menuitem"
                  data-control-classification="opens panel"
                  className="block w-full border border-transparent px-2 py-1.5 text-left text-[11px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line)] hover:bg-[rgba(17,17,17,0.03)]"
                >
                  Architecture
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdminMenu(false);
                    onOpenDataExplorer();
                  }}
                  role="menuitem"
                  data-control-classification="opens panel"
                  className="block w-full border border-transparent px-2 py-1.5 text-left text-[11px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line)] hover:bg-[rgba(17,17,17,0.03)]"
                >
                  Data Explorer
                </button>
                {onOpenModuleSelector && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdminMenu(false);
                      onOpenModuleSelector();
                    }}
                    role="menuitem"
                    data-control-classification="opens panel"
                    className="block w-full border border-transparent px-2 py-1.5 text-left text-[11px] font-medium text-[var(--ink)] transition-colors hover:border-[var(--line)] hover:bg-[rgba(17,17,17,0.03)]"
                  >
                    Toolkit
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Feeder markets + scrolling news ticker */}
      <div className="mt-1 hidden min-w-0 items-center gap-2 overflow-x-auto border-t border-[var(--line)] pt-1 lg:flex">
        <span className="shrink-0 text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
          Feeder markets
        </span>
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto no-scrollbar">
          {feederOrigins.length > 0 ? (
            feederOrigins.map((origin) => {
              const localTime = origin.timezone ? formatLocalClock(origin.timezone) : "";
              return (
                <div
                  key={origin.countryCode}
                  className="flex shrink-0 items-center gap-1.5 border border-[var(--line)] px-1.5 py-0.5"
                  title={`${origin.country} · local time ${localTime}${origin.timezoneShort ? ` ${origin.timezoneShort}` : ""}`}
                >
                  <Image
                    src={assetPath(origin.logo)}
                    alt={origin.country}
                    width={12}
                    height={12}
                    className="h-3 w-3"
                  />
                  <div className="leading-tight">
                    <div className="text-[11px] font-semibold text-[var(--ink)]">
                      {origin.rank}. {origin.country}
                    </div>
                    <div className="text-[11px] font-mono text-[var(--dim)]">
                      {origin.gdpPerCapitaUsd
                        ? `GDP $${Math.round(origin.gdpPerCapitaUsd / 1000)}k each${origin.year ? `, ${origin.year}` : ""}`
                        : "GDP n/a"}
                    </div>
                  </div>
                  {origin.timezone && (
                    <div className="border-l border-[var(--line)] pl-1.5 leading-tight">
                      <div className="font-mono text-[11px] font-bold text-[var(--ink)] tabular-nums">
                        {localTime}
                      </div>
                      <div className="font-mono text-[11px] first-letter:uppercase text-[var(--dim)]">
                        {origin.timezoneShort}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <Skeleton width="180px" height="18px" />
          )}
        </div>
        <span className="ml-auto shrink-0 text-[11px] first-letter:uppercase text-[var(--dim)]">
          {visitorOriginSourceLabel}
        </span>
      </div>
    </header>
  );
}

/** SVG sparkline for the press-tone trend */
function ToneSparkline({ data }: { data: { date: string; positivePct: number }[] }) {
  const W = 260;
  const H = 60;
  const PAD = 4;

  const pcts = data.map((d) => d.positivePct);
  const minVal = Math.min(...pcts) - 3;
  const maxVal = Math.max(...pcts) + 3;
  const range = maxVal - minVal || 1;

  const points = data.map((d, i) => {
    const x = PAD + (i / (data.length - 1)) * (W - 2 * PAD);
    const y = H - PAD - ((d.positivePct - minVal) / range) * (H - 2 * PAD);
    return `${x},${y}`;
  });

  const last = data[data.length - 1];
  const lastX = W - PAD;
  const lastY = H - PAD - ((last.positivePct - minVal) / range) * (H - 2 * PAD);
  const isPositive = last.positivePct >= 50;

  // Area fill
  const areaPoints = `${PAD},${H - PAD} ${points.join(" ")} ${lastX},${H - PAD}`;

  return (
    <svg width={W} height={H} className="w-full" viewBox={`0 0 ${W} ${H}`}>
      {/* 50% reference line */}
      <line
        x1={PAD} y1={H - PAD - ((50 - minVal) / range) * (H - 2 * PAD)}
        x2={W - PAD} y2={H - PAD - ((50 - minVal) / range) * (H - 2 * PAD)}
        stroke="var(--line)" strokeDasharray="2,2"
      />
      <text
        x={W - PAD - 1} y={H - PAD - ((50 - minVal) / range) * (H - 2 * PAD) - 2}
        textAnchor="end" className="fill-[var(--dim)]" fontSize={7}
      >
        50%
      </text>
      {/* Area */}
      <polygon points={areaPoints} fill={isPositive ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.1)"} />
      {/* Line */}
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={isPositive ? "var(--success)" : "var(--danger)"}
        strokeWidth={1.5}
      />
      {/* Current dot */}
      <circle cx={lastX} cy={lastY} r={3} fill={isPositive ? "var(--success)" : "var(--danger)"} />
      <text
        x={lastX - 4} y={lastY - 5}
        textAnchor="end" fontSize={8} fontWeight="bold"
        className={isPositive ? "fill-[var(--success)]" : "fill-[var(--danger)]"}
      >
        {last.positivePct}%
      </text>
    </svg>
  );
}

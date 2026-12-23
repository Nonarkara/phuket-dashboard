"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import type {
  CityVibesResponse,
  DisasterFeedResponse,
  ExecutiveStatus,
  GovernorBrief,
  MarineStatusResponse,
  MediaWatchResponse,
} from "../../types/dashboard";

interface SignalTickerProps {
  brief: GovernorBrief | null;
  marine: MarineStatusResponse | null;
  cityVibes: CityVibesResponse | null;
  mediaWatch: MediaWatchResponse | null;
  disaster?: DisasterFeedResponse | null;
  cameraCount?: number;
  /** Single scrolling row that stays inside a 56px phone dock. */
  scroll?: boolean;
}

const LEVEL_WORD: Record<ExecutiveStatus, string> = { intervene: "act", watch: "watch", stable: "calm" };

function toneFromStatus(status: ExecutiveStatus) {
  if (status === "intervene") return "up";
  if (status === "watch") return "neutral";
  return "down";
}

export default function SignalTicker({
  brief,
  marine,
  cityVibes,
  mediaWatch,
  disaster,
  cameraCount,
  scroll = false,
}: SignalTickerProps) {
  const is4K = useWarRoomScale();
  // A place is named only when something was read there, beside the reading that matters.
  const topMarine = marine?.corridors.find(
    (c) => c.alerts.length > 0 || c.waveHeightMeters != null || c.gustSpeedKph != null || c.windSpeedKph != null,
  );
  const wave = topMarine?.waveHeightMeters;
  const gust = topMarine?.gustSpeedKph;
  const wind = topMarine?.windSpeedKph;
  const waveText = wave != null && `waves ${wave.toFixed(1)} m`;
  const gustText = gust != null && `gusts ${Math.round(gust)} km/h`;
  const windText = wind != null && `wind ${Math.round(wind)} km/h`;
  const seaReading =
    (topMarine?.alerts.length && "sea notice") ||
    ((wave ?? 0) >= 1.5 && waveText) ||
    ((gust ?? 0) >= 30 && gustText) ||
    ((wind ?? 0) >= 20 && windText) ||
    waveText || gustText || windText || "n/a";
  // "None" needs an answer from every area.
  const readZone = cityVibes?.zones.every((zone) => zone.pulseIndex != null) ? cityVibes.zones[0] : undefined;
  const topVibe = cityVibes?.zones.find((zone) => zone.pulseIndex != null && zone.status !== "stable");
  const readZones = cityVibes?.zones.filter((zone) => zone.pulseIndex != null).length ?? 0;
  const topMood = mediaWatch
    ? [...mediaWatch.peopleTalkAbout, ...mediaWatch.peopleShare].sort((left, right) => {
        const weight = { intervene: 3, watch: 2, stable: 1 } as const;
        return weight[right.status] - weight[left.status];
      })[0]
    : null;

  // A silent feed is "n/a", never "clear" or "normal".
  const alertsKnown = Boolean(disaster && (disaster.alerts.length > 0 || disaster.freshness?.isFresh));
  const freshMarine = marine?.corridors.filter((c) => c.freshness?.isFresh) ?? [];

  const coreItems = [
    {
      id: "posture",
      label: "Status",
      value: brief?.posture.label ?? "Waiting",
      delta: brief ? LEVEL_WORD[brief.posture.level] : "n/a",
      tone: brief ? toneFromStatus(brief.posture.level) : ("neutral" as const),
    },
    {
      id: "marine",
      label: "Sea",
      value: topMarine?.label ?? "n/a",
      delta: seaReading,
      tone: toneFromStatus(topMarine?.status ?? "watch"),
    },
    {
      id: "city-vibe",
      // Cameras, press, aircraft, weather and incidents. It holds no crowd count, so it is not "busiest".
      label: "Area to watch",
      value: topVibe?.label ?? (readZone ? "None" : "n/a"),
      delta:
        topVibe?.pulseIndex != null
          ? `score ${topVibe.pulseIndex}`
          : readZone ? LEVEL_WORD.stable : "n/a",
      tone: toneFromStatus((topVibe ?? readZone)?.status ?? "watch"),
    },
    {
      id: "mood",
      label: "In the news",
      value: topMood?.zone ?? "n/a",
      delta: topMood?.kind ?? "n/a",
      tone: toneFromStatus(topMood?.status ?? "watch"),
    },
  ];

  // Extra metrics for 4K war room display
  const extraItems = [
    {
      id: "alerts",
      label: "Alerts",
      value: !alertsKnown
        ? "n/a"
        : disaster?.alerts.length
          ? `${disaster.alerts.length} active`
          : "None",
      delta: !alertsKnown
        ? "n/a"
        : disaster?.alerts.some((a) => a.severity === "intervene") ? "warning" : "clear",
      tone: !alertsKnown
        ? "neutral" as const
        : disaster?.alerts.length ? "up" as const : "down" as const,
    },
    {
      id: "cameras",
      label: "CCTV",
      value: cameraCount === undefined ? "n/a" : `${cameraCount} live`,
      delta: cameraCount === undefined ? "n/a" : cameraCount > 0 ? "online" : "offline",
      tone: cameraCount && cameraCount > 0 ? "down" as const : "neutral" as const,
    },
    {
      id: "corridors",
      label: "Marine zones",
      value: freshMarine.length ? `${freshMarine.length} zones` : "n/a",
      delta: !freshMarine.length
        ? "n/a"
        : freshMarine.some((c) => c.status === "intervene")
          ? "alert"
          : freshMarine.some((c) => c.status === "watch") ? "watch" : "normal",
      tone: !freshMarine.length
        ? "neutral" as const
        : freshMarine.some((c) => c.status === "intervene")
          ? "up" as const
          : freshMarine.some((c) => c.status === "watch") ? "neutral" as const : "down" as const,
    },
    {
      id: "vibes",
      label: "Tourism pulse",
      value: readZones
        ? `${readZones} zones`
        : "n/a",
      delta: topVibe?.pulseIndex != null
        ? topVibe.pulseIndex > 70 ? "high" : "moderate"
        : "n/a",
      tone: topVibe?.pulseIndex == null
        ? "neutral" as const
        : topVibe.pulseIndex > 70 ? "up" as const : "down" as const,
    },
  ];

  const items = is4K ? [...coreItems, ...extraItems] : coreItems;

  return (
    <section
      aria-live="polite"
      className={
        scroll
          ? "no-scrollbar flex h-full min-h-0 w-full min-w-0 max-w-full items-center overflow-x-auto bg-[var(--bg-raised)]"
          : "no-scrollbar flex h-[48px] overflow-x-auto bg-[var(--bg-raised)] wall:h-[48px] sm:grid sm:h-[28px] sm:grid-cols-2 sm:overflow-visible sm:bg-[var(--bg-surface)] lg:grid-cols-4 wall:grid-cols-[1.7fr_1.2fr_1fr_1.2fr_1fr_1fr_1.2fr_1.3fr]"
      }
    >
      {items.map((item) => {
        const toneClass =
          item.tone === "up"
            ? "text-[var(--warn)]"
            : item.tone === "down"
              ? "text-[var(--cool)]"
              : "text-[var(--dim)]";
        const Icon =
          item.tone === "up"
            ? ArrowUpRight
            : item.tone === "down"
              ? ArrowDownRight
              : ArrowRight;

        return (
          <div
            key={item.id}
            className="flex w-max shrink-0 items-center justify-between gap-2 border-r border-[var(--line)] px-3 last:border-r-0 sm:w-auto sm:min-w-0 sm:px-4 wall:gap-1 wall:px-3"
          >
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <span className="whitespace-nowrap text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                {item.label}
              </span>
              <span className="truncate font-mono text-[11px] font-bold tabular-nums text-[var(--ink)] sm:text-[13px]">
                {item.value}
              </span>
            </div>
            <div
              className={`flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums ${toneClass}`}
            >
              <Icon size={is4K ? 14 : 10} />
              <span className="truncate">{item.delta}</span>
            </div>
          </div>
        );
      })}
    </section>
  );
}

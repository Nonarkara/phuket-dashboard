"use client";

// Left bar of the Lopburi war room — social listening stream.
// Same slot and format as the Phuket dashboard's news sidebar:
// header + source badge, filter buttons, feed cards, footer counts —
// with a sentiment split bar and trending-topic chips on top.

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Radio } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import { SkeletonRow } from "../Skeleton";
import { buildScenarioUrl, fetchJsonOrNull } from "../../lib/client-requests";
import type {
  SocialChannel,
  SocialMention,
} from "../../types/lopburi";
import type { LopburiSocialResponse } from "../../lib/lopburi/social";

type ChannelFilter = "all" | SocialChannel;

const CHANNEL_META: Record<SocialChannel, { label: string; name: string }> = {
  "news-th": { label: "Thai", name: "Google News in Thai" },
  "news-en": { label: "English", name: "Google News in English" },
  gdelt: { label: "GDELT", name: "GDELT world news index" },
};

const SOURCE_BADGE: Record<LopburiSocialResponse["source"], string> = {
  live: "Live",
  scenario: "Drill data",
  unavailable: "No feed",
};

function sentimentDot(m: SocialMention) {
  if (m.sentiment === "negative") return "bg-[var(--danger)]";
  if (m.sentiment === "positive") return "bg-[var(--success)]";
  return "bg-[var(--dim)]";
}

function severityBorder(m: SocialMention) {
  if (m.severity === "alert") return "border-l-[var(--danger)]";
  if (m.severity === "watch") return "border-l-[var(--warn)]";
  return "border-l-[var(--line)]";
}

function formatTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function MentionCard({ item, is4K }: { item: SocialMention; is4K: boolean }) {
  return (
    <article
      className={`border-l-2 ${severityBorder(item)} px-3 py-2 transition-colors hover:bg-[rgba(15,111,136,0.05)]`}
      style={{ background: item.severity === "alert" ? "rgba(239,68,68,0.06)" : "transparent" }}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${sentimentDot(item)}`}
          title={`Sentiment: ${item.sentiment}, judged by keywords`}
        />
        <span
          className="border px-1 text-[11px] font-bold wall:px-1.5 wall:text-[13px]"
          style={{ color: item.categoryColor, borderColor: item.categoryColor }}
        >
          {item.category}
        </span>
        <span className="text-[11px] text-[var(--dim)] wall:text-[13px]" title={CHANNEL_META[item.channel].name}>
          {CHANNEL_META[item.channel].label}
        </span>
      </div>
      <div className="mt-1 text-[13px] font-semibold leading-5 text-[var(--ink)] wall:text-[16px] wall:leading-6" lang={item.lang}>
        {item.url ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--cool)] hover:underline underline-offset-2"
          >
            {item.title}
            <ExternalLink
              size={is4K ? 14 : 11}
              aria-label="Opens in a new tab"
              className="ml-1 inline-block text-[var(--dim)]"
            />
          </a>
        ) : (
          item.title
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--dim)] wall:text-[13px]">
        <span>{item.source}</span>
        {item.publishedAt && <span>{formatTime(item.publishedAt)}</span>}
      </div>
    </article>
  );
}

export default function SocialSidebar({ scenarioId }: { scenarioId: string | null }) {
  const [data, setData] = useState<LopburiSocialResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<ChannelFilter>("all");
  const [tick, setTick] = useState(0);
  const is4K = useWarRoomScale();

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const next = await fetchJsonOrNull<LopburiSocialResponse>(
        buildScenarioUrl("/api/lopburi/social", scenarioId),
      );
      if (cancelled) return;
      if (next) setData(next);
      setFailed(!next);
    };
    void load();
    const interval = setInterval(() => void load(), 3 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [scenarioId]);

  // Keep the relative-time labels fresh.
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30 * 1000);
    return () => clearInterval(id);
  }, []);
  void tick;

  const mentions = data?.mentions ?? [];
  const counts = data?.counts;
  const shown = filter === "all" ? mentions : mentions.filter((m) => m.channel === filter);
  const presentChannels = (Object.keys(CHANNEL_META) as SocialChannel[]).filter(
    (c) => (counts?.byChannel[c] ?? 0) > 0,
  );

  const total = counts?.total ?? 0;
  const noFeed = data?.source === "unavailable" || (!data && failed);
  const pctPos = total > 0 ? Math.round(((counts?.positive ?? 0) / total) * 100) : 0;
  const pctNeg = total > 0 ? Math.round(((counts?.negative ?? 0) / total) * 100) : 0;
  const pctNeu = Math.max(0, 100 - pctPos - pctNeg);

  return (
    <aside className="flex h-full w-full flex-col border-r border-[var(--line)] bg-[var(--bg-surface)] text-[var(--ink)] select-none">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--line)] px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio size={is4K ? 18 : 13} className="text-[var(--cool)]" />
            <div>
              <div className="text-[13px] font-bold text-[var(--ink)] wall:text-[20px]">Social listening</div>
              <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">News that names Lopburi</div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-0.5 text-[11px] wall:text-[13px]">
            {data && (
              <span className={data.source === "live" ? "live-badge" : "font-bold text-[var(--warn)]"}>
                {SOURCE_BADGE[data.source]}
              </span>
            )}
            {data?.generatedAt && (
              <span className="text-[var(--dim)]">
                {data.source === "unavailable" ? "tried" : "updated"} {formatTime(data.generatedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Sentiment split bar */}
        {counts && total > 0 && (
          <div className="mt-2">
            <div className="flex h-1.5 w-full overflow-hidden border border-[var(--line)]">
              <div style={{ width: `${pctPos}%` }} className="bg-[var(--success)]" />
              <div style={{ width: `${pctNeu}%` }} className="bg-[var(--line-bright)]" />
              <div style={{ width: `${pctNeg}%` }} className="bg-[var(--danger)]" />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--dim)] wall:text-[13px]">
              <span className="text-[var(--success)]">{pctPos}% positive</span>
              <span>{pctNeu}% neutral</span>
              <span className="text-[var(--danger)]">{pctNeg}% negative</span>
            </div>
          </div>
        )}

        {(counts?.alerts ?? 0) > 0 && (
          <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-[var(--danger)] wall:text-[13px]">
            <AlertTriangle size={is4K ? 14 : 11} /> {counts?.alerts} on floods or accidents
          </div>
        )}

        {/* Trending topics */}
        {data && data.topTopics.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {data.topTopics.map((t) => (
              <span
                key={t.label}
                className="border px-1 text-[11px] font-bold wall:px-1.5 wall:text-[13px]"
                style={{ color: t.color, borderColor: t.color }}
              >
                {t.label} {t.count}
              </span>
            ))}
          </div>
        )}

        {/* Channel filter */}
        {total > 0 && <div className="mt-2 flex flex-wrap gap-1">
          {(["all", ...presentChannels] as ChannelFilter[]).map((c) => {
            const active = filter === c;
            const n = c === "all" ? total : counts?.byChannel[c as SocialChannel] ?? 0;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setFilter(c)}
                aria-pressed={active}
                className={`flex min-h-[32px] items-center gap-1 border px-2 text-[11px] font-bold wall:text-[13px] transition-colors duration-150 ease-out ${
                  active
                    ? "border-[var(--ink)] bg-[rgba(17,17,17,0.05)] text-[var(--ink)]"
                    : "border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)]"
                }`}
              >
                {c === "all" ? "All" : CHANNEL_META[c as SocialChannel].label}
                <span className="font-normal">{n}</span>
              </button>
            );
          })}
        </div>}
      </div>

      {/* Mention feed */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {!data && !failed && (
          <div className="px-3 py-3">
            <SkeletonRow count={7} gap="14px" />
          </div>
        )}
        {noFeed ? (
          <p className="px-3 py-3 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
            No news feed is answering, so there is no count to show. Google News and GDELT are tried again every three minutes.
          </p>
        ) : (
          data && shown.length === 0 && (
            <p className="px-3 py-3 text-[13px] leading-5 text-[var(--muted)] wall:text-[16px] wall:leading-6">
              {total === 0 ? "The news feeds answered with no stories about Lopburi." : "No stories from this source."}
            </p>
          )
        )}
        <div className="divide-y divide-[var(--line)]">
          {shown.map((item, idx) => (
            <MentionCard key={`${item.id}-${idx}`} item={item} is4K={is4K} />
          ))}
        </div>
      </div>

      {/* Footer */}
      {data && !noFeed && (
        <div className="shrink-0 border-t border-[var(--line)] px-3 py-1.5 text-[11px] text-[var(--dim)] wall:text-[13px]">
          {data.source === "scenario"
            ? `${total} modelled mentions for this drill, not real news`
            : `${total} mentions. Sentiment is judged by keywords.`}
        </div>
      )}
    </aside>
  );
}

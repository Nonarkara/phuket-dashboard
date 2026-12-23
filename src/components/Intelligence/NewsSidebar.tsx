"use client";
import { apiUrl } from "../../lib/asset-path";

import { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, Globe, Newspaper } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import { SkeletonRow } from "../Skeleton";
import {
  LANG_META, NEWS_LANGS,
  type NewsItem, type NewsLang, type NewsSeverity, type MultilingualNewsResponse,
} from "../../types/news";

type LangFilter = "all" | NewsLang;

function severityDot(sev: NewsSeverity) {
  if (sev === "alert") return "bg-[#ef4444]";
  if (sev === "watch") return "bg-[#f59e0b]";
  return "bg-[var(--cool)]";
}

function severityBorder(sev: NewsSeverity) {
  if (sev === "alert") return "border-l-[#ef4444]";
  if (sev === "watch") return "border-l-[#f59e0b]";
  return "border-l-[var(--line)]";
}

const CATEGORIES: [RegExp, string, boolean?][] = [
  [/accident|crash|kill|dead|death|injur|อุบัติเหตุ|เสียชีวิต/, "Accident", true],
  [/arrest|drug|crime|police|bust|raid|fraud|scam|จับกุม|ตำรวจ|ยาเสพติด/, "Crime", true],
  [/storm|flood|earthquake|tsunami|warning|fire|เตือน|พายุ|น้ำท่วม|ไฟไหม้/, "Disaster", true],
  [/airport|flight|airline|สนามบิน|เที่ยวบิน/, "Airport"],
  [/tourism|tourist|visitor|hotel|resort|ท่องเที่ยว|โรงแรม/, "Tourism"],
  [/governor|government|admin|budget|ผู้ว่า|รัฐบาล|งบประมาณ/, "Government"],
  [/traffic|road|transport|tuk.?tuk|จราจร|คมนาคม/, "Traffic"],
  [/weather|rain|monsoon|อากาศ|ฝน/, "Weather"],
  [/property|real.?estate|อสังหา/, "Property"],
];

/** Colour marks harm only. Everything else is a quiet word. */
function categorize(title: string): { label: string; color: string } {
  const t = title.toLowerCase();
  const hit = CATEGORIES.find(([re]) => re.test(t));
  return { label: hit?.[1] ?? "News", color: hit?.[2] ? "var(--danger)" : "var(--dim)" };
}

const FRESH_ALERT_MS = 3 * 24 * 60 * 60 * 1000;
const isFreshAlert = (i: NewsItem) =>
  i.severity === "alert" && !!i.publishedAt && Date.now() - Date.parse(i.publishedAt) < FRESH_ALERT_MS;

function formatNewsTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const now = Date.now();
    const diffMs = now - d.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHr = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    if (diffMin < 1) return "just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffHr < 24) return `${diffHr}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  } catch { return ""; }
}

function NewsItemCard({ item, is4K, rank }: { item: NewsItem; is4K: boolean; rank?: number }) {
  // Classify on the English rendering when we have one: the keyword table is
  // English+Thai only, so a Russian or Korean headline would otherwise always
  // fall through to the generic "NEWS" label.
  const cat = categorize(item.titleEn ?? item.title);

  // What the operator reads first. Thai stays Thai; everything else leads with the
  // English rendering when a translator has produced one.
  const lead = item.lang === "th" ? item.title : (item.titleEn ?? item.title);
  const showOriginal = lead !== item.title;
  const meta = LANG_META[item.lang];
  // Recency gradient: newer articles (rank 0-2) get a warm tint, fading to neutral
  const recencyBg = (() => {
    if (item.severity === "alert") return "rgba(239,68,68,0.06)";
    if (rank === undefined || rank > 8) return "transparent";
    if (rank <= 1) return "rgba(15,111,136,0.06)"; // freshest: cool tint
    if (rank <= 3) return "rgba(15,111,136,0.03)";
    if (rank <= 5) return "rgba(15,111,136,0.015)";
    return "transparent";
  })();
  return (
    <article
      className={`border-l-2 ${severityBorder(item.severity)} px-3 py-2 transition-colors hover:bg-[rgba(15,111,136,0.05)]`}
      style={{ background: recencyBg }}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`shrink-0 ${is4K ? "text-[13px]" : "text-[11px]"}`} title={meta?.name}>
              {meta?.flag}
            </span>
            <span className={`shrink-0 rounded-full ${severityDot(item.severity)} ${is4K ? "h-2.5 w-2.5" : "h-1.5 w-1.5"}`} />
            {cat.label !== "News" && cat.label !== item.zone && (
              <span
                className={`${is4K ? "text-[11px] px-1.5 py-0.5" : "text-[11px] px-1 py-px"} font-bold first-letter:uppercase border`}
                style={{ color: cat.color, borderColor: cat.color }}
              >
                {cat.label}
              </span>
            )}
            <span className={`text-[11px] font-bold first-letter:uppercase text-[var(--dim)]`}>
              {item.zone}
            </span>
          </div>
          <div className="mt-1">
            <div lang={item.lang === "th" ? "th" : showOriginal ? "en" : item.lang} className={`${is4K ? "text-[16px] leading-5" : "text-[13px] leading-[18px]"} font-semibold text-[var(--ink)]`}>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--cool)] hover:underline underline-offset-2">
                  {lead}
                </a>
              ) : lead}
            </div>
            {/* The headline as published. Kept visible so the operator can always see
                what was actually written, not only what a model made of it. */}
            {showOriginal && (
              <div
                className={`mt-0.5 ${is4K ? "text-[13px] leading-4" : "text-[11px] leading-[16px]"} text-[var(--muted)]`}
                lang={item.lang}
                dir={item.lang === "he" ? "rtl" : undefined}
              >
                {item.title}
              </div>
            )}
            {/* Thai is produced only for items an official has to act on. */}
            {item.titleTh && item.lang !== "th" && (
              <div className={`mt-0.5 ${is4K ? "text-[13px] leading-4" : "text-[11px] leading-[16px]"} text-[var(--muted)]`} lang="th">
                {item.titleTh}
              </div>
            )}
          </div>
          <div className={`mt-1 flex flex-wrap items-center gap-2 text-[11px] first-letter:uppercase text-[var(--dim)]`}>
            <span>{item.source}</span>
            {item.publishedAt && (
              <span className="font-mono">{formatNewsTime(item.publishedAt)}</span>
            )}
            {/* Provenance: never let a machine translation pass as the source text. */}
            {showOriginal && (
              <span
                className="font-mono"
                title={item.translation ? `Translated by ${item.translation.provider}` : "Not yet translated"}
              >
                {item.translation && item.translation.provider !== "source" ? "machine translation" : "untranslated"}
              </span>
            )}
          </div>
        </div>
        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open: ${lead}`}
            className="shrink-0 text-[var(--dim)] hover:text-[var(--ink)]"
          >
            <ExternalLink size={is4K ? 14 : 9} />
          </a>
        )}
      </div>
    </article>
  );
}

export default function NewsSidebar({ drill = false }: { drill?: boolean }) {
  const [data, setData] = useState<MultilingualNewsResponse | null>(null);
  const [langFilter, setLangFilter] = useState<LangFilter>("all");
  const [tick, setTick] = useState(0);
  const is4K = useWarRoomScale();

  useEffect(() => {
    const load = async (force: boolean) => {
      try {
        const url = `/api/news/multilingual?t=${Date.now()}${force ? "&fresh=1" : ""}`;
        const res = await fetch(apiUrl(url));
        if (res.ok) {
          setData(await res.json());
        }
      } catch {
        // silent
      }
    };

    void load(true);
    const interval = setInterval(() => { void load(false); }, 3 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // re-render the relative-time label every 30s so "Xm ago" stays accurate
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30 * 1000);
    return () => clearInterval(id);
  }, []);
  void tick;

  // With no feed the payload carries the epoch as its date. That is not an update from 1 January.
  const silent = data?.source === "unavailable" || data?.ok === false;
  const freshnessLabel = data?.generatedAt && !silent ? formatNewsTime(data.generatedAt) : "";
  const items = data?.items ?? [];

  const alertCount = items.filter(isFreshAlert).length;
  const watchCount = items.filter((i) => i.severity === "watch").length;
  // Languages actually present in this payload, in canonical order. Chips for feeds
  // that returned nothing would just be dead buttons.
  const presentLangs = NEWS_LANGS.filter((l) => items.some((i) => i.lang === l));

  // Sort by recency first (newest on top), alerts bumped to very top
  const sortItems = (list: NewsItem[]) =>
    [...list].sort((a, b) => {
      // Alerts from the last three days float to the top. Older ones are history.
      const alertOrder = Number(isFreshAlert(b)) - Number(isFreshAlert(a));
      if (alertOrder) return alertOrder;
      // Then by publication date (newest first). Undated items sort last rather
      // than to 1970 — Date.parse(null) is NaN and NaN comparisons poison a sort.
      const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
      const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
      return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
    });

  // At 4K: show dual columns (Thai left, International right)
  // At desktop: show combined filtered list
  if (is4K && data) {
    const thItems = sortItems(items.filter((i) => i.lang === "th"));
    const intlItems = sortItems(items.filter((i) => i.lang !== "th"));

    return (
      <aside className="flex h-full w-full flex-col border-r border-[var(--line)] bg-[var(--bg-surface)] text-[var(--ink)] select-none">
        {/* Header */}
        <div className="shrink-0 border-b border-[var(--line)] px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Newspaper size={18} className="text-[var(--cool)]" />
              <div>
                <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                  Eleven languages
                </div>
                <div className="text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                  News feed
                </div>
              </div>
            </div>
            <div className="flex flex-col items-end gap-0.5">
              
              {freshnessLabel && (
                <span className="text-[11px] font-mono first-letter:uppercase text-[var(--dim)]">
                  updated {freshnessLabel}
                </span>
              )}
            </div>
          </div>
          {(alertCount > 0 || watchCount > 0) && (
            <div className="mt-2 flex items-center gap-3 text-[11px] font-mono first-letter:uppercase">
              {alertCount > 0 && (
                <span className="flex items-center gap-1 text-[var(--danger)]">
                  <AlertTriangle size={12} /> {alertCount} alert
                </span>
              )}
              {watchCount > 0 && (
                <span className="flex items-center gap-1 text-[var(--warn)]">
                  <Globe size={12} /> {watchCount} watch
                </span>
              )}
            </div>
          )}
        </div>

        {silent && (
          <p className="px-4 py-2 text-[13px] text-[var(--muted)]">The news feed is not answering.</p>
        )}

        {/* Dual-column news */}
        <div className="flex-1 overflow-y-auto no-scrollbar flex">
          {/* Thai column */}
          <div className="flex-1 border-r border-[var(--line)]">
            <div className="px-3 py-2 border-b border-[var(--line)] bg-[rgba(15,111,136,0.03)]">
              <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">Thai news</span>
            </div>
            <div className="divide-y divide-[var(--line)]">
              {thItems.map((item, idx) => (
                <NewsItemCard key={`th-${item.id}-${idx}`} item={item} is4K={true} rank={idx} />
              ))}
            </div>
          </div>
          {/* International column */}
          <div className="flex-1">
            <div className="px-3 py-2 border-b border-[var(--line)] bg-[rgba(15,111,136,0.03)]">
              <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                International, {presentLangs.filter((l) => l !== "th").length} languages
              </span>
            </div>
            <div className="divide-y divide-[var(--line)]">
              {intlItems.map((item, idx) => (
                <NewsItemCard key={`intl-${item.id}-${idx}`} item={item} is4K={true} rank={idx} />
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-[var(--line)] px-4 py-2">
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
            {items.length} stories / {presentLangs.length} languages
            {data.awaitingTranslation > 0 && ` / ${data.awaitingTranslation} awaiting translation`}
          </div>
        </div>
      </aside>
    );
  }

  // ─── Standard desktop layout ───────────────────────────────────
  const sorted = sortItems(
    langFilter === "all" ? items : items.filter((i) => i.lang === langFilter),
  );

  return (
    <aside className="flex h-full w-full flex-col border-r border-[var(--line)] bg-[var(--bg-surface)] text-[var(--ink)] select-none">
      {/* Header */}
      <div className="shrink-0 border-b border-[var(--line)] px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper size={13} className="text-[var(--cool)]" />
            <div>
              <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                Eleven languages
              </div>
              <div className="text-[13px] font-bold tracking-[-0.02em] text-[var(--ink)]">
                News feed
              </div>
            </div>
          </div>
          <div className="flex flex-col items-end gap-0.5">
            
            {freshnessLabel && (
              <span className="text-[11px] font-mono first-letter:uppercase text-[var(--dim)]">
                updated {freshnessLabel}
              </span>
            )}
          </div>
        </div>

        {(alertCount > 0 || watchCount > 0) && (
          <div className="mt-1.5 flex items-center gap-2 text-[11px] font-mono first-letter:uppercase">
            {alertCount > 0 && (
              <span className="flex items-center gap-1 text-[var(--danger)]">
                <AlertTriangle size={8} /> {alertCount} alert
              </span>
            )}
            {watchCount > 0 && (
              <span className="flex items-center gap-1 text-[var(--warn)]">
                <Globe size={8} /> {watchCount} watch
              </span>
            )}
          </div>
        )}

        {/* Language filter — wraps, because 11 origin markets do not fit one row. */}
        {drill && (
          <p className="mt-1 text-[11px] font-bold text-[var(--warn)]">
            Real news, not part of the drill.
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1">
          {(["all", ...presentLangs] as LangFilter[]).map((lang) => {
            const active = langFilter === lang;
            const n = lang === "all" ? items.length : (data?.counts?.[lang] ?? 0);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => setLangFilter(lang)}
                aria-pressed={active}
                title={lang === "all" ? "All languages" : LANG_META[lang].name}
                className={`flex min-h-[32px] items-center gap-1 border px-2 py-0.5 text-[11px] font-bold first-letter:uppercase transition-colors duration-150 ease-out ${
                  active
                    ? "border-[var(--ink)] bg-[rgba(17,17,17,0.05)] text-[var(--ink)]"
                    : "border-[var(--line)] text-[var(--dim)] hover:text-[var(--ink)]"
                }`}
              >
                {lang === "all" ? "All" : `${LANG_META[lang].flag} ${LANG_META[lang].label}`}
                <span className="font-mono">{n}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* News items */}
      <div className="flex-1 overflow-y-auto no-scrollbar">
        {!data && (
          <div className="px-3 py-3">
            <SkeletonRow count={7} gap="14px" />
          </div>
        )}

        {data && sorted.length === 0 && (
          <div className="flex h-full items-center justify-center px-3">
            <span className="text-[11px] text-[var(--muted)]">
              {silent ? "The news feed is not answering." : "No recent stories in this language"}
            </span>
          </div>
        )}

        <div className="divide-y divide-[var(--line)]">
          {sorted.map((item, idx) => (
            <NewsItemCard key={`${item.id}-${idx}`} item={item} is4K={false} rank={idx} />
          ))}
        </div>
      </div>

      {/* Footer */}
      {data && (
        <div className="shrink-0 border-t border-[var(--line)] px-3 py-1.5">
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
            {items.length} stories / {presentLangs.length} languages
            {data.awaitingTranslation > 0 && ` / ${data.awaitingTranslation} awaiting translation`}
          </div>
        </div>
      )}
    </aside>
  );
}

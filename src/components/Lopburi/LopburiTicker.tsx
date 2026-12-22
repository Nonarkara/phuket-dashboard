"use client";

// Bottom signal ticker — same slot and marquee mechanics as the
// Phuket signal ticker. Streams flood telemetry, dam state, social
// alerts, and CCTV posture as one continuous line.

import { useMemo } from "react";
import type {
  CctvFeedResponse,
  LopburiFloodResponse,
} from "../../types/lopburi";
import type { LopburiSocialResponse } from "../../lib/lopburi/social";
import { POSTURE_COLOR, sentenceCase, STATUS_COLOR } from "./format";

interface TickerItem {
  text: string;
  color: string;
}

export default function LopburiTicker({
  flood,
  social,
  cctv,
}: {
  flood: LopburiFloodResponse | null;
  social: LopburiSocialResponse | null;
  cctv: CctvFeedResponse | null;
}) {
  const items = useMemo<TickerItem[]>(() => {
    const out: TickerItem[] = [];

    if (flood) {
      const { basinPosture, headline } = flood.summary;
      const drill = flood.source === "scenario" ? "Drill, modelled: " : "";
      out.push({
        text: `${drill}Basin ${basinPosture}. ${headline}`,
        color: basinPosture === "normal" ? "var(--ink)" : POSTURE_COLOR[basinPosture],
      });
      if (flood.dam) out.push({
        text: `${drill}Pa Sak Jolasid Dam ${flood.dam.storagePct}% full (${flood.dam.storageMcm} of ${flood.dam.capacityMcm} million m³), releasing ${flood.dam.releaseMcm} million m³ a day`,
        color: flood.dam.spillwayOpen ? "var(--warn)" : "var(--ink)",
      });
      for (const s of flood.stations.filter((x) => x.status === "critical" || x.status === "warning").slice(0, 4)) {
        out.push({
          text: `${drill}${sentenceCase(s.status)} at ${s.name} (${s.district}), ${s.capacityPct !== null ? `channel ${s.capacityPct}% full` : `${s.rainfall24h ?? "n/a"} mm of rain in 24 hours`}`,
          color: STATUS_COLOR[s.status],
        });
      }
    }

    if (social?.source === "unavailable") {
      out.push({ text: "No news feed is answering", color: "var(--dim)" });
    } else if (social) {
      const drill = social.source === "scenario";
      const { total, negative, positive, alerts } = social.counts;
      out.push({
        text: `${drill ? `Drill: ${total} modelled news mentions` : `${total} news mentions`}, ${negative} negative, ${positive} positive, ${alerts} on floods or accidents`,
        color: alerts > 0 ? "var(--warn)" : "var(--ink)",
      });
      for (const m of social.mentions.filter((x) => x.severity === "alert").slice(0, 3)) {
        out.push({ text: `${drill ? "Drill, modelled: " : ""}${m.category}. ${m.title}`, color: "var(--danger)" });
      }
    }

    if (cctv) {
      out.push({
        text:
          cctv.liveCount === 0
            ? `No cameras connected yet (${cctv.slots.length} planned)`
            : `${cctv.liveCount} cameras live, ${cctv.standbyCount} planned`,
        color: "var(--ink)",
      });
    }

    if (out.length === 0) {
      out.push({ text: "No flood, news or camera readings received yet", color: "var(--dim)" });
    }
    return out;
  }, [flood, social, cctv]);

  const row = (keyPrefix: string) => (
    <div className="flex shrink-0 items-center" aria-hidden={keyPrefix === "b"}>
      {items.map((item, i) => (
        <span key={`${keyPrefix}-${i}`} className="flex items-center whitespace-nowrap px-6 text-[11px] wall:text-[16px]" style={{ color: item.color }}>
          <span aria-hidden="true" className="mr-6 text-[var(--line-bright)]">{"///"}</span>
          {item.text}
        </span>
      ))}
    </div>
  );

  return (
    <div className="flex h-[30px] items-center wall:h-[40px] overflow-hidden border-t-0 bg-[var(--bg-surface)]">
      <div className="flex animate-marquee">
        {row("a")}
        {row("b")}
      </div>
    </div>
  );
}

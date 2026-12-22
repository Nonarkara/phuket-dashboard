"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { assetPath } from "../../lib/asset-path";
import type { PhuketVisitorOriginsResponse } from "../../types/dashboard";

function localClock(timezone: string) {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: timezone });
}

/** Where visitors come from, how rich that market is, and whether anyone there is awake to call. */
export default function FeederMarkets({ data }: { data: PhuketVisitorOriginsResponse | null }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const id = setInterval(() => redraw((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  if (!data?.origins.length) return null;

  return (
    <section className="border-b border-[var(--line)] px-4 py-3">
      <h3 className="text-[11px] font-bold text-[var(--dim)]">Where visitors come from</h3>
      <table className="mt-1.5 w-full text-left text-[11px] text-[var(--ink)]">
        <thead className="text-[var(--dim)]">
          <tr>
            <th className="font-normal">Market</th>
            <th className="text-right font-normal">GDP a head</th>
            <th className="text-right font-normal">Time there</th>
          </tr>
        </thead>
        <tbody>
          {data.origins.map((origin) => (
            <tr key={origin.countryCode} className="border-t border-[var(--line)]">
              <td className="py-1">
                <span className="mr-1.5 font-mono text-[var(--dim)]">{origin.rank}</span>
                <Image src={assetPath(origin.logo)} alt="" width={12} height={12} className="mr-1.5 inline h-3 w-3" />
                {origin.country}
              </td>
              <td className="py-1 text-right font-mono" title={origin.year ? `World Bank, ${origin.year}` : undefined}>
                {origin.gdpPerCapitaUsd ? `$${Math.round(origin.gdpPerCapitaUsd / 1000)}k` : "n/a"}
              </td>
              <td className="py-1 text-right font-mono tabular-nums">
                {origin.timezone ? localClock(origin.timezone) : "n/a"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1.5 text-[11px] text-[var(--dim)]">{data.sources.join(" / ")}</p>
    </section>
  );
}

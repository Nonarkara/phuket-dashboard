"use client";

// Camera strip under the top bar, same place as the Phuket ops control
// strip. With no camera connected it is one line. Once a camera is live,
// connected cameras show a refreshing snapshot and planned ones their owner.

import { useEffect, useState } from "react";
import { Cctv } from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import { SkeletonStrip } from "../Skeleton";
import type { CctvFeedResponse, CctvSlot } from "../../types/lopburi";

function SlotCard({
  slot,
  tick,
  is4K,
  onSelect,
}: {
  slot: CctvSlot;
  tick: number;
  is4K: boolean;
  onSelect: (slot: CctvSlot) => void;
}) {
  const live = slot.status === "live" && slot.snapshotUrl;
  return (
    <button
      type="button"
      onClick={() => onSelect(slot)}
      className={`flex shrink-0 flex-col border border-[var(--line)] text-left transition-colors hover:border-[var(--line-bright)] ${
        is4K ? "w-[280px]" : "w-[208px]"
      }`}
      title={slot.wiring.note}
    >
      <div className={`relative w-full overflow-hidden bg-[var(--bg-raised)] ${is4K ? "h-[104px]" : "h-[64px]"}`}>
        {live ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`${slot.snapshotUrl}${slot.snapshotUrl!.includes("?") ? "&" : "?"}t=${tick}`}
            alt={slot.label}
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] text-[var(--dim)] wall:text-[13px]">
            <Cctv size={is4K ? 22 : 14} />
            Not connected yet
          </div>
        )}
        {live && (
          <span className="absolute left-1 top-1 border border-[var(--danger)] bg-[var(--panel-strong)] px-1 text-[11px] font-bold text-[var(--danger)] wall:text-[13px]">
            Live
          </span>
        )}
      </div>
      <div className="px-2 py-1">
        <div className="text-[13px] font-semibold leading-4 text-[var(--ink)] wall:text-[16px] wall:leading-5">
          {slot.label}
        </div>
        <div className="mt-0.5 text-[11px] leading-4 text-[var(--dim)] wall:text-[13px]">
          {slot.district}, {slot.wiring.owner}
        </div>
      </div>
    </button>
  );
}

export default function CctvStrip({
  feed,
  onSelectSlot,
}: {
  feed: CctvFeedResponse | null;
  onSelectSlot: (slot: CctvSlot) => void;
}) {
  const is4K = useWarRoomScale();
  const [tick, setTick] = useState(() => Date.now());

  // Refresh wired snapshots once a minute.
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  if (!feed) {
    return (
      <div className="border-b border-[var(--line)] bg-[var(--bg-surface)]">
        <SkeletonStrip />
      </div>
    );
  }

  if (feed.liveCount === 0) {
    return (
      <p className="flex items-center gap-2 border-b border-[var(--line)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] text-[var(--muted)] wall:text-[16px]">
        <Cctv size={is4K ? 18 : 14} className="shrink-0 text-[var(--cool)]" />
        No cameras connected yet ({feed.slots.length} planned)
      </p>
    );
  }

  return (
    <div className="border-b border-[var(--line)] bg-[var(--bg-surface)]">
      <div className="flex items-stretch">
        <div className="flex shrink-0 flex-col justify-center border-r border-[var(--line)] px-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--dim)] wall:text-[13px]">
            <Cctv size={is4K ? 16 : 13} className="text-[var(--cool)]" /> Cameras
          </div>
          <div className="mt-0.5 text-[13px] text-[var(--ink)] wall:text-[16px]">{feed.liveCount} live</div>
          <div className="text-[11px] text-[var(--dim)] wall:text-[13px]">{feed.standbyCount} planned</div>
        </div>
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto no-scrollbar px-1.5 py-1.5">
          {feed.slots.map((slot) => (
            <SlotCard key={slot.id} slot={slot} tick={tick} is4K={is4K} onSelect={onSelectSlot} />
          ))}
        </div>
      </div>
    </div>
  );
}

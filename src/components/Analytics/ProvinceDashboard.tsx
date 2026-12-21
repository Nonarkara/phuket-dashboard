import { ExternalLink, Globe, TrendingUp, Video, X } from "lucide-react";
import type { ProvinceSelection } from "../../types/dashboard";

interface ProvinceDashboardProps {
    province: ProvinceSelection | null;
    onClose: () => void;
}

export default function ProvinceDashboard({ province, onClose }: ProvinceDashboardProps) {
  if (!province) return null;

  const signalCount = province.fatalities ?? 0;
  const summaryLine =
    province.notes ?? `${province.name} selected from the Phuket regional monitoring surface.`;
  const attentionLevel =
    signalCount >= 2 ? "Immediate review" : signalCount >= 1 ? "Elevated attention" : "Routine monitoring";
  const timingLabel = province.eventDate ? province.eventDate : "No fresh event timestamp";
  const sourceLabel =
    province.source
      ? `Source ${province.source}`
      : province.eventDate
        ? `Event ${province.eventDate}`
        : `Sector ${province.iso ?? province.name}`;
  const guidance = [
    "Read this place against rainfall, AQI, and transport overlays before escalating.",
    "Use the economy and briefing cards to see whether pressure is localized or regional.",
    province.externalUrl
      ? "Use the live source link below when you need direct visual confirmation."
      : "Use the map overlays to cross-check what sits immediately around this point.",
    province.eventDate
      ? `Latest logged signal: ${province.eventDate}.`
      : `Use ${province.name} as a geographic anchor for adjacent Phuket-region signals.`,
  ];

  return (
    <div className="fixed inset-x-4 bottom-14 z-[60] mx-auto w-[min(920px,calc(100vw-2rem))] border border-[var(--line-bright)] bg-[rgba(250,248,242,0.94)]">
      <div className="grid gap-4 px-4 py-4 lg:grid-cols-[minmax(0,1.35fr)_120px_120px_180px_auto] lg:items-start">
        <div className="min-w-0">
          <div className="eyebrow">Selected place</div>
          <h2 className="pt-1 text-[20px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {province.name}
          </h2>
          <p className="pt-1 text-[11px] font-mono first-letter:uppercase text-[var(--dim)]">
            {province.type ?? `Sector: ${province.iso ?? "Regional"}`}
          </p>
          {province.location ? (
            <p className="pt-1 text-[11px] font-mono first-letter:uppercase text-[var(--dim)]">
              {province.location}
            </p>
          ) : null}
          <p className="pt-3 text-[13px] leading-5 text-[var(--muted)]">{summaryLine}</p>
        </div>

        <div>
          <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
            Signals
          </div>
          <div
            className={`flex items-center gap-1 pt-1 font-mono text-[28px] font-semibold tracking-[-0.02em] ${
              signalCount > 0 ? "text-[var(--warn)]" : "text-[var(--cool)]"
            }`}
          >
            {signalCount}
            <TrendingUp size={12} />
          </div>
          <div className="text-[11px] text-[var(--dim)]">{attentionLevel}</div>
        </div>

        <div className="space-y-3 lg:border-l lg:border-[var(--line)] lg:pl-4">
          <div>
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Latest timestamp
            </div>
            <div className="pt-1 text-[11px] font-mono text-[var(--ink)]">
              {timingLabel}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Source
            </div>
            <div className="pt-1 text-[11px] leading-4 text-[var(--muted)]">
              {sourceLabel}
            </div>
          </div>
        </div>

        <button
          type="button"
          aria-label="Close province panel"
          onClick={onClose}
          className="inline-flex h-9 w-9 items-center justify-center border border-[var(--line)] text-[var(--muted)] transition-colors hover:border-[var(--line-bright)] hover:text-[var(--ink)]"
        >
          <X size={14} />
        </button>
      </div>

      {province.embedUrl ? (
        <div className="border-t border-[var(--line)] bg-black px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-[#ef4444] animate-pulse" />
              <span className="font-mono text-[11px] font-bold first-letter:uppercase text-white flex items-center gap-1.5">
                <Video size={11} className="text-[var(--danger)]" /> Live Webcam Stream
              </span>
            </div>
            {province.externalUrl ? (
              <a
                href={province.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-[#38bdf8] hover:underline inline-flex items-center gap-1"
              >
                External source <ExternalLink size={10} />
              </a>
            ) : null}
          </div>
          <div className="relative aspect-video w-full overflow-hidden border border-[rgba(255,255,255,0.15)] bg-black">
            <iframe
              src={province.embedUrl}
              title={province.name}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 border-t border-[var(--line)] px-4 py-3 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div className="grid gap-2 md:grid-cols-4">
          {guidance.map((item) => (
            <div
              key={item}
              className="border border-[var(--line)] px-3 py-2 text-[11px] leading-4 text-[var(--muted)]"
            >
              {item}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 border border-[var(--line)] px-3 py-2">
          <div className="flex items-center gap-2">
            <Globe size={12} className="text-[var(--cool)]" />
            <span className="text-[11px] font-mono first-letter:uppercase text-[var(--dim)]">
              {sourceLabel}
            </span>
          </div>
          {province.externalUrl ? (
            <a
              href={province.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[var(--line-bright)] px-2 py-1 text-[11px] font-semibold first-letter:uppercase text-[var(--ink)] transition-colors hover:border-[var(--cool)] hover:text-[var(--cool)]"
            >
              <ExternalLink size={11} />
              Open Source
            </a>
          ) : null}
        </div>
      </div>
    </div>
  );
}

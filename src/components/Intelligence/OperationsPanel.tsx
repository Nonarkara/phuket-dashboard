"use client";

import type { ReactNode } from "react";
import {
  AlertTriangle,
  BusFront,
  CloudRain,
  Ship,
  PlaneLanding,
  Route,
} from "lucide-react";
import { useWarRoomScale } from "../../hooks/useWarRoomScale";
import { SkeletonOpsPanel } from "../Skeleton";
import GovernorDailyBrief from "./GovernorDailyBrief";
import CityFacts from "./CityFacts";
import FeederMarkets from "./FeederMarkets";
import type {
  DemandSupplySnapshot,
  ExecutiveStatus,
  FeedMode,
  GovernorBrief,
  InterchangeTouchpoint,
  OperationalWeatherResponse,
  OperationsConstraint,
  OperationsDashboardResponse,
  PhuketVisitorOriginsResponse,
} from "../../types/dashboard";

function modeDotClass(mode: FeedMode | undefined | null): string {
  if (mode === "live") return "bg-[#22c55e]";
  if (mode === "modeled" || mode === "hybrid") return "bg-[#f59e0b]";
  if (mode === "degraded") return "bg-[#ef4444]";
  return "bg-[var(--line)]";
}

interface OperationsPanelProps {
  data: OperationsDashboardResponse | null;
  brief?: GovernorBrief | null;
  visitorOrigins?: PhuketVisitorOriginsResponse | null;
  unavailable?: boolean;
}

function statusTheme(status: ExecutiveStatus) {
  if (status === "intervene") {
    return {
      border: "border-[#ef4444]",
      text: "text-[var(--danger)]",
      bg: "bg-[rgba(239,68,68,0.08)]",
    };
  }

  if (status === "watch") {
    return {
      border: "border-[#f59e0b]",
      text: "text-[var(--warn)]",
      bg: "bg-[rgba(245,158,11,0.08)]",
    };
  }

  return {
    border: "border-[var(--line)]",
    text: "text-[var(--cool)]",
    bg: "bg-[rgba(15,111,136,0.06)]",
  };
}

function formatGeneratedAt(value: string) {
  return new Date(value).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Bangkok",
    hour12: false,
  });
}

function formatRate(value: number | null, unit: string) {
  if (value === null) return "n/a";
  return `${value.toLocaleString()} ${unit}`;
}

function modeLabel(mode: OperationsDashboardResponse["mode"]) {
  if (mode === "live") return "Live";
  if (mode === "modeled") return "Modelled";
  if (mode === "degraded") return "Partly down";
  return "Live and modelled";
}

function SnapshotCard({
  title,
  icon,
  snapshot,
}: {
  title: string;
  icon: ReactNode;
  snapshot: DemandSupplySnapshot;
}) {
  const theme = statusTheme(snapshot.status);
  // Passengers an hour are modelled, so they appear in drills. Live, the wall counts flights and buses.
  const modelled = snapshot.unit === "pax/hour" && snapshot.demandRate !== null;
  const headline = modelled ? snapshot.gapRate : (snapshot.demandRate ?? snapshot.supplyRate);
  return (
    <section className={`overflow-hidden border ${theme.border} ${theme.bg} px-3 py-3`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center border ${theme.border}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                {title}
              </span>
              <span
                title={`${snapshot.sourceSummary.mode} · ${snapshot.sourceSummary.label}`}
                aria-label={`${title} data state: ${snapshot.sourceSummary.mode}`}
                className={`h-1.5 w-1.5 rounded-full ${modeDotClass(snapshot.sourceSummary.mode)}`}
              />
            </div>
            <div className={`truncate text-[16px] font-bold tracking-tight ${theme.text}`}>
              {snapshot.label}
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-[20px] font-mono font-bold text-[var(--ink)]">
            {headline === null ? "n/a" : `${modelled && headline > 0 ? "+" : ""}${headline}`}
          </div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
            {modelled ? `gap ${snapshot.unit}` : headline === null ? "" : snapshot.unit}
          </div>
        </div>
      </div>
      {modelled && (
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-2 text-[11px]">
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Demand</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {formatRate(snapshot.demandRate, snapshot.unit)}
          </div>
        </div>
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Supply</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {formatRate(snapshot.supplyRate, snapshot.unit)}
          </div>
        </div>
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Window</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {snapshot.windowLabel}
          </div>
        </div>
      </div>
      )}
      <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">
        {snapshot.summary}
      </p>
      {snapshot.flights && snapshot.flights.length > 0 && (
        <table className="mt-2 w-full border-t border-[var(--line)] text-left text-[11px]">
          <caption className="sr-only">Next flights to land</caption>
          <tbody>
            {snapshot.flights.map((flight) => (
              <tr key={flight.flight} className="border-b border-[var(--line)] last:border-b-0">
                <td className="py-1 font-mono font-bold text-[var(--ink)]">{flight.time}</td>
                <td className="py-1 font-mono text-[var(--ink)]">{flight.flight}</td>
                <td className="py-1 text-[var(--muted)]">{flight.from}</td>
                <td className="py-1 text-right font-mono text-[var(--warn)]">
                  {flight.lateMinutes >= 15 ? `${flight.lateMinutes} min late` : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ConstraintCard({
  title,
  icon,
  constraint,
}: {
  title: string;
  icon: ReactNode;
  constraint: OperationsConstraint | OperationalWeatherResponse;
}) {
  const theme = statusTheme(constraint.status);
  const metrics = "metrics" in constraint
    ? constraint.metrics
    : [
        { label: "Temp", value: constraint.temperatureC !== null ? `${constraint.temperatureC.toFixed(0)}C` : "--" },
        { label: "Rain", value: constraint.rainfallMm !== null ? `${constraint.rainfallMm.toFixed(1)} mm` : "--" },
        { label: "Wind", value: constraint.windKph !== null ? `${constraint.windKph.toFixed(0)} kph` : "--" },
      ];
  const label = "metrics" in constraint ? constraint.label : constraint.condition;

  return (
    <section className={`overflow-hidden border ${theme.border} px-3 py-3`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className={`flex h-8 w-8 items-center justify-center border ${theme.border}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
                {title}
              </span>
              <span
                title={`${constraint.sourceSummary.mode} · ${constraint.sourceSummary.label}`}
                aria-label={`${title} data state: ${constraint.sourceSummary.mode}`}
                className={`h-1.5 w-1.5 rounded-full ${modeDotClass(constraint.sourceSummary.mode)}`}
              />
            </div>
            <div className={`truncate text-[16px] font-bold tracking-tight ${theme.text}`}>
              {label}
            </div>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-2 text-[11px]">
        {metrics.slice(0, 3).map((metric) => (
          <div key={`${title}-${metric.label}`}>
            <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
              {metric.label}
            </div>
            <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
              {metric.value}
            </div>
          </div>
        ))}
      </div>
      {"seaState" in constraint && (
        <div className="mt-2 text-[11px] first-letter:uppercase text-[var(--dim)]">
          Sea state: <span className="font-mono text-[var(--ink)]">{constraint.seaState}</span>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">
        {constraint.summary}
      </p>
    </section>
  );
}

function TouchpointCard({ touchpoint }: { touchpoint: InterchangeTouchpoint }) {
  const theme = statusTheme(touchpoint.status);

  return (
    <section className={`overflow-hidden border ${theme.border} bg-[var(--bg)] px-3 py-3`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
            {touchpoint.area}
          </div>
          <div className={`mt-0.5 truncate text-[16px] font-bold tracking-tight ${theme.text}`}>
            {touchpoint.label}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">
            Slack
          </div>
          <div className="text-[16px] font-mono font-bold text-[var(--ink)]">
            {touchpoint.transferSlackMinutes !== null
              ? `${touchpoint.transferSlackMinutes}m`
              : "--"}
          </div>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--line)] pt-2 text-[11px]">
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Demand</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {formatRate(touchpoint.demandRate, touchpoint.unit)}
          </div>
        </div>
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Boat seats, plan</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {formatRate(touchpoint.supplyRate, touchpoint.unit)}
          </div>
        </div>
        <div>
          <div className="text-[11px] first-letter:uppercase text-[var(--dim)]">Next boat, plan</div>
          <div className="mt-0.5 font-mono font-bold text-[var(--ink)]">
            {touchpoint.nextDepartureAt
              ? formatGeneratedAt(touchpoint.nextDepartureAt)
              : "--"}
          </div>
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">
        {touchpoint.summary}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {touchpoint.vehicles.map((vehicle) => (
          <div
            key={vehicle.id}
            className={`max-w-full border px-2 py-1 text-[11px] ${
              vehicle.kind === "ferry"
                ? "border-[rgba(15,111,136,0.24)] bg-[rgba(15,111,136,0.06)]"
                : "border-[var(--line)] bg-[var(--bg-raised)]"
            }`}
          >
            <div className="truncate font-bold first-letter:uppercase text-[var(--ink)]">
              {vehicle.kind === "ferry" ? "Ferry" : "Bus"} {vehicle.label}
            </div>
            <div className="mt-0.5 truncate font-mono text-[var(--dim)]">
              {vehicle.etaMinutes !== null ? `ETA ${vehicle.etaMinutes}m` : "On stand"}
              {vehicle.routeLabel ? ` | ${vehicle.routeLabel}` : ""}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function OperationsPanel({
  data,
  brief = null,
  visitorOrigins = null,
  unavailable = false,
}: OperationsPanelProps) {
  const is4K = useWarRoomScale();

  if (unavailable || (data && data.ok === false)) {
    return (
      <aside className="flex h-full flex-col border-[var(--line)] bg-[var(--bg-raised)] xl:border-l">
        <div className="border-b border-[var(--line)] px-4 py-3">
          <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
            Governor&apos;s desk
          </div>
          <div className="mt-0.5 text-[20px] font-bold tracking-tight text-[var(--ink)]">
            Daily brief
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {brief ? <GovernorDailyBrief brief={brief} operations={null} /> : null}
          <p className="px-4 py-3 text-[13px] text-[var(--muted)]">
            No record from Operations feed right now.
          </p>
        </div>
      </aside>
    );
  }

  if (!data) {
    return <SkeletonOpsPanel />;
  }

  return (
    <aside className="flex h-full flex-col border-[var(--line)] bg-[var(--bg-raised)] xl:border-l">
      <div className="border-b border-[var(--line)] px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Governor&apos;s desk
            </div>
            <div className="mt-0.5 text-[20px] font-bold tracking-tight text-[var(--ink)]">
              Daily brief
            </div>
          </div>
          <div className="text-right">
            <div className="border border-[var(--line)] px-2 py-1 text-[11px] font-bold first-letter:uppercase text-[var(--ink)]">
              {modeLabel(data.mode)}
            </div>
            <div className="mt-1 text-[11px] first-letter:uppercase text-[var(--dim)]">
              {formatGeneratedAt(data.generatedAt)} ICT
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <GovernorDailyBrief brief={brief} operations={data} />

        <div className={`grid gap-3 p-4 ${is4K ? "grid-cols-2" : "grid-cols-1"}`}>
          <SnapshotCard
            title="Demand"
            icon={<PlaneLanding size={15} className="text-[var(--ink)]" />}
            snapshot={data.airportDemand}
          />
          <SnapshotCard
            title="Supply"
            icon={<BusFront size={15} className="text-[var(--ink)]" />}
            snapshot={data.cityTransferSupply}
          />
          <ConstraintCard
            title="Roads"
            icon={<Route size={15} className="text-[var(--ink)]" />}
            constraint={data.trafficFriction}
          />
          <ConstraintCard
            title="Weather"
            icon={<CloudRain size={15} className="text-[var(--ink)]" />}
            constraint={data.weatherConstraint}
          />
          <div className={is4K ? "col-span-2" : ""}>
            <ConstraintCard
              title="Marine"
              icon={<Ship size={15} className="text-[var(--ink)]" />}
              constraint={data.marineConstraint}
            />
          </div>
        </div>

        <div className="border-t border-[var(--line)] px-4 py-3">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-[var(--cool)]" />
            <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
              Bus to boat touchpoints
            </div>
          </div>
          <div className="mt-3 grid gap-3">
            {data.touchpoints.map((touchpoint) => (
              <TouchpointCard key={touchpoint.id} touchpoint={touchpoint} />
            ))}
          </div>
        </div>

        <div className="border-t border-[var(--line)] px-4 py-3">
          <div className="text-[11px] font-bold first-letter:uppercase text-[var(--dim)]">
            Immediate actions
          </div>
          <div className="mt-3 space-y-2">
            {data.actions.map((action, index) => (
              <div key={action} className="flex gap-2 border border-[var(--line)] bg-[var(--bg)] px-3 py-2">
                <div className="w-5 shrink-0 text-[11px] font-mono font-bold text-[var(--cool)]">
                  {index + 1}
                </div>
                <p className="text-[11px] leading-4 text-[var(--muted)]">
                  {action}
                </p>
              </div>
            ))}
          </div>
        </div>

        <FeederMarkets data={visitorOrigins} />
        <CityFacts />
      </div>
    </aside>
  );
}

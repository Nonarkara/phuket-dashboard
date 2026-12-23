import { cached } from "./cache";
import { simulateBusPositions } from "./pksb-simulation";
import { buildFreshness } from "./freshness";
import { recordSourceHealth } from "./source-health";
import type {
  FeedMode,
  GovernorScenarioId,
  PksbBusPosition,
  PksbBusPositionResponse,
  SourceSummary,
} from "../types/dashboard";

// The Smart Bus system relays the operator's tracker here, refreshed every 10 seconds.
const LIVE_BUS_URL = "https://bus.nonarkara.org/api/live-buses";
// The tracker keeps a parked bus's last position for months. An old one is not where the bus is.
const MAX_FIX_AGE_MS = 10 * 60_000;

function buildSourceSummary(
  mode: FeedMode,
  generatedAt: string,
  observedAt: string | null,
  scenario: GovernorScenarioId,
): SourceSummary {
  const fallbackTier =
    mode === "live"
      ? "live"
      : mode === "degraded"
        ? "unavailable"
        : "scenario";
  const freshness = buildFreshness({
    checkedAt: generatedAt,
    observedAt: mode === "degraded" ? null : observedAt ?? generatedAt,
    fallbackTier,
    sourceIds:
      mode === "live"
        ? ["PKSB live API"]
        : mode === "degraded"
          ? ["PKSB live API"]
          : ["PKSB scenario model"],
  });

  return {
    label:
      mode === "live"
        ? "PKSB live vehicle feed"
        : mode === "degraded"
          ? "PKSB live vehicle feed"
          : "PKSB scenario service clock (example)",
    mode,
    sources:
      mode === "live"
        ? ["PKSB live API", "Smart Bus vehicle tracker"]
        : mode === "degraded"
          ? ["PKSB live API"]
          : ["PKSB scenario model", "Public timetable example"],
    note:
      mode === "live"
        ? "Buses the operator's tracker has seen in the last ten minutes."
        : mode === "degraded"
          ? "No record from Phuket Smart Bus right now."
          : "Example buses, placed where the public timetable puts them at this hour.",
    freshness,
  };
}

/** Buses seen in the last ten minutes. Null when there are none: a frozen tracker looks the same as an empty road. */
export function parseLiveBuses(payload: unknown, now = Date.now()): PksbBusPosition[] | null {
  const feed = payload as { status?: unknown; vehicles?: unknown } | null;
  if (feed?.status !== "live" || !Array.isArray(feed.vehicles)) return null;

  const fresh = feed.vehicles.flatMap((bus): PksbBusPosition[] => {
    const age = now - Date.parse(bus?.updatedAt);
    if (!(age <= MAX_FIX_AGE_MS) || !Number.isFinite(bus.lat) || !Number.isFinite(bus.lng)) return [];
    const routeId = typeof bus.routeId === "string" ? bus.routeId : "unknown";
    const speedKph = Number.isFinite(bus.speedKph) ? bus.speedKph : 0;
    return [{
      id: String(bus.id),
      routeId,
      licensePlate: String(bus.plate ?? bus.id),
      vehicleId: String(bus.vehicleId ?? bus.id),
      lng: bus.lng,
      lat: bus.lat,
      heading: Number.isFinite(bus.heading) ? bus.heading : 0,
      speedKph,
      // Standing still with no line given is most likely the depot, so it does not count as running.
      status: speedKph > 0 ? "moving" : routeId === "unknown" ? "unknown" : "dwelling",
      updatedAt: bus.updatedAt,
    }];
  });
  return fresh.length > 0 ? fresh : null;
}

function applyBusScenario(
  buses: PksbBusPosition[],
  scenario: GovernorScenarioId,
) {
  if (scenario === "live") {
    return buses;
  }

  if (scenario === "tourism-surge-weekend") {
    const base = buses.map((bus) => ({
      ...bus,
      speedKph: bus.status === "moving" ? Math.max(bus.speedKph + 4, 18) : bus.speedKph,
    }));
    const extraBuses = base.slice(0, 2).map((bus, index) => ({
      ...bus,
      id: `${bus.id}-surge-${index}`,
      vehicleId: `${bus.vehicleId}-SURGE-${index + 1}`,
      licensePlate: `${bus.licensePlate}S${index + 1}`,
      lat: bus.lat + 0.006 * (index + 1),
      lng: bus.lng + 0.004 * (index === 0 ? 1 : -1),
      updatedAt: new Date().toISOString(),
    }));
    return [...base, ...extraBuses];
  }

  if (scenario === "red-monsoon-day") {
    return buses.map((bus, index) => ({
      ...bus,
      status: index % 3 === 0 ? "unknown" : bus.status,
      speedKph: index % 3 === 0 ? 0 : Math.max(8, bus.speedKph - 6),
    }));
  }

  return buses.map((bus) => ({
    ...bus,
    speedKph: bus.status === "moving" ? Math.max(12, bus.speedKph - 2) : bus.speedKph,
  }));
}

export function buildUnavailablePksbBusResponse(
  reason = "upstream_unavailable",
): PksbBusPositionResponse {
  const generatedAt = new Date().toISOString();
  const sourceSummary = buildSourceSummary("degraded", generatedAt, null, "live");
  return {
    ok: false,
    reason,
    as_of: null,
    items: [],
    generatedAt,
    buses: [],
    mode: "degraded",
    sourceSummary,
    freshness: sourceSummary.freshness!,
  };
}

export async function loadPksbBusPositions(options?: {
  scenario?: GovernorScenarioId | null;
}): Promise<PksbBusPositionResponse> {
  const scenario = options?.scenario ?? "live";
  const generatedAt = new Date().toISOString();

  // Drills are labelled as modelled example data. They follow the timetable, so the fleet thins out at night.
  if (scenario !== "live") {
    const simulated = applyBusScenario(
      simulateBusPositions(),
      scenario,
    );
    const sourceSummary = buildSourceSummary("modeled", generatedAt, generatedAt, scenario);
    return {
      ok: true,
      reason: null,
      as_of: generatedAt,
      items: simulated,
      generatedAt,
      buses: simulated,
      mode: "modeled",
      sourceSummary,
      freshness: sourceSummary.freshness!,
    };
  }

  // Live mode: never fabricate buses. Return an honest empty state if the tracker is silent.
  try {
    const buses = await cached("pksb-live-buses", 10, async () => {
      const response = await fetch(LIVE_BUS_URL, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
      const parsed = response.ok ? parseLiveBuses(await response.json()) : null;
      if (!parsed) throw new Error("Smart Bus tracker is not answering");
      return parsed;
    });
    const observedAt = buses.map((bus) => bus.updatedAt).sort().at(-1) ?? generatedAt;

    recordSourceHealth("pksb-buses", "ok", observedAt);
    const sourceSummary = buildSourceSummary("live", generatedAt, observedAt, "live");
    return {
      ok: true,
      reason: null,
      as_of: observedAt,
      items: buses,
      generatedAt,
      buses,
      mode: "live",
      sourceSummary,
      freshness: sourceSummary.freshness!,
    };
  } catch {
    recordSourceHealth("pksb-buses", "unavailable");
    return buildUnavailablePksbBusResponse("upstream_unavailable");
  }
}

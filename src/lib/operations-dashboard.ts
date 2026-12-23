import { loadFlightArrivals } from "./airport-arrivals";
import { buildFreshness } from "./freshness";
import { summarizeFreshness } from "./freshness";
import { loadMarineStatus } from "./governor";
import {
  currentBangkokMinuteOfDay,
  minutesToBangkokIso,
  modeledTouchpointStatus,
  nextScheduledDepartureMinute,
  TOUCHPOINT_CONFIGS,
} from "./operations-model";
import { loadPksbBusPositions, buildUnavailablePksbBusResponse } from "./pksb-live";
import { loadRainfallPoints } from "./rainfall";
import { recordSourceHealth } from "./source-health";
import { loadTrafficFeed } from "./traffic";
import { loadMaritimeSecurity } from "./war-room-integrations";
import { loadOperationalWeather } from "./weather-ops";
import type {
  DemandSupplySnapshot,
  FeedMode,
  FlightArrival,
  GovernorScenarioId,
  InterchangeTouchpoint,
  InterchangeVehicle,
  MaritimeSecurityResponse,
  OperationsConstraint,
  OperationsDashboardResponse,
  PksbBusPosition,
  SourceSummary,
} from "../types/dashboard";

function parseClockTimeToMinutes(value: string) {
  const [hourRaw = "0", minuteRaw = "0"] = value.split(":");
  const hour = Number.parseInt(hourRaw, 10);
  const minute = Number.parseInt(minuteRaw, 10);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return null;
  }

  return hour * 60 + minute;
}

function minutesUntilClock(clock: string, nowMinutes: number) {
  const targetMinutes = parseClockTimeToMinutes(clock);
  if (targetMinutes === null) {
    return null;
  }

  let delta = targetMinutes - nowMinutes;
  if (delta < -360) {
    delta += 24 * 60;
  }

  return delta;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * earthRadiusKm * Math.asin(Math.sqrt(a));
}

function sourceSummaryWithMode(
  summary: SourceSummary,
  mode: FeedMode,
  note?: string,
): SourceSummary {
  return {
    ...summary,
    mode,
    note: note ?? summary.note,
  };
}

function deriveOverallMode(modes: FeedMode[]): FeedMode {
  if (modes.every((mode) => mode === "live")) {
    return "live";
  }

  if (modes.every((mode) => mode === "modeled")) {
    return "modeled";
  }

  if (modes.includes("degraded")) {
    return "degraded";
  }

  return "hybrid";
}

/** Minutes from now, so 00:10 sorts after 23:50. */
const clockOrder = (flight: FlightArrival) =>
  minutesUntilClock(flight.estimatedTime, currentBangkokMinuteOfDay()) ?? 0;

function liveAirportSnapshot(
  arrivals: Awaited<ReturnType<typeof loadFlightArrivals>>,
  coming: FlightArrival[],
  reach: number,
): DemandSupplySnapshot {
  const late = coming.filter((flight) => flight.status === "delayed").length;
  return {
    id: "airport-demand",
    label: "Airport arrivals",
    status: late >= 5 ? "watch" : "stable",
    summary: `${coming.length} ${coming.length === 1 ? "flight" : "flights"} due in the next ${reach} minutes, ${late} running 15 minutes or more late.`,
    demandRate: coming.length,
    supplyRate: null,
    gapRate: null,
    unit: "flights",
    windowLabel: `Next ${reach} min`,
    flights: [...coming]
      .sort((a, b) => clockOrder(a) - clockOrder(b))
      .slice(0, 6)
      .map((flight) => ({
        time: flight.estimatedTime,
        flight: flight.flightNumber,
        from: flight.origin,
        lateMinutes: Math.max(0, minutesUntilClock(flight.estimatedTime, parseClockTimeToMinutes(flight.scheduledTime) ?? 0) ?? 0),
      })),
    sourceSummary: sourceSummaryWithMode(arrivals.sourceSummary, arrivals.mode),
    updatedAt: arrivals.sourceSummary.freshness?.observedAt ?? arrivals.generatedAt,
  };
}

/** Passengers an hour exist only in the drills. A count of flights must not pass for people. */
const passengersPerHour = (snapshot: DemandSupplySnapshot) =>
  snapshot.unit === "pax/hour" ? snapshot.demandRate : null;

export function buildAirportDemandSnapshot(input: {
  arrivals: Awaited<ReturnType<typeof loadFlightArrivals>>;
  nowMinutes: number;
}): DemandSupplySnapshot {
  const activeFlights = input.arrivals.arrivals.filter((flight) => {
    if (flight.status === "landed") {
      return false;
    }

    const minutesUntil = minutesUntilClock(flight.estimatedTime, input.nowMinutes);
    return minutesUntil === null ? false : minutesUntil <= 120;
  });
  // The live board counts flights, not people, and only as far ahead as it reaches.
  const reach = input.arrivals.coversMinutes ?? null;
  // A flight past its expected time has landed or is about to, so it is no longer coming. The map counts the same way.
  if (reach !== null) {
    const coming = activeFlights.filter((flight) => (minutesUntilClock(flight.estimatedTime, input.nowMinutes) ?? -1) >= 0);
    return liveAirportSnapshot(input.arrivals, coming, reach);
  }
  const unavailable = input.arrivals.mode === "degraded";
  const demandPax = activeFlights.reduce(
    (sum, flight) => sum + (flight.paxEstimate ?? 0),
    0,
  );
  const demandRate = Math.round(demandPax / 2);
  const delayedFlights = activeFlights.filter((flight) => flight.status === "delayed").length;
  const status = unavailable
    ? "watch"
    : delayedFlights >= 2 || demandRate >= 1100
      ? "intervene"
      : demandRate >= 700
        ? "watch"
        : "stable";

  return {
    id: "airport-demand",
    label: "Airport demand",
    status,
    summary: unavailable
      ? "No record from Phuket Airport arrivals right now."
      : delayedFlights >= 2
        ? "Arrival demand is still building, and delay spillover is tightening the transfer window."
        : status === "watch"
          ? "Arrival banks are active enough to shape the road and pier picture for the next two hours."
          : "Airport demand is steady and manageable in the current two-hour bank.",
    demandRate: unavailable ? null : demandRate,
    supplyRate: null,
    gapRate: null,
    unit: "pax/hour",
    windowLabel: "Next 2 hours",
    sourceSummary: sourceSummaryWithMode(
      input.arrivals.sourceSummary,
      input.arrivals.mode,
    ),
    updatedAt: input.arrivals.generatedAt,
  };
}

function buildCityTransferSnapshot(input: {
  airportDemand: DemandSupplySnapshot;
  buses: Awaited<ReturnType<typeof loadPksbBusPositions>>;
  trafficEventCount: number;
}): DemandSupplySnapshot {
  const isUnavailable = input.buses.ok === false || input.buses.mode === "degraded";
  const activeBuses = input.buses.buses.filter(
    (bus) => bus.status === "moving" || bus.status === "dwelling",
  ).length;
  const demandRate = passengersPerHour(input.airportDemand);
  // Seats per bus and the taxi share are guesses, so this estimate belongs to the drills too.
  const supplyRate =
    isUnavailable || demandRate === null ? null : Math.round(activeBuses * 68 + 240);
  const gapRate = demandRate === null || supplyRate === null ? null : demandRate - supplyRate;
  const gap = gapRate ?? 0;
  const status = isUnavailable
    ? "watch"
    : gap > 180 || input.trafficEventCount >= 3
      ? "intervene"
      : gap > 0 || input.trafficEventCount > 0
        ? "watch"
        : "stable";

  return {
    id: "city-transfer-supply",
    label: "City transfer supply",
    status,
    summary: isUnavailable
      ? "No record from Phuket Smart Bus right now."
      : gapRate === null
        ? `${activeBuses} ${activeBuses === 1 ? "bus is" : "buses are"} running. Nobody counts passengers, so there is no gap to show.`
      : status === "intervene"
        ? "Transfer lift is lagging demand and needs active smoothing between airport, town, and piers."
        : status === "watch"
          ? "Transfer lift is still workable, but there is not much slack if weather or road friction worsens."
          : "Transfer lift is keeping ahead of the current airport bank.",
    demandRate,
    supplyRate: demandRate === null && !isUnavailable ? activeBuses : supplyRate,
    gapRate,
    unit: demandRate === null ? "buses running" : "pax/hour",
    windowLabel: "Current operating hour",
    sourceSummary: sourceSummaryWithMode(
      input.buses.sourceSummary,
      input.buses.mode,
      isUnavailable
        ? "No record from Phuket Smart Bus right now."
        : input.buses.mode === "live"
          ? "Buses moving or stopped on a line, from the operator's tracker."
          : "City lift is being estimated from scenario PKSB service plus a fixed road-transfer buffer.",
    ),
    updatedAt: input.buses.generatedAt,
  };
}

function buildTrafficConstraint(input: {
  reporting: boolean;
  modeled: boolean;
  eventCount: number;
  transferGap: number | null;
}): OperationsConstraint {
  const gap = input.transferGap ?? 0;
  const status =
    input.eventCount >= 3 || gap > 180
      ? "intervene"
      : !input.reporting || input.eventCount > 0 || gap > 0
        ? "watch"
        : "stable";

  return {
    id: "traffic-friction",
    label: "Traffic friction",
    status,
    summary: !input.reporting
      ? "No record from Longdo/ITIC traffic feed right now."
      : input.eventCount >= 3
        ? "Road events are already strong enough to threaten transfer timing."
        : input.eventCount > 0
          ? "Road friction is visible and should stay in the transfer picture."
          : "No confirmed road incidents in Phuket in this feed.",
    metrics: [
      { label: "Road events", value: input.reporting ? String(input.eventCount) : "n/a" },
      { label: "Transfer gap", value: input.transferGap === null ? "n/a" : `${gap > 0 ? "+" : ""}${gap} pax/h` },
    ],
    sourceSummary: {
      label: "Longdo traffic feed",
      mode: input.modeled ? "modeled" : input.reporting ? "live" : "degraded",
      sources: ["Longdo/ITIC", "Transfer gap model"],
      note: "Traffic friction uses confirmed Phuket events plus transfer demand pressure.",
    },
    updatedAt: new Date().toISOString(),
  };
}

function buildMarineConstraint(input: {
  marine: Awaited<ReturnType<typeof loadMarineStatus>>;
  maritime: MaritimeSecurityResponse;
}): OperationsConstraint {
  const leadMarine = [...input.marine.corridors].sort((left, right) => {
    const weight = { intervene: 3, watch: 2, stable: 1 } as const;
    return weight[right.status] - weight[left.status];
  })[0];
  const status =
    leadMarine?.status === "intervene" || input.maritime.posture === "intervene"
      ? "intervene"
      : !leadMarine || leadMarine.status === "watch" || input.maritime.posture === "watch"
        ? "watch"
        : "stable";

  const seaRead = input.marine.corridors.some(
    (corridor) =>
      corridor.freshness?.isFresh && corridor.waveHeightMeters != null && corridor.windSpeedKph != null,
  );

  return {
    id: "marine-constraint",
    label: "Marine constraint",
    status,
    summary:
      input.maritime.mode === "modeled"
        ? "Ferry motion is modeled, but pier timing and lane visibility are still being kept in the operator picture."
        : leadMarine?.summary ??
          "No record from the marine corridors right now.",
    metrics: [
      {
        label: "Sea state",
        value:
          leadMarine?.waveHeightMeters !== null && leadMarine?.waveHeightMeters !== undefined
            ? `${leadMarine.waveHeightMeters.toFixed(1)}m`
            : leadMarine?.alertPosture ?? "--",
      },
      {
        label: "Tracked boats",
        value: input.maritime.mode === "degraded" ? "n/a" : String(input.maritime.vessels.length),
      },
    ],
    // Waves and wind can answer without a boat tracker, so its silence does not make the sea unread.
    sourceSummary:
      input.maritime.mode === "degraded" && seaRead
        ? {
            label: "Waves and wind",
            mode: "live",
            sources: input.marine.sources,
            note: "Boat positions are not reporting.",
            freshness: input.marine.freshness,
          }
        : sourceSummaryWithMode(input.maritime.sourceSummary, input.maritime.mode),
    updatedAt: input.maritime.generatedAt,
    evidence: leadMarine?.evidence,
  };
}

function buildTouchpoints(input: {
  nowMinutes: number;
  airportDemand: DemandSupplySnapshot;
  buses: PksbBusPosition[];
  busesSource: SourceSummary;
  busesReporting: boolean;
  maritime: MaritimeSecurityResponse;
}): InterchangeTouchpoint[] {
  return TOUCHPOINT_CONFIGS.map((config) => {
    const nextDepartureMinute = nextScheduledDepartureMinute(config, input.nowMinutes);
    const passengers = passengersPerHour(input.airportDemand);
    const demandRate = passengers === null ? null : Math.round(passengers * config.demandShare);
    const supplyRate = Math.round(
      (60 / config.departureIntervalMinutes) * config.capacityPerDeparture,
    );
    // The live feed gives positions, not arrival times. A straight-line guess belongs to the drills.
    const candidateBuses = (input.busesSource.mode === "live" ? [] : input.buses)
      .filter((bus) =>
        config.busRouteHints.includes(bus.routeId) &&
        (bus.status === "moving" || bus.status === "dwelling"),
      )
      .map((bus) => {
        const distanceKm = haversineKm(
          bus.lat,
          bus.lng,
          config.center[1],
          config.center[0],
        );
        const speedKph = Math.max(bus.speedKph, 14);
        const etaMinutes = Math.round((distanceKm / speedKph) * 60);

        return {
          bus,
          etaMinutes,
          distanceKm,
        };
      })
      .sort((left, right) => left.etaMinutes - right.etaMinutes)
      .slice(0, 2);

    const minBusEta = candidateBuses[0]?.etaMinutes ?? null;
    const slackMinutes =
      nextDepartureMinute !== null && minBusEta !== null
        ? nextDepartureMinute - input.nowMinutes - minBusEta
        : null;
    const status =
      nextDepartureMinute === null ? "stable" : modeledTouchpointStatus(slackMinutes);
    const ferryVehicle: InterchangeVehicle = {
      id: `touchpoint-ferry-${config.id}`,
      label: `${config.label} departure`,
      kind: "ferry",
      status:
        nextDepartureMinute !== null && nextDepartureMinute - input.nowMinutes <= 10
          ? "boarding"
          : "docked",
      etaMinutes:
        nextDepartureMinute !== null ? nextDepartureMinute - input.nowMinutes : null,
      scheduledAt:
        nextDepartureMinute !== null
          ? minutesToBangkokIso(nextDepartureMinute)
          : null,
      routeLabel: config.destinationLabel,
      lat: config.center[1],
      lng: config.center[0],
      updatedAt: input.maritime.generatedAt,
    };

    const busVehicles: InterchangeVehicle[] = candidateBuses.map(({ bus, etaMinutes }) => ({
      id: `touchpoint-bus-${config.id}-${bus.id}`,
      label: bus.licensePlate,
      kind: "bus",
      status: etaMinutes <= 3 ? "holding" : "approaching",
      etaMinutes,
      scheduledAt: null,
      routeLabel: bus.routeId,
      lat: bus.lat,
      lng: bus.lng,
      updatedAt: bus.updatedAt,
    }));

    return {
      id: config.id,
      label: config.label,
      area: config.area,
      status,
      summary:
        nextDepartureMinute === null
          ? "No more boats on today's timetable."
          : slackMinutes === null
            ? input.busesReporting
              ? "The tracker shows where buses are, not when one reaches this pier, so there is no transfer time to check."
              : "No record from Phuket Smart Bus right now."
          : slackMinutes < 8
          ? "Bus lift is arriving too close to the departure window. This touchpoint needs active handoff discipline."
          : slackMinutes < 18
            ? "This touchpoint is workable, but there is not much slack between buses and boats."
            : "Bus and boat timing are aligned with enough slack to absorb normal delay.",
      nextDepartureAt:
        nextDepartureMinute !== null
          ? minutesToBangkokIso(nextDepartureMinute)
          : null,
      transferSlackMinutes: slackMinutes,
      demandRate,
      supplyRate,
      unit: "pax/hour",
      vehicles: [...busVehicles, ferryVehicle],
      sourceSummary: {
        label: config.label,
        mode: deriveOverallMode([input.busesSource.mode, input.maritime.mode]),
        sources: [...input.busesSource.sources, ...input.maritime.sourceSummary.sources],
        note: "Boat times and seats come from a planning timetable, not a live boat feed.",
      },
      updatedAt: new Date().toISOString(),
    };
  });
}

function buildActions(input: {
  airportDemand: DemandSupplySnapshot;
  cityTransferSupply: DemandSupplySnapshot;
  traffic: OperationsConstraint;
  weather: OperationsDashboardResponse["weatherConstraint"];
  touchpoints: InterchangeTouchpoint[];
  scenario: GovernorScenarioId;
}) {
  const actions = [
    input.airportDemand.sourceSummary.mode === "degraded" || input.cityTransferSupply.sourceSummary.mode === "degraded"
      ? "Airport arrivals or buses are not reporting. Check the transfer queue by phone."
      : input.airportDemand.unit === "flights"
      ? `${input.airportDemand.demandRate} flights land in the ${input.airportDemand.windowLabel.toLowerCase()}. Ask the airport whether the transfer queue is moving.`
      : (input.cityTransferSupply.gapRate ?? 0) > 0
      ? "Send extra buses to the airport before the next group of flights lands."
      : "Keep airport buses on their normal schedule.",
    input.traffic.sourceSummary.mode === "degraded"
      ? "The road feed is not reporting. Check Patong Hill and the airport road by phone."
      : input.traffic.status !== "stable"
      ? "Keep watching Patong Hill and the airport road until the incidents clear."
      : "No road incidents in the Longdo feed. Keep the normal watch on Patong Hill and the airport road.",
    input.weather.mode === "degraded" && input.weather.status !== "intervene"
      ? "The weather feed is not reporting. Check the sea and wind with the piers before boarding."
      : input.weather.status !== "stable"
      ? "Ask each pier to check wind and waves before it boards."
      : "Match boat times to bus arrivals at the piers.",
  ];

  if (input.scenario === "tourism-surge-weekend") {
    actions.unshift(
      "Send buses to the airport early and put loading teams at the piers before queues form.",
    );
  }

  if (input.scenario === "red-monsoon-day") {
    actions.unshift(
      "Hold unsafe departures, shorten boarding times and tell passengers plainly what is cancelled.",
    );
  }

  if (input.touchpoints.some((touchpoint) => touchpoint.status === "intervene")) {
    actions.unshift(
      "The first pier is short of time. Board early and keep buses moving to the gate.",
    );
  }

  return actions.slice(0, 4);
}

function applyAirportScenario(
  snapshot: DemandSupplySnapshot,
  scenario: GovernorScenarioId,
): DemandSupplySnapshot {
  if (scenario === "live") {
    return snapshot;
  }

  const demandMultiplier =
    scenario === "tourism-surge-weekend"
      ? 1.24
      : scenario === "red-monsoon-day"
        ? 0.9
        : 0.95;
  const demandRate = Math.round((snapshot.demandRate ?? 0) * demandMultiplier);
  const status =
    scenario === "tourism-surge-weekend"
      ? demandRate >= 1200
        ? "intervene"
        : "watch"
      : scenario === "red-monsoon-day"
        ? "watch"
        : snapshot.status;

  return {
    ...snapshot,
    demandRate,
    gapRate: demandRate,
    status,
    summary:
      scenario === "tourism-surge-weekend"
        ? "Weekend arrival banks are running hotter than the base day and are compressing the city transfer window."
        : scenario === "red-monsoon-day"
          ? "Arrival demand is softer than a peak tourism day, but delay drag is still pushing pressure into the ground operation."
          : "Recovery-mode arrivals are rebuilding without returning to full tourism pressure yet.",
  };
}

function applyCityTransferScenario(
  snapshot: DemandSupplySnapshot,
  scenario: GovernorScenarioId,
): DemandSupplySnapshot {
  if (scenario === "live") {
    return snapshot;
  }

  const supplyMultiplier =
    scenario === "tourism-surge-weekend"
      ? 1.08
      : scenario === "red-monsoon-day"
        ? 0.78
        : 0.92;
  const supplyRate = Math.round((snapshot.supplyRate ?? 0) * supplyMultiplier);
  const gapRate = (snapshot.demandRate ?? 0) - supplyRate;
  const status =
    gapRate > 180 || scenario === "red-monsoon-day"
      ? "intervene"
      : gapRate > 0
        ? "watch"
        : "stable";

  return {
    ...snapshot,
    supplyRate,
    gapRate,
    status,
    summary:
      scenario === "tourism-surge-weekend"
        ? "Extra lift is on the street, but arrival demand is still leaning hard on the airport and pier corridors."
        : scenario === "red-monsoon-day"
          ? "Road weather and slower dispatch are cutting into bus lift, so the airport-to-city handoff is fragile."
          : "Transfer lift is recovering, but there is still not much spare capacity to waste.",
  };
}

function scenarioTrafficEventCount(baseCount: number, scenario: GovernorScenarioId) {
  if (scenario === "tourism-surge-weekend") {
    return baseCount + 1;
  }

  if (scenario === "red-monsoon-day") {
    return baseCount + 3;
  }

  if (scenario === "stable-recovery-day") {
    return Math.max(baseCount, 1);
  }

  return baseCount;
}

function applyTouchpointScenario(
  touchpoints: InterchangeTouchpoint[],
  scenario: GovernorScenarioId,
): InterchangeTouchpoint[] {
  if (scenario === "live") {
    return touchpoints;
  }

  return touchpoints.map((touchpoint) => {
    const demandMultiplier =
      scenario === "tourism-surge-weekend"
        ? 1.18
        : scenario === "red-monsoon-day"
          ? 0.94
          : 0.96;
    const supplyMultiplier =
      scenario === "tourism-surge-weekend"
        ? 1.04
        : scenario === "red-monsoon-day"
          ? 0.82
          : 0.92;
    const slackOffset =
      scenario === "tourism-surge-weekend"
        ? -4
        : scenario === "red-monsoon-day"
          ? -10
          : 3;
    const transferSlackMinutes =
      touchpoint.transferSlackMinutes === null
        ? null
        : touchpoint.transferSlackMinutes + slackOffset;
    const demandRate = Math.round((touchpoint.demandRate ?? 0) * demandMultiplier);
    const supplyRate = Math.round(touchpoint.supplyRate * supplyMultiplier);

    return {
      ...touchpoint,
      demandRate,
      supplyRate,
      transferSlackMinutes,
      status:
        transferSlackMinutes === null
          ? touchpoint.status
          : modeledTouchpointStatus(transferSlackMinutes),
      summary:
        touchpoint.nextDepartureAt === null
          ? touchpoint.summary
          : scenario === "tourism-surge-weekend"
          ? "Passenger lift is heavy and the bus-to-boat join needs queue discipline before the next departure wave."
          : scenario === "red-monsoon-day"
            ? "Weather drag is collapsing the handoff window. This pier needs active control on buses, boarding, and departures."
            : "The touchpoint is recovering and has started to rebuild operating slack.",
    };
  });
}

export function buildUnavailableOperationsResponse(
  reason = "upstream_unavailable",
): OperationsDashboardResponse {
  const generatedAt = new Date().toISOString();
  const unavailableFreshness = buildFreshness({
    checkedAt: generatedAt,
    observedAt: null,
    fallbackTier: "unavailable",
    sourceIds: ["Operations upstream"],
  });
  const unavailableSummary: SourceSummary = {
    label: "Operations upstream",
    mode: "degraded",
    sources: ["Operations upstream"],
    note: "No record from Operations feed right now.",
    freshness: unavailableFreshness,
  };

  return {
    ok: false,
    reason,
    as_of: null,
    items: [],
    generatedAt,
    mode: "degraded",
    airportDemand: {
      id: "airport-demand",
      label: "Airport demand",
      status: "watch",
      summary: "No record from Phuket Airport arrivals right now.",
      demandRate: null,
      supplyRate: null,
      gapRate: null,
      unit: "pax/hour",
      windowLabel: "Next 2 hours",
      sourceSummary: unavailableSummary,
      updatedAt: generatedAt,
    },
    cityTransferSupply: {
      id: "city-transfer-supply",
      label: "City transfer supply",
      status: "watch",
      summary: "No record from Phuket Smart Bus right now.",
      demandRate: null,
      supplyRate: null,
      gapRate: null,
      unit: "pax/hour",
      windowLabel: "Current operating hour",
      sourceSummary: unavailableSummary,
      updatedAt: generatedAt,
    },
    trafficFriction: {
      id: "traffic-friction",
      label: "Traffic friction",
      status: "watch",
      summary: "No record from Longdo/ITIC traffic feed right now.",
      metrics: [],
      sourceSummary: unavailableSummary,
      updatedAt: generatedAt,
    },
    weatherConstraint: {
      generatedAt,
      mode: "degraded",
      status: "watch",
      summary: "No record from TMD / Open-Meteo weather right now.",
      metrics: [],
      sourceSummary: unavailableSummary,
      freshness: unavailableFreshness,
      radarAvailable: false,
      rainfallPoints: [],
    } as unknown as OperationsDashboardResponse["weatherConstraint"],
    marineConstraint: {
      id: "marine-constraint",
      label: "Marine constraint",
      status: "watch",
      summary: "No record from Andaman marine feed right now.",
      metrics: [],
      sourceSummary: unavailableSummary,
      updatedAt: generatedAt,
    },
    touchpoints: [],
    actions: [],
    sources: [],
    freshness: unavailableFreshness,
  };
}

export async function loadOperationsDashboard(options?: {
  scenario?: GovernorScenarioId | null;
}): Promise<OperationsDashboardResponse> {
  const scenario = options?.scenario ?? "live";
  const generatedAtFallback = new Date().toISOString();
  const scenarioTraffic = {
    generatedAt: generatedAtFallback,
    provider: "Longdo/ITIC",
    status: "scenario",
    events: [],
  };

  const results = await Promise.allSettled([
    loadFlightArrivals({ scenario }),
    loadPksbBusPositions({ scenario }),
    scenario === "live" ? loadTrafficFeed() : Promise.resolve(scenarioTraffic),
    loadRainfallPoints(),
    loadMarineStatus({ scenario }),
    loadMaritimeSecurity({ scenario }),
  ]);

  const allFailed = results.every((r) => r.status === "rejected");
  if (allFailed) {
    recordSourceHealth("operations", "unavailable");
    return buildUnavailableOperationsResponse("upstream_unavailable");
  }

  const unavailableFreshness = buildFreshness({
    checkedAt: generatedAtFallback,
    observedAt: null,
    fallbackTier: "unavailable",
    sourceIds: ["Upstream unavailable"],
  });
  const unavailableSummary: SourceSummary = {
    label: "Upstream unavailable",
    mode: "degraded",
    sources: [],
    note: "No record from upstream source right now.",
    freshness: unavailableFreshness,
  };

  const arrivals =
    results[0].status === "fulfilled"
      ? results[0].value
      : {
          generatedAt: generatedAtFallback,
          mode: "degraded" as FeedMode,
          arrivals: [],
          sourceSummary: unavailableSummary,
        };
  const buses =
    results[1].status === "fulfilled"
      ? results[1].value
      : buildUnavailablePksbBusResponse("upstream_unavailable");
  const traffic =
    results[2].status === "fulfilled"
      ? results[2].value
      : {
          generatedAt: generatedAtFallback,
          provider: "Longdo/ITIC",
          status: "degraded",
          events: [],
        };
  const rainfall = results[3].status === "fulfilled" ? results[3].value : [];
  const marine =
    results[4].status === "fulfilled"
      ? results[4].value
      : {
          generatedAt: generatedAtFallback,
          corridors: [],
        };
  const maritime: MaritimeSecurityResponse =
    results[5].status === "fulfilled"
      ? results[5].value
      : {
          generatedAt: generatedAtFallback,
          mode: "degraded",
          posture: "watch",
          summary: "No record from Andaman maritime feed right now.",
          vessels: [],
          corridors: [],
          sourceSummary: unavailableSummary,
          freshness: unavailableFreshness,
        } as unknown as MaritimeSecurityResponse;

  let weather: OperationsDashboardResponse["weatherConstraint"];
  try {
    weather = await loadOperationalWeather({ rainfall, marine: marine as Awaited<ReturnType<typeof loadMarineStatus>>, scenario });
  } catch {
    weather = buildUnavailableOperationsResponse("upstream_unavailable").weatherConstraint;
  }

  const nowMinutes = currentBangkokMinuteOfDay();
  const airportDemand = applyAirportScenario(
    buildAirportDemandSnapshot({
      arrivals: arrivals as Awaited<ReturnType<typeof loadFlightArrivals>>,
      nowMinutes,
    }),
    scenario,
  );
  const cityTransferSupply = applyCityTransferScenario(buildCityTransferSnapshot({
    airportDemand,
    buses,
    trafficEventCount: scenarioTrafficEventCount(traffic.events.length, scenario),
  }), scenario);
  const effectiveTrafficEvents = scenarioTrafficEventCount(traffic.events.length, scenario);
  const trafficFriction = buildTrafficConstraint({
    modeled: traffic.status === "scenario",
    reporting: traffic.status === "ok" || traffic.status === "scenario",
    eventCount: effectiveTrafficEvents,
    transferGap: cityTransferSupply.gapRate,
  });
  const marineConstraint = buildMarineConstraint({
    marine: marine as Awaited<ReturnType<typeof loadMarineStatus>>,
    maritime,
  });
  const touchpoints = applyTouchpointScenario(buildTouchpoints({
    nowMinutes,
    airportDemand,
    buses: buses.buses,
    busesSource: buses.sourceSummary,
    busesReporting: buses.ok !== false && buses.mode !== "degraded",
    maritime,
  }), scenario);
  const generatedAt = new Date().toISOString();
  const overallMode =
    scenario === "live"
      ? deriveOverallMode([
          arrivals.mode,
          buses.mode,
          weather.mode,
          maritime.mode,
        ])
      : "modeled";

  const freshness =
    scenario === "live"
      ? summarizeFreshness(
          [
            arrivals.sourceSummary.freshness,
            buses.freshness,
            weather.freshness,
            maritime.freshness,
          ].filter(Boolean),
          generatedAt,
        )
      : buildFreshness({
          checkedAt: generatedAt,
          observedAt: generatedAt,
          fallbackTier: "scenario",
          sourceIds: [`${scenario} operations drill`],
        });

  recordSourceHealth("operations", overallMode === "degraded" ? "degraded" : "ok", generatedAt);

  return {
    ok: true,
    reason: null,
    as_of: freshness.observedAt ?? generatedAt,
    items: touchpoints,
    generatedAt,
    mode: overallMode,
    airportDemand,
    cityTransferSupply,
    trafficFriction,
    weatherConstraint: weather,
    marineConstraint,
    touchpoints,
    actions: buildActions({
      airportDemand,
      cityTransferSupply,
      traffic: trafficFriction,
      weather,
      touchpoints,
      scenario,
    }),
    sources: Array.from(
      new Set([
        ...arrivals.sourceSummary.sources,
        ...buses.sourceSummary.sources,
        ...weather.sourceSummary.sources,
        ...maritime.sourceSummary.sources,
        traffic.provider,
      ]),
    ),
    freshness,
  };
}

import { cached } from "./cache";
import { GOVERNOR_CORRIDORS } from "./governor-config";
import { loadOperationsDashboard } from "./operations-dashboard";
import type {
  DataFreshness,
  ExecutiveStatus,
  OperationsDashboardResponse,
  ShowcaseCorridorStory,
  ShowcaseLensState,
  ShowcasePayload,
  ShowcaseReliabilityItem,
} from "../types/dashboard";

// /war-room redirects to / and drops the query, so drills link straight to /.
const SHOWCASE_CACHE_KEY = "showcase-payload:v2";
const SHOWCASE_SCENARIOS = [
  "tourism-surge-weekend",
  "red-monsoon-day",
  "stable-recovery-day",
] as const;

const SHOWCASE_LENSES: ShowcaseLensState[] = [
  {
    id: "operations",
    label: "Operations",
    summary: "Is there enough transport for the people landing?",
  },
  {
    id: "safety",
    label: "Safety",
    summary: "Which pier or road needs checking first?",
  },
  {
    id: "weather",
    label: "Weather",
    summary: "Will rain, wind or waves delay roads and boats?",
  },
  {
    id: "tourism",
    label: "Tourism",
    summary: "How many visitors are landing this hour?",
  },
];

const STATUS_WEIGHT: Record<ExecutiveStatus, number> = {
  intervene: 3,
  watch: 2,
  stable: 1,
};

function deriveScenarioPosture(
  operations: OperationsDashboardResponse,
): ExecutiveStatus {
  return [
    operations.airportDemand.status,
    operations.cityTransferSupply.status,
    operations.trafficFriction.status,
    operations.weatherConstraint.status,
    operations.marineConstraint.status,
    ...operations.touchpoints.map((touchpoint) => touchpoint.status),
  ].sort((left, right) => STATUS_WEIGHT[right] - STATUS_WEIGHT[left])[0] ?? "stable";
}

export function modeName(mode: ShowcaseReliabilityItem["mode"]) {
  if (mode === "live") return "Live";
  if (mode === "modeled") return "Modelled";
  if (mode === "degraded") return "Partly down";
  return "Live and modelled";
}

function formatFreshnessLabel(
  mode: ShowcaseReliabilityItem["mode"],
  freshness?: DataFreshness | null,
) {
  if (mode === "modeled") {
    return "Not a live reading";
  }

  if (!freshness || freshness.ageMinutes === null) {
    return "No time given";
  }

  return freshness.ageMinutes < 1 ? "Updated just now" : `${freshness.ageMinutes} min old`;
}

function buildMapPositionMap() {
  const lngValues = GOVERNOR_CORRIDORS.map((corridor) => corridor.center[0]);
  const latValues = GOVERNOR_CORRIDORS.map((corridor) => corridor.center[1]);
  const minLng = Math.min(...lngValues);
  const maxLng = Math.max(...lngValues);
  const minLat = Math.min(...latValues);
  const maxLat = Math.max(...latValues);

  return new Map(
    GOVERNOR_CORRIDORS.map((corridor) => {
      const x =
        14 +
        ((corridor.center[0] - minLng) / Math.max(maxLng - minLng, 0.001)) * 72;
      const y =
        84 -
        ((corridor.center[1] - minLat) / Math.max(maxLat - minLat, 0.001)) * 56;

      return [corridor.id, { x, y }];
    }),
  );
}

function perHour(value: number | null | undefined) {
  return value === null || value === undefined ? "n/a" : `${value.toLocaleString("en")} an hour`;
}

function withUnit(value: number | null, unit: string) {
  return value === null ? "n/a" : `${value.toFixed(0)} ${unit}`;
}

function buildCorridorStories(
  surge: OperationsDashboardResponse,
  monsoon: OperationsDashboardResponse,
  recovery: OperationsDashboardResponse,
): ShowcaseCorridorStory[] {
  const positions = buildMapPositionMap();
  const corridorIds = [
    "airport-patong",
    "east-coast-ports",
    "west-beaches",
    "ao-nang-krabi",
  ] as const;

  return corridorIds.flatMap<ShowcaseCorridorStory>((corridorId) => {
    const corridor = GOVERNOR_CORRIDORS.find((item) => item.id === corridorId);
    const mapPosition = positions.get(corridorId);

    if (!corridor || !mapPosition) {
      return [];
    }

    if (corridorId === "airport-patong") {
      const { demandRate, supplyRate, gapRate, status } = surge.cityTransferSupply;
      return [
        {
          id: corridor.id,
          label: corridor.label,
          focusAreas: corridor.focusAreas,
          lensId: "operations",
          status,
          summary: `In the tourism surge drill, people land at the rate of ${perHour(demandRate)}. Buses and other transport have seats for ${perHour(supplyRate)}.`,
          action: corridor.defaultAction,
          signalLabel: (gapRate ?? 0) > 0 ? "Seats short" : "Seats to spare",
          signalValue: perHour(gapRate === null ? null : Math.abs(gapRate)),
          mapPosition,
        },
      ];
    }

    if (corridorId === "east-coast-ports") {
      return [
        {
          id: corridor.id,
          label: corridor.label,
          focusAreas: corridor.focusAreas,
          lensId: "safety",
          status: monsoon.marineConstraint.status,
          summary:
            "In the monsoon drill the sea is rough enough to hold some boats. Check each pier before they leave.",
          action: corridor.defaultAction,
          signalLabel: monsoon.marineConstraint.metrics[0]?.label ?? "Sea state",
          signalValue: monsoon.marineConstraint.metrics[0]?.value ?? "n/a",
          mapPosition,
        },
      ];
    }

    if (corridorId === "west-beaches") {
      return [
        {
          id: corridor.id,
          label: corridor.label,
          focusAreas: corridor.focusAreas,
          lensId: "weather",
          status: monsoon.weatherConstraint.status,
          summary:
            "In the monsoon drill, heavy rain and wind slow the beach roads and raise the surf.",
          action: corridor.defaultAction,
          signalLabel: "Rain / wind",
          signalValue: `${withUnit(monsoon.weatherConstraint.rainfallMm, "mm")} / ${withUnit(monsoon.weatherConstraint.windKph, "km/h")}`,
          mapPosition,
        },
      ];
    }

    return [
      {
        id: corridor.id,
        label: corridor.label,
        focusAreas: corridor.focusAreas,
        lensId: "tourism",
        status: recovery.airportDemand.status,
        summary:
          "In the recovery drill, visitors are landing in Phuket again. Krabi operators can plan boats and vans from the same count.",
        action: corridor.defaultAction,
        signalLabel: "People landing",
        signalValue: perHour(recovery.airportDemand.demandRate),
        mapPosition,
      },
    ];
  });
}

function buildScenarioCards(
  surge: OperationsDashboardResponse,
  monsoon: OperationsDashboardResponse,
  recovery: OperationsDashboardResponse,
) {
  return [
    {
      scenario: "tourism-surge-weekend" as const,
      label: "Tourism surge weekend",
      kicker: "Busy arrivals drill",
      posture: deriveScenarioPosture(surge),
      summary:
        "Flights land close together, and buses and boats have to keep up.",
      highlights: [
        `People landing: ${perHour(surge.airportDemand.demandRate)}`,
        `${surge.touchpoints.length} piers where buses meet boats`,
        "Practise: have buses waiting before the queue forms",
      ],
      href: "/?scenario=tourism-surge-weekend",
    },
    {
      scenario: "red-monsoon-day" as const,
      label: "Red monsoon day",
      kicker: "Bad weather drill",
      posture: deriveScenarioPosture(monsoon),
      summary:
        "Heavy rain, strong wind and high waves slow the roads and the boats.",
      highlights: [
        `Rain ${withUnit(monsoon.weatherConstraint.rainfallMm, "mm")}, wind ${withUnit(monsoon.weatherConstraint.windKph, "km/h")}`,
        `${monsoon.marineConstraint.metrics[0]?.label ?? "Sea state"}: ${monsoon.marineConstraint.metrics[0]?.value ?? "n/a"}`,
        "Practise: hold unsafe departures and tell passengers why",
      ],
      href: "/?scenario=red-monsoon-day",
    },
    {
      scenario: "stable-recovery-day" as const,
      label: "Stable recovery day",
      kicker: "Quiet day drill",
      posture: deriveScenarioPosture(recovery),
      summary:
        "Arrivals build up again after a disruption.",
      highlights: [
        `Seats on transport: ${perHour(recovery.cityTransferSupply.supplyRate)}`,
        `Rain ${withUnit(recovery.weatherConstraint.rainfallMm, "mm")}, wind ${withUnit(recovery.weatherConstraint.windKph, "km/h")}`,
        "Practise: keep the normal timetable and watch for change",
      ],
      href: "/?scenario=stable-recovery-day",
    },
  ];
}

async function loadShowcasePayloadUncached(): Promise<ShowcasePayload> {
  const [surge, monsoon, recovery] = await Promise.all(
    SHOWCASE_SCENARIOS.map((scenario) => loadOperationsDashboard({ scenario })),
  );

  const corridors = buildCorridorStories(surge, monsoon, recovery);
  const scenarioCards = buildScenarioCards(surge, monsoon, recovery);

  return {
    generatedAt: new Date().toISOString(),
    hero: {
      eyebrow: "Policy without product is theater",
      title: "The war room reads live sources. The drills use modelled numbers and say so on screen.",
      summary:
        "Phuket Dashboard puts airport arrivals, buses, sea state, weather and road incidents on one map. This page explains what the map shows and lets you open three practice drills.",
      metrics: [
        {
          id: "corridors",
          label: "Coastal corridors",
          value: `${GOVERNOR_CORRIDORS.length}`,
          detail: "Routes and coasts watched in Phuket, Krabi and Phang Nga.",
        },
        {
          id: "touchpoints",
          label: "Bus-to-boat piers",
          value: `${surge.touchpoints.length}`,
          detail: "Piers where bus passengers change to boats.",
        },
        {
          id: "scenarios",
          label: "Practice drills",
          value: `${SHOWCASE_SCENARIOS.length}`,
          detail: "A busy weekend, a monsoon day and a recovery day.",
        },
        {
          id: "lenses",
          label: "Questions to ask",
          value: `${SHOWCASE_LENSES.length}`,
          detail: "Operations, safety, weather and tourism, one for each corridor below.",
        },
      ],
    },
    signature: {
      title: "One island, four ways of reading risk.",
      summary:
        "Scroll through four corridors. Each shows one signal to check and the action that goes with it. All figures here are modelled, taken from the practice drills.",
      corridors,
      lenses: SHOWCASE_LENSES,
    },
    scenarios: scenarioCards,
    proof: {
      title: "What happens when data is missing",
      summary:
        "The war room reads live sources. When one stops answering, its panel says so. The drills run apart from the live view.",
      points: [
        {
          id: "split",
          label: "Two pages",
          value: "/ and /showcase",
          detail: "The war room is at the main address. This page is the guide to it.",
        },
        {
          id: "fallbacks",
          label: "When a source stops",
          value: "n/a",
          detail: "The live view shows n/a until the source answers again.",
        },
        {
          id: "scenario-engine",
          label: "Practice drills",
          value: `${SHOWCASE_SCENARIOS.length}`,
          detail: "The top bar is marked Drill for as long as one is open.",
        },
        {
          id: "runtime",
          label: "Figures on this page",
          value: modeName(surge.mode),
          detail: "They come from the drills. Open the war room for current readings.",
        },
      ],
    },
    reliability: {
      title: "Where the drill figures come from",
      summary: "Each drill swaps these live feeds for modelled ones.",
      items: [
        {
          id: "arrivals",
          label: "Airport arrivals",
          mode: recovery.airportDemand.sourceSummary.mode,
          freshnessLabel: formatFreshnessLabel(
            recovery.airportDemand.sourceSummary.mode,
            recovery.airportDemand.sourceSummary.freshness ?? recovery.freshness,
          ),
          detail: "Flights landing at Phuket airport and the people on them.",
        },
        {
          id: "weather",
          label: "Weather",
          mode: monsoon.weatherConstraint.sourceSummary.mode,
          freshnessLabel: formatFreshnessLabel(
            monsoon.weatherConstraint.sourceSummary.mode,
            monsoon.weatherConstraint.sourceSummary.freshness ?? monsoon.freshness,
          ),
          detail: "Rain and wind over Phuket.",
        },
        {
          id: "marine",
          label: "Sea and boats",
          mode: monsoon.marineConstraint.sourceSummary.mode,
          freshnessLabel: formatFreshnessLabel(
            monsoon.marineConstraint.sourceSummary.mode,
            monsoon.marineConstraint.sourceSummary.freshness ?? monsoon.freshness,
          ),
          detail: "Wave height and the boats near the piers.",
        },
        {
          id: "scenario-runtime",
          label: "Buses",
          mode: surge.cityTransferSupply.sourceSummary.mode,
          freshnessLabel: formatFreshnessLabel(
            surge.cityTransferSupply.sourceSummary.mode,
            surge.cityTransferSupply.sourceSummary.freshness ?? surge.freshness,
          ),
          detail: "Phuket Smart Bus vehicles, plus a fixed allowance for other road transport.",
        },
      ],
    },
    routes: {
      warRoom: "/",
      scenarioLinks: SHOWCASE_SCENARIOS.map((scenario) => ({
        scenario,
        href: `/?scenario=${scenario}`,
      })),
    },
  };
}

export async function loadShowcasePayload(): Promise<ShowcasePayload> {
  return cached(SHOWCASE_CACHE_KEY, 300, loadShowcasePayloadUncached);
}

import { cached } from "./cache";
import { buildFreshness } from "./freshness";
import { readIngest } from "./ingest";
import type {
  FeedMode,
  FlightArrival,
  FlightArrivalsResponse,
  GovernorScenarioId,
  SourceSummary,
} from "../types/dashboard";

const HKT_IATA = "HKT";

const HKT_ROUTES: Omit<
  FlightArrival,
  "scheduledTime" | "estimatedTime" | "status" | "gate"
>[] = [
  { flightNumber: "MU5037", airline: "China Eastern", airlineCode: "MU", origin: "Shanghai Pudong", originCode: "PVG", originLat: 31.14, originLon: 121.81, country: "China", countryCode: "CN", aircraft: "A320neo", paxEstimate: 180, distance: 3100 },
  { flightNumber: "CZ3041", airline: "China Southern", airlineCode: "CZ", origin: "Guangzhou", originCode: "CAN", originLat: 23.39, originLon: 113.30, country: "China", countryCode: "CN", aircraft: "B737-800", paxEstimate: 170, distance: 2200 },
  { flightNumber: "HU7935", airline: "Hainan Airlines", airlineCode: "HU", origin: "Beijing Capital", originCode: "PEK", originLat: 40.08, originLon: 116.58, country: "China", countryCode: "CN", aircraft: "B787-9", paxEstimate: 250, distance: 3800 },
  { flightNumber: "CA821", airline: "Air China", airlineCode: "CA", origin: "Chengdu", originCode: "CTU", originLat: 30.57, originLon: 103.95, country: "China", countryCode: "CN", aircraft: "A330-200", paxEstimate: 220, distance: 2500 },
  { flightNumber: "SU270", airline: "Aeroflot", airlineCode: "SU", origin: "Moscow SVO", originCode: "SVO", originLat: 55.97, originLon: 37.41, country: "Russia", countryCode: "RU", aircraft: "A330-300", paxEstimate: 290, distance: 7400 },
  { flightNumber: "S72855", airline: "S7 Airlines", airlineCode: "S7", origin: "Novosibirsk", originCode: "OVB", originLat: 55.01, originLon: 82.65, country: "Russia", countryCode: "RU", aircraft: "A320neo", paxEstimate: 180, distance: 5200 },
  { flightNumber: "UT571", airline: "UTair", airlineCode: "UT", origin: "Moscow VKO", originCode: "VKO", originLat: 55.60, originLon: 37.27, country: "Russia", countryCode: "RU", aircraft: "B767-200", paxEstimate: 220, distance: 7350 },
  { flightNumber: "SQ978", airline: "Singapore Airlines", airlineCode: "SQ", origin: "Singapore", originCode: "SIN", originLat: 1.35, originLon: 103.99, country: "Singapore", countryCode: "SG", aircraft: "A350-900", paxEstimate: 300, distance: 940 },
  { flightNumber: "AK882", airline: "AirAsia", airlineCode: "AK", origin: "Kuala Lumpur", originCode: "KUL", originLat: 2.74, originLon: 101.70, country: "Malaysia", countryCode: "MY", aircraft: "A320", paxEstimate: 180, distance: 780 },
  { flightNumber: "VZ304", airline: "Thai VietJet", airlineCode: "VZ", origin: "Ho Chi Minh City", originCode: "SGN", originLat: 10.82, originLon: 106.65, country: "Vietnam", countryCode: "VN", aircraft: "A321", paxEstimate: 200, distance: 1200 },
  { flightNumber: "TG201", airline: "Thai Airways", airlineCode: "TG", origin: "Bangkok BKK", originCode: "BKK", originLat: 13.68, originLon: 100.75, country: "Thailand", countryCode: "TH", aircraft: "A350-900", paxEstimate: 300, distance: 690 },
  { flightNumber: "FD3011", airline: "Thai AirAsia", airlineCode: "FD", origin: "Bangkok DMK", originCode: "DMK", originLat: 13.91, originLon: 100.61, country: "Thailand", countryCode: "TH", aircraft: "A320", paxEstimate: 180, distance: 685 },
  { flightNumber: "DD508", airline: "Nok Air", airlineCode: "DD", origin: "Bangkok DMK", originCode: "DMK", originLat: 13.91, originLon: 100.61, country: "Thailand", countryCode: "TH", aircraft: "B737-800", paxEstimate: 170, distance: 685 },
  { flightNumber: "WE201", airline: "Thai Smile", airlineCode: "WE", origin: "Bangkok BKK", originCode: "BKK", originLat: 13.68, originLon: 100.75, country: "Thailand", countryCode: "TH", aircraft: "A320", paxEstimate: 180, distance: 690 },
  { flightNumber: "6E1045", airline: "IndiGo", airlineCode: "6E", origin: "Mumbai", originCode: "BOM", originLat: 19.09, originLon: 72.87, country: "India", countryCode: "IN", aircraft: "A321neo", paxEstimate: 220, distance: 3100 },
  { flightNumber: "AI983", airline: "Air India", airlineCode: "AI", origin: "Delhi", originCode: "DEL", originLat: 28.56, originLon: 77.10, country: "India", countryCode: "IN", aircraft: "B787-8", paxEstimate: 250, distance: 3400 },
  { flightNumber: "EK378", airline: "Emirates", airlineCode: "EK", origin: "Dubai", originCode: "DXB", originLat: 25.25, originLon: 55.36, country: "UAE", countryCode: "AE", aircraft: "B777-300ER", paxEstimate: 350, distance: 5300 },
  { flightNumber: "QR836", airline: "Qatar Airways", airlineCode: "QR", origin: "Doha", originCode: "DOH", originLat: 25.26, originLon: 51.57, country: "Qatar", countryCode: "QA", aircraft: "A350-900", paxEstimate: 300, distance: 5400 },
  { flightNumber: "LH772", airline: "Lufthansa", airlineCode: "LH", origin: "Frankfurt", originCode: "FRA", originLat: 50.03, originLon: 8.57, country: "Germany", countryCode: "DE", aircraft: "A350-900", paxEstimate: 290, distance: 9200 },
  { flightNumber: "BA33", airline: "British Airways", airlineCode: "BA", origin: "London Heathrow", originCode: "LHR", originLat: 51.47, originLon: -0.46, country: "UK", countryCode: "GB", aircraft: "B787-9", paxEstimate: 250, distance: 9700 },
  { flightNumber: "KE637", airline: "Korean Air", airlineCode: "KE", origin: "Seoul Incheon", originCode: "ICN", originLat: 37.46, originLon: 126.44, country: "South Korea", countryCode: "KR", aircraft: "A330-300", paxEstimate: 270, distance: 3700 },
  { flightNumber: "TG661", airline: "Thai Airways", airlineCode: "TG", origin: "Tokyo Narita", originCode: "NRT", originLat: 35.77, originLon: 140.39, country: "Japan", countryCode: "JP", aircraft: "B787-8", paxEstimate: 240, distance: 4800 },
  { flightNumber: "JQ27", airline: "Jetstar", airlineCode: "JQ", origin: "Sydney", originCode: "SYD", originLat: -33.95, originLon: 151.18, country: "Australia", countryCode: "AU", aircraft: "B787-8", paxEstimate: 300, distance: 7500 },
  { flightNumber: "KC931", airline: "Air Astana", airlineCode: "KC", origin: "Almaty", originCode: "ALA", originLat: 43.35, originLon: 77.04, country: "Kazakhstan", countryCode: "KZ", aircraft: "A321neo", paxEstimate: 200, distance: 5100 },
];

/** One flight on the board workers/ingest publishes (AirLabs, codeshares already removed). */
export interface BoardFlight {
  flight: string;
  callsign: string | null;
  airline: string | null;
  from: string | null;
  scheduled: string;
  expected: string;
  landed: boolean;
  cancelled: boolean;
  aircraft: string | null;
}

interface ArrivalsBoard {
  generatedAt?: string;
  flights: BoardFlight[];
}

function buildSourceSummary(
  mode: FeedMode,
  source: FlightArrivalsResponse["source"],
  generatedAt: string,
  observedAt: string | null,
): SourceSummary {
  const copy = {
    live: { label: "AirLabs arrivals board", note: "Real flights. The free board looks about 50 minutes ahead and refreshes every 45." },
    simulation: { label: "Modeled HKT arrival banks", note: "Drill schedule, not real flights." },
    unavailable: { label: "Arrivals unavailable", note: "No live arrival provider is answering." },
  }[source];

  return {
    ...copy,
    mode,
    sources: source === "unavailable" ? [] : [copy.label],
    freshness: buildFreshness({
      checkedAt: generatedAt,
      observedAt: source === "unavailable" ? null : observedAt,
      fallbackTier: source === "live" ? "live" : source === "simulation" ? "scenario" : "unavailable",
      sourceIds: [copy.label],
    }),
  };
}

function formatTime(minutes: number) {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function currentBangkokMinuteOfDay() {
  const now = new Date();
  const bangkokOffset = 7 * 60;
  const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  return (utcMinutes + bangkokOffset + 24 * 60) % (24 * 60);
}

function generateDailySchedule(): FlightArrival[] {
  const currentMinutes = currentBangkokMinuteOfDay();
  const now = new Date();
  const dayOfYear = Math.floor(
    (now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000,
  );
  const seed = dayOfYear;
  const gates = ["A1", "A2", "A3", "B1", "B2", "B3", "C1", "C2", "C3", "D1", "D2"];

  const arrivals = HKT_ROUTES.map((route, index) => {
    const opStartMin = 6 * 60;
    const opEndMin = 24 * 60 + 30;
    const opRange = opEndMin - opStartMin;
    const slotMin = opStartMin + Math.round((index / HKT_ROUTES.length) * opRange);
    const jitter = ((seed * 7 + index * 13) % 31) - 15;
    const scheduledMin = Math.max(opStartMin, Math.min(opEndMin, slotMin + jitter));
    const delayMin =
      ((seed * 7 + index * 13) % 20) < 14 ? 0 : ((seed * 3 + index * 7) % 15) + 5;
    const estimatedMin = scheduledMin + delayMin;

    let status: FlightArrival["status"];
    if (scheduledMin + 30 < currentMinutes) {
      status = "landed";
    } else if (Math.abs(scheduledMin - currentMinutes) <= 30) {
      status = "en-route";
    } else if (scheduledMin <= currentMinutes + 90 && scheduledMin > currentMinutes) {
      status = delayMin > 0 ? "delayed" : "on-time";
    } else {
      status = "scheduled";
    }

    return {
      ...route,
      scheduledTime: formatTime(scheduledMin),
      estimatedTime: formatTime(estimatedMin),
      status,
      gate: gates[(index + seed) % gates.length],
      terminal: index < 4 ? "Domestic" : "International",
    };
  });

  return arrivals.sort((left, right) => {
    const statusOrder = { "en-route": 0, "on-time": 1, delayed: 2, scheduled: 3, landed: 4 };
    const leftOrder = statusOrder[left.status] ?? 5;
    const rightOrder = statusOrder[right.status] ?? 5;
    if (leftOrder !== rightOrder) {
      return leftOrder - rightOrder;
    }

    return left.scheduledTime.localeCompare(right.scheduledTime);
  });
}

function applyArrivalScenario(
  arrivals: FlightArrival[],
  scenario: GovernorScenarioId,
): FlightArrival[] {
  if (scenario === "live") {
    return arrivals;
  }

  return arrivals.map((arrival, index) => {
    if (scenario === "tourism-surge-weekend") {
      const baseDelay = arrival.status === "landed" ? 0 : index % 5 === 0 ? 12 : 0;
      const status: FlightArrival["status"] =
        arrival.status === "landed"
          ? "landed"
          : baseDelay > 0
            ? "delayed"
            : arrival.status;
      return {
        ...arrival,
        paxEstimate: Math.round((arrival.paxEstimate ?? 0) * 1.24),
        estimatedTime:
          arrival.status === "landed"
            ? arrival.estimatedTime
            : formatTime(
                (parseInt(arrival.estimatedTime.slice(0, 2), 10) * 60 +
                  parseInt(arrival.estimatedTime.slice(3, 5), 10) +
                  baseDelay) %
                  (24 * 60),
              ),
        status,
      };
    }

    if (scenario === "red-monsoon-day") {
      const forcedDelay = arrival.status === "landed" ? 0 : 18 + (index % 3) * 6;
      const status: FlightArrival["status"] =
        arrival.status === "landed" ? "landed" : "delayed";
      return {
        ...arrival,
        paxEstimate: Math.round((arrival.paxEstimate ?? 0) * 0.86),
        estimatedTime:
          arrival.status === "landed"
            ? arrival.estimatedTime
            : formatTime(
                (parseInt(arrival.scheduledTime.slice(0, 2), 10) * 60 +
                  parseInt(arrival.scheduledTime.slice(3, 5), 10) +
                  forcedDelay) %
                  (24 * 60),
              ),
        status,
      };
    }

    return {
      ...arrival,
      paxEstimate: Math.round((arrival.paxEstimate ?? 0) * 0.94),
    };
  });
}

const bangkokClock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

/** Exported for the test. Unknown stays empty: the board has no passenger count. */
export function fromBoard(flight: BoardFlight): FlightArrival {
  const route = HKT_ROUTES.find((item) => item.originCode === flight.from);
  const lateMinutes = (Date.parse(flight.expected) - Date.parse(flight.scheduled)) / 60_000;
  return {
    flightNumber: flight.flight,
    callsign: flight.callsign ?? undefined,
    airline: HKT_ROUTES.find((item) => item.airlineCode === flight.airline)?.airline ?? flight.airline ?? "",
    airlineCode: flight.airline ?? "",
    origin: route?.origin ?? flight.from ?? "",
    originCode: flight.from ?? "",
    originLat: route?.originLat ?? 0,
    originLon: route?.originLon ?? 0,
    scheduledTime: bangkokClock(flight.scheduled),
    estimatedTime: bangkokClock(flight.expected),
    status: flight.landed ? "landed" : lateMinutes >= 15 ? "delayed" : "en-route",
    aircraft: flight.aircraft ?? undefined,
    country: route?.country ?? "",
    countryCode: route?.countryCode ?? "",
    paxEstimate: null,
    distance: route?.distance ?? 0,
  };
}

/** How many minutes ahead a board still reaches. Zero when it is old or used up. */
export function boardReach(flights: BoardFlight[], now: number): number {
  const last = Math.max(0, ...flights.map((flight) => Date.parse(flight.expected)));
  return Math.max(0, Math.round((last - now) / 60_000));
}

export async function loadFlightArrivals(options?: {
  scenario?: GovernorScenarioId | null;
}): Promise<FlightArrivalsResponse> {
  // Live mode shows the real board or none. The modelled schedule is for drills.
  let arrivals: FlightArrival[] = [];
  let source: FlightArrivalsResponse["source"] = options?.scenario && options.scenario !== "live" ? "simulation" : "unavailable";
  const scenario = options?.scenario ?? "live";

  let observedAt: string | null = null;
  let coversMinutes: number | null = null;

  if (scenario === "live") {
    const board = await cached("hkt-board", 120, async () =>
      (await readIngest<ArrivalsBoard>("arrivals:latest", "/arrivals")).data,
    ).catch(() => null);
    const flights = (board?.flights ?? []).filter((flight) => !flight.cancelled);
    const reach = boardReach(flights, Date.now());
    if (board?.generatedAt && reach > 0) {
      arrivals = flights.map(fromBoard);
      source = "live";
      observedAt = board.generatedAt;
      coversMinutes = reach;
    }
  } else {
    arrivals = generateDailySchedule();
  }

  arrivals = applyArrivalScenario(arrivals, scenario);

  const generatedAt = new Date().toISOString();
  if (source === "simulation") observedAt = generatedAt;
  const byCountry: Record<string, number> = {};
  for (const arrival of arrivals) {
    const key = arrival.country || arrival.countryCode || "Unknown";
    byCountry[key] = (byCountry[key] ?? 0) + 1;
  }

  const mode: FeedMode = source === "live" ? "live" : source === "simulation" ? "modeled" : "degraded";

  return {
    airport: "Phuket International Airport",
    iata: HKT_IATA,
    timezone: "Asia/Bangkok",
    generatedAt,
    totalFlights: arrivals.length,
    coversMinutes,
    arrivals,
    byCountry,
    mode,
    source,
    sourceSummary: buildSourceSummary(mode, source, generatedAt, observedAt),
  };
}

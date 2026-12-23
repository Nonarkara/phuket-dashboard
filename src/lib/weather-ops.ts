import { loadTmdWarnings } from "./tmd-warnings";
import { buildFreshness } from "./freshness";
import { loadMarineStatus } from "./governor";
import { openMeteo } from "./open-meteo";
import { loadRainfallPoints } from "./rainfall";
import type {
  ExecutiveStatus,
  GovernorScenarioId,
  MarineStatusResponse,
  MetricEvidence,
  OperationalWeatherResponse,
  RainfallPoint,
  SourceSummary,
} from "../types/dashboard";

const PHUKET_AIRPORT = { lat: 8.1132, lng: 98.3069 };

function weatherCodeLabel(code: number | null) {
  if (code === null) {
    return "No weather reading";
  }

  if ([95, 96, 99].includes(code)) return "Thunderstorm";
  if ([61, 63, 65, 80, 81, 82].includes(code)) return "Rain";
  if ([51, 53, 55].includes(code)) return "Drizzle";
  if ([45, 48].includes(code)) return "Fog";
  if ([1, 2, 3].includes(code)) return "Cloud cover";
  return "Clear to mixed";
}

function deriveStatus({
  rainfallMm,
  windKph,
  warningLevel,
}: {
  rainfallMm: number | null;
  windKph: number | null;
  warningLevel: ExecutiveStatus;
}): ExecutiveStatus {
  if (warningLevel === "intervene" || (rainfallMm ?? 0) >= 45 || (windKph ?? 0) >= 35) {
    return "intervene";
  }

  if (warningLevel === "watch" || (rainfallMm ?? 0) >= 20 || (windKph ?? 0) >= 20) {
    return "watch";
  }

  return "stable";
}

function summarizeSeaState(marine: MarineStatusResponse) {
  const lead = [...marine.corridors].sort((left, right) => {
    const weight = { intervene: 3, watch: 2, stable: 1 } as const;
    return weight[right.status] - weight[left.status];
  })[0];

  if (!lead) {
    return "No marine posture";
  }

  if (lead.waveHeightMeters !== null) {
    return `${lead.waveHeightMeters.toFixed(1)}m waves`;
  }

  return lead.alertPosture || lead.label;
}

async function fetchOpenMeteoWeather() {
  const payload = await openMeteo<{
    current?: {
      time?: string;
      temperature_2m?: number;
      relative_humidity_2m?: number;
      wind_speed_10m?: number;
      precipitation?: number;
      weather_code?: number;
    };
  }>(
    `https://api.open-meteo.com/v1/forecast?latitude=${PHUKET_AIRPORT.lat}&longitude=${PHUKET_AIRPORT.lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation,weather_code&timezone=Asia%2FBangkok`,
  );
  return payload?.current ?? null;
}

async function loadWarningLevel(): Promise<ExecutiveStatus> {
  const levels = ((await loadTmdWarnings()) ?? []).flatMap((notice) => [notice.sea, notice.land]);
  return levels.includes("intervene") ? "intervene" : levels.includes("watch") ? "watch" : "stable";
}

function localRainfallPeak(rainfall: RainfallPoint[]) {
  const localNodes = rainfall.filter((point) =>
    ["Phuket Town", "Patong", "Phuket Airport", "Kamala"].includes(point.label),
  );
  const values = (localNodes.length > 0 ? localNodes : rainfall)
    .map((point) => point.value)
    .filter((value) => Number.isFinite(value));
  return values.length > 0 ? Math.max(...values) : null;
}

function buildSourceSummary(
  mode: OperationalWeatherResponse["mode"],
  freshness: OperationalWeatherResponse["freshness"],
  warningLevel: ExecutiveStatus,
  scenario: GovernorScenarioId,
): SourceSummary {
  const scenarioMode = scenario !== "live";

  return {
    label:
      scenarioMode
        ? "Scenario weather model"
        : mode === "live"
          ? "Operational weather model"
          : "Open-Meteo weather",
    mode,
    sources: scenarioMode
      ? [`${scenario} weather drill`, "Rainfall cache", "Marine corridor status"]
      : warningLevel !== "stable"
        ? ["Open-Meteo forecast", "Marine corridor status", "TMD warnings"]
        : ["Open-Meteo forecast", "Marine corridor status"],
    note:
      scenarioMode
        ? "Weather pressure is being forced into a deterministic drill mode."
        : mode === "degraded"
          ? "No record from Open-Meteo weather right now."
          : warningLevel !== "stable"
            ? "Live TMD warnings are layered into the weather picture."
            : "Weather picture is built from Open-Meteo plus marine posture.",
    freshness,
  };
}

export async function loadOperationalWeather(options?: {
  rainfall?: RainfallPoint[];
  marine?: MarineStatusResponse;
  scenario?: GovernorScenarioId | null;
}): Promise<OperationalWeatherResponse> {
  const scenario = options?.scenario ?? "live";
  const scenarioMode = scenario !== "live";
  const [currentWeather, rainfall, marine, warningLevel] = await Promise.all([
    scenarioMode ? Promise.resolve(null) : fetchOpenMeteoWeather(),
    options?.rainfall ? Promise.resolve(options.rainfall) : loadRainfallPoints(),
    options?.marine
      ? Promise.resolve(options.marine)
      : loadMarineStatus({ scenario }),
    scenarioMode ? Promise.resolve("stable" as const) : loadWarningLevel(),
  ]);

  const generatedAt = new Date().toISOString();
  // Stored rainfall carries no age here, so it only seeds the drills.
  let rainfallMm =
    currentWeather?.precipitation ?? (scenarioMode ? localRainfallPeak(rainfall) : null);
  let windKph = currentWeather?.wind_speed_10m ?? null;
  let temperatureC = currentWeather?.temperature_2m ?? null;
  let humidityPct = currentWeather?.relative_humidity_2m ?? null;
  let condition = weatherCodeLabel(currentWeather?.weather_code ?? null);

  if (scenario === "tourism-surge-weekend") {
    rainfallMm = 8;
    windKph = 15;
    temperatureC = temperatureC ?? 31;
    humidityPct = humidityPct ?? 74;
    condition = "Tourism surge weekend";
  } else if (scenario === "red-monsoon-day") {
    rainfallMm = Math.max(rainfallMm ?? 0, 56);
    windKph = Math.max(windKph ?? 0, 38);
    temperatureC = temperatureC ?? 27;
    humidityPct = humidityPct ?? 92;
    condition = "Red monsoon";
  } else if (scenario === "stable-recovery-day") {
    rainfallMm = Math.max(rainfallMm ?? 0, 4);
    windKph = Math.max(windKph ?? 0, 12);
    temperatureC = temperatureC ?? 30;
    humidityPct = humidityPct ?? 70;
    condition = "Stable recovery";
  }

  const noReading = !scenarioMode && (rainfallMm === null || windKph === null);
  const measured = deriveStatus({
    rainfallMm,
    windKph,
    warningLevel,
  });
  const status = noReading && measured === "stable" ? "watch" : measured;
  const seaState = summarizeSeaState(marine);
  const mode = scenarioMode ? "modeled" : noReading ? "degraded" : "live";
  const freshness = buildFreshness({
    checkedAt: generatedAt,
    observedAt:
      scenarioMode
        ? generatedAt
        : currentWeather?.time
          ? new Date(`${currentWeather.time}+07:00`).toISOString()
          : null,
    fallbackTier: scenarioMode ? "scenario" : noReading ? "unavailable" : "live",
    sourceIds: scenarioMode
      ? [`${scenario} weather drill`, "Marine corridor status"]
      : ["Open-Meteo forecast", "Marine corridor status"],
  });
  const evidence: MetricEvidence[] = [
    {
      id: "ops-weather-rain",
      label: "Rain load",
      value: rainfallMm,
      displayValue: rainfallMm !== null ? `${rainfallMm.toFixed(1)} mm` : "--",
      source: "Open-Meteo forecast",
      freshness,
    },
    {
      id: "ops-weather-wind",
      label: "Wind speed",
      value: windKph,
      displayValue: windKph !== null ? `${windKph.toFixed(0)} kph` : "--",
      source: "Open-Meteo forecast",
      freshness,
    },
  ];

  return {
    generatedAt,
    mode,
    status,
    condition,
    summary: noReading
      ? warningLevel !== "stable"
        ? "The weather office has a warning out. No record from Open-Meteo weather right now."
        : "No record from Open-Meteo weather right now."
      : status === "intervene"
        ? "The weather is bad enough to delay roads and boat departures."
        : status === "watch"
          ? "Rain and wind need to stay in the transfer picture, but the corridor is still manageable."
          : "Rain and wind at the airport are below the watch level.",
    temperatureC,
    humidityPct,
    rainfallMm,
    windKph,
    seaState,
    sourceSummary: buildSourceSummary(mode, freshness, warningLevel, scenario),
    freshness,
    evidence,
  };
}

import type {
  AseanGdpDatum,
  ApiSourceResponse,
  BriefingPayload,
  CopernicusPreviewResponse,
  EconomicIndicator,
  FireEvent,
  MarketRadarResponse,
  IncidentFeature,
  NewsResponse,
  RainfallPoint,
  RefugeeMovement,
  TickerResponse,
} from "../types/dashboard";

/**
 * What a route returns when its source has nothing: empty, never invented.
 * This wall is read as fact, so a gap must look like a gap. Modelled data lives
 * only in src/lib/scenario.ts drills, where it is labelled.
 */
const NEVER = new Date(0).toISOString();

export const fallbackIncidents: IncidentFeature[] = [];

export const fallbackFires: FireEvent[] = [];

export const fallbackEconomicIndicators: EconomicIndicator[] = [];

export const fallbackAseanGdp: AseanGdpDatum[] = [];

export const fallbackMarketRadarResponse: MarketRadarResponse = {
  generatedAt: "2026-03-11T09:00:00.000Z",
  data: fallbackEconomicIndicators,
  signals: fallbackEconomicIndicators,
  aseanGdp: fallbackAseanGdp,
  sources: [],
};

export const fallbackRefugees: RefugeeMovement[] = [];

export const fallbackRainfall: RainfallPoint[] = [];

export const fallbackNews: NewsResponse = { generatedAt: NEVER, news: [] };

export const fallbackTicker: TickerResponse = { generatedAt: NEVER, items: [] };

export const fallbackBriefing: BriefingPayload = {
  title: "No briefing available",
  summary: "No source has reported yet.",
  updatedAt: NEVER,
  priorities: [],
  marketSignals: [],
  outlook: "",
};

export const fallbackSources: ApiSourceResponse = {
  generatedAt: "2026-03-11T09:00:00.000Z",
  freshness: {
    checkedAt: "2026-03-11T09:00:00.000Z",
    observedAt: null,
    ageMinutes: null,
    maxAgeMinutes: 24 * 60,
    isFresh: false,
    fallbackTier: "reference",
    sourceIds: ["Phuket Dashboard reference catalog"],
  },
  sources: [
    {
      id: "source-01",
      label: "Operations briefing",
      url: "https://phuket-dashboard.local/api/briefings/latest",
      kind: "internal",
      target: "Phuket Dashboard",
      classification: "reference",
    },
    {
      id: "source-02",
      label: "Economic radar",
      url: "https://phuket-dashboard.local/api/markets",
      kind: "internal",
      target: "Phuket Dashboard",
      classification: "reference",
    },
    {
      id: "source-03",
      label: "Signal ticker",
      url: "https://phuket-dashboard.local/api/ticker",
      kind: "internal",
      target: "Phuket Dashboard",
      classification: "reference",
    },
    {
      id: "source-04",
      label: "Open-Meteo weather",
      url: "https://api.open-meteo.com/v1/forecast",
      kind: "external",
      target: "Open-Meteo",
      classification: "reference",
    },
    {
      id: "source-05",
      label: "Open-Meteo air quality",
      url: "https://air-quality-api.open-meteo.com/v1/air-quality",
      kind: "external",
      target: "Open-Meteo",
      classification: "reference",
    },
    {
      id: "source-06",
      label: "NASA GIBS true color",
      url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/",
      kind: "external",
      target: "NASA GIBS",
      classification: "reference",
    },
    {
      id: "source-07",
      label: "GISTDA Disaster Platform",
      url: "https://disaster.gistda.or.th/services/open-api",
      kind: "external",
      target: "GISTDA",
      classification: "reference",
    },
    {
      id: "source-08",
      label: "TMD / NDWC alerts",
      url: "https://data.tmd.go.th/api/WeatherWarningNews/v2/?uid=api&ukey=api12345",
      kind: "external",
      target: "TMD / NDWC",
      classification: "reference",
    },
    {
      id: "source-09",
      label: "AIS provider",
      url: "https://www.aishub.net/api",
      kind: "external",
      target: "MarineTraffic / AISHub",
      classification: "reference",
    },
    {
      id: "source-10",
      label: "TAT Data API",
      url: "https://tatdataapi.io",
      kind: "external",
      target: "Tourism Authority of Thailand",
      classification: "reference",
    },
  ],
};

export const fallbackCopernicusPreview: CopernicusPreviewResponse = {
  updatedAt: "2026-03-11T09:00:00.000Z",
  focusDate: "2026-02-25",
  imagerySources: [
    {
      id: "viirsTrueColor",
      label: "VIIRS True Color",
      description: "Broad true-color composite for fast regional situational review.",
    },
    {
      id: "modisFalseColor",
      label: "MODIS False Color",
      description: "False-color land and burn-scar view with stronger terrain and vegetation contrast.",
    },
    {
      id: "blueMarble",
      label: "Blue Marble Relief",
      description: "Shaded relief base for terrain-first orientation across coastlines, hills, and island approaches.",
    },
  ],
};

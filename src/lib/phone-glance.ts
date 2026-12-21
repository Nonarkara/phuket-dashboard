export type GlanceLang = "en" | "th" | "zh";

export type OperatorGlance = {
  corridor: string;
  /** Null means the feed is not answering. It is never shown as zero. */
  arrivals: number | null;
  buses: number | null;
  roads: number | null;
  boats: number | null;
};

type ShownGlance = Record<keyof OperatorGlance, string>;

const shown = (n: number | null | undefined) => (n == null ? "–" : String(n));

export function glanceLangFromParam(value: string | null | undefined): GlanceLang | null {
  const v = (value ?? "").toLowerCase();
  if (v === "en" || v.startsWith("en-")) return "en";
  if (v === "th" || v.startsWith("th-")) return "th";
  if (v === "zh" || v.startsWith("zh")) return "zh";
  return null;
}

const COPY = {
  en: {
    arrivals: (n: string) => `Flights ${n}`,
    buses: (n: string) => `Buses ${n}`,
    roads: (n: string) => `Roads ${n}`,
    boats: (n: string) => `Boats ${n}`,
    aria: (g: ShownGlance) =>
      `${g.corridor}. Arrivals in the next 60 minutes: ${g.arrivals}. Buses moving: ${g.buses}. Road events: ${g.roads}. Boat contacts: ${g.boats}.`,
    brief: [
      ["Arrivals in the next 60 minutes", "arrivals"],
      ["Buses moving", "buses"],
      ["Road events", "roads"],
      ["Boat contacts", "boats"],
    ] as const,
  },
  th: {
    arrivals: (n: string) => `บิน ${n}`,
    buses: (n: string) => `รถ ${n}`,
    roads: (n: string) => `ถนน ${n}`,
    boats: (n: string) => `เรือ ${n}`,
    aria: (g: ShownGlance) =>
      `${g.corridor}. เที่ยวบินขาเข้าใน 60 นาที: ${g.arrivals}. รถโดยสารที่กำลังวิ่ง: ${g.buses}. เหตุการณ์บนถนน: ${g.roads}. เรือที่มีสัญญาณ AIS: ${g.boats}.`,
    brief: [
      ["เที่ยวบินขาเข้าใน 60 นาที", "arrivals"],
      ["รถโดยสารที่กำลังวิ่ง", "buses"],
      ["เหตุการณ์บนถนน", "roads"],
      ["เรือที่มีสัญญาณ AIS", "boats"],
    ] as const,
  },
  zh: {
    arrivals: (n: string) => `航班 ${n}`,
    buses: (n: string) => `巴士 ${n}`,
    roads: (n: string) => `道路 ${n}`,
    boats: (n: string) => `船舶 ${n}`,
    aria: (g: ShownGlance) =>
      `${g.corridor}. 未来60分钟进港: ${g.arrivals}. 行驶中的巴士: ${g.buses}. 道路事件: ${g.roads}. 船舶联系: ${g.boats}.`,
    brief: [
      ["未来60分钟进港", "arrivals"],
      ["行驶中的巴士", "buses"],
      ["道路事件", "roads"],
      ["船舶联系", "boats"],
    ] as const,
  },
} as const;

export function glancePresentation(lang: GlanceLang, glance: OperatorGlance | null) {
  const corridor = glance?.corridor ?? "Phuket";
  const arrivals = shown(glance?.arrivals);
  const buses = shown(glance?.buses);
  const roads = shown(glance?.roads);
  const boats = shown(glance?.boats);
  const copy = COPY[lang];
  const full = { corridor, arrivals, buses, roads, boats };
  return {
    corridor,
    counts: [
      copy.arrivals(arrivals),
      copy.buses(buses),
      copy.roads(roads),
      copy.boats(boats),
    ],
    aria: copy.aria(full),
    brief: copy.brief.map(([label, key]) => ({
      label,
      value: full[key],
    })),
  };
}

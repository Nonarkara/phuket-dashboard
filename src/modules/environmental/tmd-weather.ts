import { loadTmdWarnings } from "../../lib/tmd-warnings";
import type { ModuleDefinition } from "../../types/modules";

interface TmdWarning {
  title: string;
  description: string;
  date: string;
  type: string;
  area: string;
}

export const tmdWeather: ModuleDefinition<TmdWarning[]> = {
  id: "tmd-weather",
  label: "TMD Weather Warnings",
  category: "environmental",
  description:
    "Thai Meteorological Department weather warnings, forecasts, and severe weather alerts for Thailand.",
  pollInterval: 600,
  uiType: "feed",

  async fetchData() {
    const notices = await loadTmdWarnings();
    if (!notices) throw new Error("TMD is not answering");
    return notices.map((notice) => ({
      title: notice.title,
      description: "",
      date: notice.issuedAt,
      type: "warning",
      area: "Thailand",
    }));
  },
};

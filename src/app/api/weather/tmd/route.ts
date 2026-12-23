import { NextResponse } from "next/server";
import { loadTmdWarnings } from "../../../../lib/tmd-warnings";

/**
 * TMD Weather Data Proxy
 *
 * Proxies Thai Meteorological Department data.
 * Warnings need no key. The 7-day forecast needs TMD_UID and TMD_UKEY.
 */

export async function GET() {
  const uid = process.env.TMD_UID;
  const ukey = process.env.TMD_UKEY;

  const notices = await loadTmdWarnings();
  const warnings = (notices ?? []).map((notice) => ({
    title: notice.title,
    description: "",
    date: notice.issuedAt,
  }));

  if (!uid || !ukey) {
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      provider: "Thai Meteorological Department",
      status: notices ? "warnings_only" : "unavailable",
      note: "Set TMD_UID and TMD_UKEY to add the 7-day forecast",
      warnings,
      forecast: null,
      sources: ["https://data.tmd.go.th/api/"],
    });
  }

  let forecast: unknown = null;

  // 7-day forecast for Phuket region
  try {
    const res = await fetch(
      `https://data.tmd.go.th/api/WeatherForecast7Days/V2/?uid=${uid}&ukey=${ukey}&format=json`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(8000) },
    );

    if (res.ok) {
      forecast = await res.json();
    }
  } catch {
    // TMD may be intermittent
  }

  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    provider: "Thai Meteorological Department",
    status: notices ? "ok" : "unavailable",
    warnings,
    forecast,
    sources: [
      "https://data.tmd.go.th/api/WeatherWarningNews/V2/",
      "https://data.tmd.go.th/api/WeatherForecast7Days/V2/",
    ],
  });
}

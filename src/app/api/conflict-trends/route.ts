import { NextResponse } from "next/server";
import { isDatabaseConfigured, query } from "../../../lib/db";
import { getErrorMessage } from "../../../lib/errors";
import type { ConflictTrendsResponse } from "../../../types/dashboard";

interface ProvincialTrendRow {
  label: string;
  current: number;
  previous: number;
}

const noData: ConflictTrendsResponse = {
  provincialData: { labels: [], current: [], yoy: [] },
  // No source counts deaths here. This used to return average rainfall under this name.
  fatalities: { labels: [], data: [] },
};

export async function GET() {
  try {
    const provincialRes = await query<ProvincialTrendRow>(`
        WITH location_buckets AS (
          SELECT
            COALESCE(location, 'Unspecified') AS label,
            COUNT(*) FILTER (
              WHERE event_date >= CURRENT_DATE - INTERVAL '60 days'
            )::int AS current,
            COUNT(*) FILTER (
              WHERE event_date < CURRENT_DATE - INTERVAL '60 days'
              AND event_date >= CURRENT_DATE - INTERVAL '120 days'
            )::int AS previous
          FROM events
          GROUP BY 1
        )
        SELECT label, current, previous
        FROM location_buckets
        WHERE current > 0 OR previous > 0
        ORDER BY current DESC, previous DESC, label ASC
        LIMIT 6
      `);

    if (provincialRes.rows.length === 0) {
      return NextResponse.json(noData);
    }

    const response: ConflictTrendsResponse = {
      provincialData: {
        labels: provincialRes.rows.map((row) => row.label),
        current: provincialRes.rows.map((row) => row.current),
        yoy: provincialRes.rows.map((row) => row.previous),
      },
      fatalities: noData.fatalities,
    };

    return NextResponse.json(response);
  } catch (error: unknown) {
    if (isDatabaseConfigured) console.error("Conflict trends query error:", getErrorMessage(error));
    return NextResponse.json(noData);
  }
}

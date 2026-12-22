/**
 * Phuket airport arrivals board from AirLabs. Pure, so test.mjs can check it.
 *
 * One aircraft sold under six airline codes comes back as six rows. Only the row of
 * the airline that flies it is a flight, or the board would count three times too many.
 */
export function toArrivals(rows) {
  const iso = (utc) => (utc ? `${utc.replace(" ", "T")}:00Z` : null);
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row.flight_iata && row.arr_time_utc && !row.cs_flight_iata)
    .map((row) => ({
      flight: row.flight_iata,
      callsign: row.flight_icao ?? null,
      airline: row.airline_iata ?? null,
      from: row.dep_iata ?? null,
      scheduled: iso(row.arr_time_utc),
      expected: iso(row.arr_actual_utc ?? row.arr_estimated_utc ?? row.arr_time_utc),
      landed: row.status === "landed",
      cancelled: row.status === "cancelled",
      aircraft: row.aircraft_icao ?? null,
    }))
    .sort((a, b) => a.expected.localeCompare(b.expected));
}

/** AirLabs' free plan is 1,000 calls a month: every third 15-minute tick is 992. */
export function arrivalsDue(now) {
  return Math.floor(now / 900_000) % 3 === 0;
}

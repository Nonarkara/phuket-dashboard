import { cached, setCache } from "./cache";

/**
 * Every current-conditions call to Open-Meteo goes through here. Its readings change every
 * 15 minutes and the free tier stops at 10,000 calls a day; one wall polling uncached
 * used that up by the afternoon. A failure is remembered for a minute, then retried.
 */
export async function openMeteo<T>(url: string): Promise<T | null> {
  const key = `open-meteo:${url}`;
  try {
    const { data } = await cached<{ data: T | null }>(key, 900, async () => {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(15_000),
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(`Open-Meteo ${response.status}`);
      return { data: (await response.json()) as T };
    });
    return data;
  } catch {
    setCache(key, { data: null }, 60);
    return null;
  }
}

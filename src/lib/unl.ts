import { cached } from "./cache";

/** UNL calls are paid for with our key and the routes are public, so spending has a ceiling. */
const HOURLY_LIMIT = 240;
let calls: number[] = [];

export function mayCallUnl(count: number): boolean {
  const hourAgo = Date.now() - 3_600_000;
  calls = calls.filter((at) => at > hourAgo);
  if (calls.length + count > HOURLY_LIMIT) return false;
  for (let i = 0; i < count; i += 1) calls.push(Date.now());
  return true;
}

/** Phuket and the bridge, rounded to about 100 m so repeat clicks share one answer. */
export function phuketPoint(point: { lat?: unknown; lng?: unknown } | null | undefined) {
  const { lat, lng } = point ?? {};
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (!(lat >= 7.4 && lat <= 8.6 && lng >= 97.9 && lng <= 98.9)) return null;
  return { lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 };
}

export const unlCached = <T>(key: string, compute: () => Promise<T>) => cached(`unl:${key}`, 3600, compute);

/** Cloudflare counts per visitor across all its servers. Elsewhere there is no binding and this passes. */
export async function visitorMayCall(request: Request): Promise<boolean> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = getCloudflareContext(); // see ingest.ts: the async form starts wrangler
    const limiter = (env as unknown as Record<string, unknown>).UNL_LIMIT as
      | { limit(options: { key: string }): Promise<{ success: boolean }> }
      | undefined;
    if (!limiter) return true;
    return (await limiter.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" })).success;
  } catch {
    return true;
  }
}

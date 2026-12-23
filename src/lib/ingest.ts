/**
 * Reads what workers/ingest publishes to KV on its cron.
 *
 * On Cloudflare we read the shared namespace directly: a Worker-to-Worker fetch on the
 * same zone is rejected with error 1042. Anywhere else (the Studio, next dev) there is
 * no binding, so we use the ingest worker's public address.
 */
const INGEST_URL = "https://phuket-ingest.drnon.workers.dev";

/** Only the one method we call: cheaper than depending on @cloudflare/workers-types. */
type KvReader = { get(key: string, type: "json"): Promise<unknown> };

async function readFromKv<T>(key: string): Promise<{ data: T | null; note: string }> {
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    // Never the async form: off Cloudflare it starts wrangler and two workerd processes inside
    // this server, and wrangler replaces the fetch dispatcher for every feed. This form throws.
    const ctx = getCloudflareContext();
    const kv = (ctx.env as unknown as Record<string, unknown>).PHUKET_KV as KvReader | undefined;
    if (!kv) return { data: null, note: "no-binding" };
    const data = (await kv.get(key, "json")) as T | null;
    return { data, note: data ? "kv" : "kv-empty" };
  } catch (e) {
    const message = String((e as Error)?.message ?? e).trim();
    return { data: null, note: message.includes("getCloudflareContext") ? "url" : `kv-error:${message.slice(0, 60)}` };
  }
}

/** `note` says which path answered, so a silent fallback is visible instead of guessed at. */
export async function readIngest<T>(kvKey: string, path: string): Promise<{ data: T; note: string }> {
  const kv = await readFromKv<T>(kvKey);
  if (kv.data) return { data: kv.data, note: kv.note };
  const res = await fetch(`${INGEST_URL}${path}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`ingest ${res.status}`);
  return { data: (await res.json()) as T, note: kv.note };
}

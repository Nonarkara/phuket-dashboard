/**
 * Simple in-memory cache for API responses.
 * Prevents re-fetching external APIs on every request.
 * Cache lives as long as the server process (resets on deploy).
 */

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

/** Get cached value, or null if expired/missing */
export function getCache<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

/** Set cached value with TTL in seconds */
export function setCache<T>(key: string, data: T, ttlSeconds: number): void {
  // A server that runs for months must not keep every expired answer.
  if (store.size > 500) {
    for (const [k, entry] of store) if (Date.now() > entry.expiresAt) store.delete(k);
  }
  store.set(key, { data, expiresAt: Date.now() + ttlSeconds * 1000 });
}

/** Force-evict a cache key so the next read recomputes. */
export function invalidateCache(key: string): void {
  store.delete(key);
}

/** Get cached value or compute it. Prevents thundering herd with a pending promise. */
const pending = new Map<string, Promise<unknown>>();
const COMPUTE_DEADLINE_MS = 45_000;

export async function cached<T>(key: string, ttlSeconds: number, compute: () => Promise<T>): Promise<T> {
  const hit = getCache<T>(key);
  if (hit !== null) return hit;

  // If already computing, wait for that result
  const inflight = pending.get(key);
  if (inflight) return inflight as Promise<T>;

  // Everyone waits on the same promise, so one that never settles would freeze this key for good.
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${key} took over ${COMPUTE_DEADLINE_MS} ms`)), COMPUTE_DEADLINE_MS);
  });
  const promise = Promise.race([compute(), deadline])
    .then((result) => {
      setCache(key, result, ttlSeconds);
      return result;
    })
    .finally(() => {
      clearTimeout(timer);
      pending.delete(key);
    });

  pending.set(key, promise);
  return promise;
}

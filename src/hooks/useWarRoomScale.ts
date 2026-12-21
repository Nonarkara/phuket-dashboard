"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 3000px)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/**
 * Returns true when viewport width >= 3000px (74-inch 4K LED screen).
 * Used for:
 * - Lucide icon size props (numeric, can't use Tailwind)
 * - Array .slice() limits (show more items at 4K)
 * - Conditional layout changes (dual-column news, split-view map)
 *
 * The first render says false, as the server did, so the page hydrates cleanly.
 */
export function useWarRoomScale(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

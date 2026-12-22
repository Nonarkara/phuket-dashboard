// Shared wording and colours for the Lopburi war room. The colours are the
// text-safe variables from globals.css, so they hold 4.5:1 in light and dark.

import type { FloodStationStatus, LopburiFloodSummary } from "../../types/lopburi";

export const STATUS_COLOR: Record<FloodStationStatus, string> = {
  normal: "var(--success)",
  watch: "var(--warn)",
  warning: "var(--warn)",
  critical: "var(--danger)",
};

export const POSTURE_COLOR: Record<LopburiFloodSummary["basinPosture"], string> = {
  normal: "var(--success)",
  elevated: "var(--warn)",
  severe: "var(--danger)",
  unknown: "var(--dim)",
};

export function sentenceCase(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

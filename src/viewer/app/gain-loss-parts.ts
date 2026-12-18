/// <reference lib="esnext" />
import { signedPct, signedUsd } from './format';

/** which part of a change ($ or %) stands last, at the right edge of its column */
export type GlUnit = 'usd' | 'pct';

/**
 * A change in dollars and percent as two parts, each drawn in its own right-aligned sub-column (owner 2026-12-17: "Totals
 * also must be aligned"): the part a list is sorted by goes last, so the sorted values line up at the column's right edge
 * ("if we sort by $ then ... (+4.86%) +$3651.39"); `pct` last is the usual "+$12.30 (+1.25%)"
 */
export function gainLossParts(usd: number | undefined | null, pct: number | undefined | null, last: GlUnit = 'pct'): [string, string] {
  const u = signedUsd(usd);
  const p = `(${signedPct(pct)})`;
  return last === 'pct' ? [u, p] : [p, u];
}

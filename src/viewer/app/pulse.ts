/// <reference lib="esnext" />
// A card that got new numbers says so (owner 2026-12-01: "show more pronouncedly when something has been changed ... few
// smooth border highlights on the plate where new data arrived", "where data wasn't updated we don't need to highlight"):
// a card hands its mark, what it shows (`key`) and the version of the data it came from (`version`: the read time of the
// positions, the transactions or the 401k); it glows only when a new version brought a different `key`. A filter or an
// order switched by the owner changes the key with the same version: no glow; the first draw never glows

// `site`: whose data it is, for the notice that tells what glowed (app/pulse-notice.ts)
export interface PulseMark { key: string; version: string; site?: 'fidelity' | 'adp' }

/**
 * A version may join several sources with '|' (the positions read time, the transactions read time). A source that is
 * still missing (an empty part) is loading, not old: its first arrival after a page load is not new data (owner
 * 2026-12-02: after a reload Income always glowed, as the transactions came from the cache a moment after the positions)
 */
const loading = (version: string): boolean => version.split('|').some((part) => !part);
export function shouldPulse(prev: PulseMark | null, next: PulseMark): boolean {
  return !!prev && !loading(prev.version) && prev.version !== next.version && prev.key !== next.key;
}

/** a short text of what a card shows: rounded numbers and names, stable for equal content */
export const pulseKey = (...parts: unknown[]): string => JSON.stringify(parts, (_k, v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));

/** how long a card glows: three soft, slow pulses of 1.6 s (owner 2026-12-02: "a little bit slower and longer") */
export const PULSE_MS = 4800;

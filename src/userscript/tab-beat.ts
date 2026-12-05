/// <reference lib="esnext" />
// Each open tab of a site says it is alive under that site's mark (main.ts beatTab), one entry per tab: { tab id: ms of
// its last beat }. A tab that goes removes only its own entry. Until 0.1.100 the mark was one number for all tabs of the
// site, and a tab that navigated or closed deleted it, so for up to a minute a live tab of the same site looked closed
// and a viewer reload could open another one
export type Beats = Record<string, number>;

/** entries older than this are dropped when a tab beats (a tab beats every minute) */
export const BEAT_KEEP_MS = 10 * 60 * 1000;

/** the beats as kept; a plain number (a tab of the script before 0.1.100) counts as one tab */
export function beatsOf(raw: unknown): Beats {
  if (typeof raw === 'number' && Number.isFinite(raw)) return { '?': raw };
  if (!raw || typeof raw !== 'object') return {};
  const out: Beats = {};
  Object.keys(raw as Record<string, unknown>).forEach((k) => {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  });
  return out;
}

/** the newest beat of any tab, 0 when none */
export const lastBeat = (raw: unknown): number => Object.values(beatsOf(raw)).reduce((a, b) => Math.max(a, b), 0);

/** the beats with this tab's beat now, the stale ones gone */
export function withBeat(raw: unknown, id: string, now: number, keep = BEAT_KEEP_MS): Beats {
  const b = beatsOf(raw);
  const out: Beats = {};
  Object.keys(b).forEach((k) => { if (now - b[k]! < keep && b[k]! <= now + keep) out[k] = b[k]!; });
  out[id] = now;
  return out;
}

/** the beats without this tab (it closed or went to another page) */
export function withoutBeat(raw: unknown, id: string): Beats {
  const out = beatsOf(raw);
  delete out[id];
  return out;
}

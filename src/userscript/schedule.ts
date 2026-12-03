/// <reference lib="esnext" />
// When the API reads run (owner 2026-12-02: "lets do not differentiate if its trading hours or not ... I want to simplify
// and minimize potential errors"): by how long ago each one ran, never by the clock, the weekday or the market hours.
// The daily values, the tax info and the full transactions read (10 days again) run when their last run is
// READ_GAP_MS old; while 👀 is on the last days of the transactions every 10 minutes, at any hour. A read that was
// missed (the tab was closed) runs at the next page load. Before 2026-12-02 the reads waited for 9:30 and 20:00 New York
// on workdays (git history of this file)

export const READ_GAP_MS = 6 * 60 * 60_000; // the daily values, the tax info and the full transactions read: every 6 hours
export const TXNS_GAP_MS = 10 * 60_000; // 👀: the last days of the transactions at most every 10 minutes
export const DUE_TICK_MS = 5 * 60_000; // how often an open Fidelity page checks if a read is due

const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/** the New York calendar day (YYYY-MM-DD): the last day a read asks for */
export function nyDay(now: Date): string {
  const parts = NY.formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** never run, or run at least `gap` ago (a broken time counts as never) */
export const olderThan = (at: string | undefined, now: Date, gap: number): boolean =>
  !at || Number.isNaN(Date.parse(at)) || now.getTime() - Date.parse(at) >= gap;

/** the daily values: every READ_GAP_MS */
export const historyDue = (historyAt: string | undefined, now: Date): boolean => olderThan(historyAt, now, READ_GAP_MS);

/** the tax info of the year (qualified dividends): every READ_GAP_MS, like the daily values */
export const taxDue = (taxAt: string | undefined, now: Date): boolean => olderThan(taxAt, now, READ_GAP_MS);

/**
 * the transactions: `full` (10 days again) when the last full read is READ_GAP_MS old, and on a sync the owner asked
 * for (a reload of the viewer) at most every 10 minutes; `recent` (yesterday and today) every 10 minutes while 👀 is on;
 * else nothing. `lastAt` is the last read of either kind, `fullAt` the last full one
 */
export function txnsPlan(lastAt: string | undefined, fullAt: string | undefined, now: Date, watching: boolean, asked = false): 'full' | 'recent' | null {
  if (olderThan(fullAt, now, READ_GAP_MS)) return 'full';
  const waited = olderThan(lastAt, now, TXNS_GAP_MS);
  if (asked && waited) return 'full';
  return watching && waited ? 'recent' : null;
}

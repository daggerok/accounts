/// <reference lib="esnext" />
// The round trip to Positions (owner 2026-11-25: "remember which page has been opened to back to it when script
// done"; 👀: "each 10 minutes switch, do and go back"): before the script leaves a portfolio page for Positions it keeps
// that page here; on Positions it reads the grid, waits for the sheet write and the daily reads, then goes back. So the
// next sync opens Positions again (a fresh page) instead of finding it already open
import { SUMMARY_URL } from '../shared/sites';
import { PORTFOLIO_URL } from './header';

export const TRIP_KEY = 'accounts.trip'; // { from, at } in Tampermonkey storage
export const TRIP_MAX_MS = 3 * 60_000; // back after this even without a read (the grid never came, a long first read)
export const TRIP_STALE_MS = 10 * 60_000; // an older trip is forgotten: Positions opened later stays open

export type Trip = { from: string; at: number };

// the script's own way to Positions (owner 2026-12-06: after a read the tab goes back to the Summary "unless you opened
// Positions by hand in the last 10 minutes"): marked right before it leaves, so the next Positions page knows it was not
// opened by hand
export const SENT_KEY = 'accounts.sentToPositions'; // { at } in Tampermonkey storage
export const SENT_MAX_MS = 60_000; // a page that loads later than this after the mark was opened by hand

const positions = (url: URL) => /\/portfolio\/positions/.test(url.pathname);

/** the page to come back to: a portfolio page of Fidelity other than Positions */
export function tripFrom(href: string): string | null {
  try {
    const url = new URL(href);
    return href.startsWith(PORTFOLIO_URL) && !positions(url) ? href : null;
  } catch {
    return null;
  }
}

/** the kept trip while it is fresh and points to a page to come back to */
export function freshTrip(raw: unknown, now: number): Trip | null {
  const t = raw as Trip | null;
  if (!t || typeof t !== 'object' || typeof t.at !== 'number' || typeof t.from !== 'string') return null;
  if (now - t.at < 0 || now - t.at >= TRIP_STALE_MS) return null;
  return tripFrom(t.from) ? t : null;
}

/**
 * The trip of a Positions page: the kept one, or, right after the script's own login (`resumed`: its mark is fresh),
 * the way to the Summary: a login that lands on Positions reads there and goes on to the Summary (owner 2026-11-30:
 * "please back to summary page after all")
 */
export function tripOfPositions(kept: unknown, resumed: boolean, now: number): Trip | null {
  return freshTrip(kept, now) ?? (resumed ? { from: SUMMARY_URL, at: now } : null);
}

/** go back now? after the read once nothing runs, or when the trip took too long */
export function backNow(p: { trip: Trip; now: number; read: boolean; busy: boolean }): boolean {
  return (p.read && !p.busy) || p.now - p.trip.at >= TRIP_MAX_MS;
}

/** the page's short name for the panel and the notification: summary, activity, ... */
export function pageName(href: string): string {
  try {
    const parts = new URL(href).pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] ?? 'portfolio';
  } catch {
    return 'portfolio';
  }
}

/** when this Positions page counts as opened by hand: its load, unless the script sent it here a moment ago */
export function handAtLoad(sent: unknown, now: number): number {
  const at = (sent as { at?: unknown } | null)?.at;
  return typeof at === 'number' && now - at >= 0 && now - at < SENT_MAX_MS ? 0 : now;
}

/**
 * Positions without a trip goes on to the Summary (owner 2026-12-06, "previously we were back to summary"): after a
 * read, once nothing runs, unless the owner opened or used this page by hand (`handAt`: the load of a page opened by
 * hand, a click, a key or a scroll on it) in the last 10 minutes
 */
export function backToSummary(p: { now: number; handAt: number; read: boolean; busy: boolean }): boolean {
  return p.read && !p.busy && p.now - p.handAt >= TRIP_STALE_MS;
}

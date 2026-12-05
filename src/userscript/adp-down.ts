/// <reference lib="esnext" />
// ADP's maintenance page (owner 2026-12-05, a screenshot: mykplan sent its tab to https://sorry.adp.com/ "Sorry, we're
// down for maintenance. ... We expect to be available after December 5, 2026 6:00 AM Eastern", with a "- Refresh -" link
// to mykplan). The script reads the time from the page, keeps it (main.ts ADP_DOWN_KEY), opens no new ADP tab until then,
// says it once per maintenance window and takes the tab back to the site's start page by itself after it (owner
// 2026-12-05: "we must wait for the maintenance and check when it will be available by going to https://mykplan.adp.com/
// ... check if time is passed ... and retry... but do not click on page u see in the text - its wrong:
// https://mykplan.origin.adp.com/"): the page's own Refresh link is never used
import { LOGOFF_GAP_MS, mayLeaveLogoff } from './adp-sync';

/** the site a maintenance page is about, by its Refresh link; 'both' when it names neither (or both) */
export type DownSite = 'mykplan' | 'workforce' | 'both';
/** after the time on the page this much more before the tab goes back: the site may come up a little late */
export const DOWN_SETTLE_MS = 2 * 60 * 1000;
/**
 * one try of the site's start page per this gap, whatever brought the tab back to the maintenance page (still down
 * after the time on the page, or no time on it): never a tight loop (the gap of mykplan's Log Off page, adp-sync.ts)
 */
export const DOWN_RETRY_MS = LOGOFF_GAP_MS;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// "available after December 5, 2026 6:00 AM Eastern"; also "Dec. 5, 2026 at 6:00 a.m. ET" and any spacing
const AFTER = /available\s+after\s+([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\.?\s*(?:eastern|e[sd]?t)\b/i;

const dayOfWeek = (y: number, m: number, d: number): number => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
/** the day of the month of the n-th Sunday of a month */
const nthSunday = (y: number, m: number, n: number): number => 1 + ((7 - dayOfWeek(y, m, 1)) % 7) + 7 * (n - 1);

/**
 * New York's offset from UTC in hours for a wall time there: -4 (EDT) from the second Sunday of March 2:00 to the first
 * Sunday of November 2:00, else -5 (EST). The hour that comes twice in November counts as EST, the later of the two: an
 * "available after" time is then never too early
 */
export function nyOffsetHours(y: number, m: number, d: number, h: number): number {
  const start = nthSunday(y, 3, 2);
  const end = nthSunday(y, 11, 1);
  const afterStart = m > 3 || (m === 3 && (d > start || (d === start && h >= 2)));
  const beforeEnd = m < 11 || (m === 11 && (d < end || (d === end && h < 1)));
  return afterStart && beforeEnd ? -4 : -5;
}

/** the time the page expects the site back, as epoch ms, or null when the page names none */
export function downUntil(text: string): number | null {
  const m = AFTER.exec(text.replace(/\s+/g, ' '));
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.slice(0, 3).toLowerCase()) + 1;
  const day = Number(m[2]);
  const year = Number(m[3]);
  const h12 = Number(m[4]);
  const minute = Number(m[5]);
  if (month < 1 || day < 1 || day > 31 || h12 < 1 || h12 > 12 || minute > 59) return null;
  const hour = (h12 % 12) + (/p/i.test(m[6]!) ? 12 : 0);
  if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day) return null; // February 30
  return Date.UTC(year, month - 1, day, hour, minute) - nyOffsetHours(year, month, day, hour) * 3600_000;
}

/** which site the page is about, from the addresses of its links (the "- Refresh -" link goes to the site) */
export function downSite(hrefs: readonly string[]): DownSite {
  const mykplan = hrefs.some((h) => /mykplan/i.test(h));
  const workforce = hrefs.some((h) => /workforcenow/i.test(h));
  return mykplan === workforce ? 'both' : mykplan ? 'mykplan' : 'workforce';
}

/** one site's maintenance as kept: until when, whether the page named that time, and whether the page named no site */
export interface Down { until: number; known: boolean; both?: boolean }
export type DownMark = Partial<Record<'mykplan' | 'workforce', Down>>;

const downOf = (raw: unknown): Down | undefined => {
  const d = raw as Partial<Down> | null;
  return d && typeof d.until === 'number' && Number.isFinite(d.until) && typeof d.known === 'boolean' ? { until: d.until, known: d.known, ...(d.both === true ? { both: true } : {}) } : undefined;
};
/** the kept mark, junk dropped */
export function parseDown(raw: unknown): DownMark {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out: DownMark = {};
  const m = downOf(r.mykplan);
  const w = downOf(r.workforce);
  if (m) out.mykplan = m;
  if (w) out.workforce = w;
  return out;
}
/** the mark with this page's maintenance: one site, or both when the page names neither */
export function withDown(mark: DownMark, site: DownSite, until: number, known: boolean): DownMark {
  const d: Down = site === 'both' ? { until, known, both: true } : { until, known };
  return site === 'both' ? { ...mark, mykplan: d, workforce: d } : { ...mark, [site]: d };
}
/** the site works again: its maintenance goes, and so does one kept for both sites (the page did not say which) */
export function clearDown(mark: DownMark, site: 'mykplan' | 'workforce'): DownMark {
  const out: DownMark = { ...mark };
  delete out[site];
  const other = site === 'mykplan' ? 'workforce' : 'mykplan';
  if (out[other]?.both) delete out[other];
  return out;
}
/** the maintenance of a site that still holds now (its time plus DOWN_SETTLE_MS), or null */
export function downFor(mark: DownMark, site: 'mykplan' | 'workforce', now: number): Down | null {
  const d = mark[site];
  return d && now < d.until + DOWN_SETTLE_MS ? d : null;
}

/**
 * One notice per maintenance window (not one per reload of the page): `noticed` is the window told last, a new one is
 * told when it is about another site or names another time. The window ends when the site works again (main.ts clears
 * the noticed mark then)
 */
export interface Noticed { site: DownSite; until: number | null }
export function downNoticeDue(noticed: unknown, site: DownSite, until: number | null): boolean {
  const n = noticed as Partial<Noticed> | null;
  if (!n || typeof n !== 'object' || (n.site !== 'mykplan' && n.site !== 'workforce' && n.site !== 'both')) return true;
  return n.site !== site || (n.until ?? null) !== until;
}

/**
 * What the maintenance tab does, by itself (no ask of the viewer or 👀 needed): while the time on the page is ahead it
 * waits until that time plus DOWN_SETTLE_MS; once it passed it goes to the site's start page, one try per DOWN_RETRY_MS
 * (`leftAt`: the last try of any maintenance tab), so a page still up after its time, or back after a try, waits the
 * rest of the gap. With no time on the page it tries every DOWN_RETRY_MS, counted from the page load or the last try.
 * `at`: when to look again
 */
export type SorryNext = { next: 'go' } | { next: 'wait'; at: number };
export function sorryNext(s: { down: Down; loadedAt: number; leftAt: unknown; now: number }): SorryNext {
  const left = typeof s.leftAt === 'number' && s.leftAt <= s.now ? s.leftAt : 0;
  if (s.down.known && s.now < s.down.until + DOWN_SETTLE_MS) return { next: 'wait', at: s.down.until + DOWN_SETTLE_MS };
  const since = s.down.known ? left : Math.max(s.loadedAt, left);
  if (since && s.now - since < DOWN_RETRY_MS) return { next: 'wait', at: since + DOWN_RETRY_MS };
  return mayLeaveLogoff(s.leftAt, s.now) ? { next: 'go' } : { next: 'wait', at: s.now + DOWN_RETRY_MS };
}

/**
 * Does the site's start page answer at all (any answer, a redirect back here too)? A GET with no-cors, which tells only
 * a time limit or a failure apart from an answer. 'timeout': the site does not respond, the tab stays here and counts it
 * as a try (the script runs on no browser error page). 'error' comes at once for a dropped connection, but also when
 * this page's own rules forbid the request: the tab then goes anyway, so a rule of the page never keeps it here forever
 */
export type Probe = 'answer' | 'timeout' | 'error';
export const PROBE_TIMEOUT_MS = 20_000;
export async function probe(url: string, fetcher: (input: string, init?: RequestInit) => Promise<Response> = fetch, timeoutMs = PROBE_TIMEOUT_MS): Promise<Probe> {
  const stop = new AbortController();
  let late = false;
  const timer = setTimeout(() => { late = true; stop.abort(); }, timeoutMs);
  try {
    await fetcher(url, { mode: 'no-cors', credentials: 'include', cache: 'no-store', signal: stop.signal });
    return 'answer';
  } catch {
    return late ? 'timeout' : 'error';
  } finally {
    clearTimeout(timer);
  }
}

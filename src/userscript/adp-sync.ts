/// <reference lib="esnext" />
// The ADP 401k history on a mykplan tab (owner 2026-11-30): the Transaction History form is posted month by month, a
// query only (shared/adp/mykplan.ts). Same origin, the owner's own session. Nothing else is ever posted from here:
// `mykplanPost` refuses any other address, so the site's change forms (contributions, transfers, allocations) are out
import { HISTORY_PATH, SessionEnded, hiddenFields, historyFields, signedOut, type PostWindow } from '../shared/adp/mykplan';

/** the only form this script posts on mykplan */
export const mykplanAllowed = (path: string): boolean => path === HISTORY_PATH;
/** one second between requests: the site is old and slow, and a burst would look like a robot */
export const ADP_PAUSE_MS = 1000;
/** a page open again reads at most this often; 👀 and a reload of the viewer ask for more (main.ts onMykplan) */
export const ADP_GAP_MS = 60 * 60 * 1000;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET the form for a fresh view state, then POST the query of one window; `seen` tells each window as it is asked */
export function mykplanPost(fetcher: Fetch = fetch, pause = ADP_PAUSE_MS, seen: (from: string, to: string) => void = () => {}): PostWindow {
  return async (from, to) => {
    if (!mykplanAllowed(HISTORY_PATH)) throw new Error(`not allowed: ${HISTORY_PATH}`);
    seen(from, to);
    await sleep(pause);
    const form = await fetcher(HISTORY_PATH, { credentials: 'include', cache: 'no-store' });
    const page = await form.text();
    // the form page itself may already be a sign-in or an SSO page: nothing is posted then
    if (signedOut(form.url, page) || !/__VIEWSTATE/.test(page)) throw new SessionEnded();
    const body = new URLSearchParams();
    const hidden = hiddenFields(page);
    Object.keys(hidden).forEach((k) => body.set(k, hidden[k]!));
    const fields = historyFields(from, to);
    Object.keys(fields).forEach((k) => body.set(k, fields[k]!));
    await sleep(pause);
    const r = await fetcher(HISTORY_PATH, { method: 'POST', credentials: 'include', cache: 'no-store', body });
    return { url: r.url, html: await r.text() };
  };
}

/** the history is due on a page open: never read, or read more than ADP_GAP_MS ago */
export const adpDue = (at: string | undefined, now: number): boolean => !at || Number.isNaN(Date.parse(at)) || now - Date.parse(at) >= ADP_GAP_MS;

/**
 * A stopped read opens mykplan again and goes on after the sign-in (main.ts onMykplan); `n` counts those trips. Up to
 * RESUME_TRIES within the mark's age (owner 2026-11-30: "important is to eventually has all the data in order and login
 * by script"), then the owner is asked: a session that ends at once every time is not a loop to run forever
 */
export const RESUME_TRIES = 3;
export interface Resume { at: number; n: number }
/** the trips made so far by a mark read on a page load: none when there is no mark or it is old (a mark of 0.1.57 = 1) */
export function resumeTries(raw: unknown, now: number, maxAge: number): number {
  const r = raw as { at?: unknown; n?: unknown } | null;
  if (!r || typeof r.at !== 'number' || now - r.at >= maxAge) return 0;
  return typeof r.n === 'number' && r.n > 0 ? r.n : 1;
}
/** the mark of one more trip, or null when the trips are used up */
export const nextResume = (tries: number, now: number): Resume | null => (tries < RESUME_TRIES ? { at: now, n: tries + 1 } : null);

/**
 * A page under mykplan.adp.com that is not mykplan yet: ADP's SSO hold and redirect pages on the way in, or a sign-in
 * or timeout page. The script waits there: it does not read and does not use up the mark of a stopped read
 */
export const authPage = (url: string, html: string): boolean => signedOut(url, html);

/**
 * What the mykplan tab does with a read asked by the viewer (each reload): a page that just loaded reads; a page that is
 * reading takes it right after; an open page reloads first, as Fidelity does, and reads after the load (owner 2026-11-30:
 * "if I'm on viewer and refreshing, that refresh is seen only on fidelity, not on adp"); the load also renews the session
 */
export type AdpAsk = 'read' | 'queue' | 'reload';
export const adpAsk = (s: { justLoaded: boolean; busy: boolean }): AdpAsk => (s.justLoaded ? 'read' : s.busy ? 'queue' : 'reload');

/** how long after opening a mykplan tab no other one is opened, whatever that tab shows (a sign-in, a code to type) */
export const ADP_OPEN_GAP_MS = 5 * 60 * 1000;
/**
 * The viewer opens a mykplan tab, and the same way a Fidelity Positions tab (owner 2026-12-01: after a reload only the
 * 401k tab came back), in the background (👀 on, or a reload with 👀 on) only when no tab of that site of this script
 * beat in the last `fresh` ms (mykplan, its SSO pages and the ADP sign-in all beat) and none was opened in the last
 * ADP_OPEN_GAP_MS (owner 2026-11-30: "new windows opening for mykplan without login each time I do refresh on viewer")
 */
// `asked`: the owner pressed 👀 now: a tab opened a moment ago by a reload does not stop it, only a live ADP tab does
// (owner 2026-12-01: "when I closed fidelity and adp pages, after I clicked watch icon - only fidelity page has opened")
export const shouldOpenTab = (s: { seen: number; openedAt: number; now: number; fresh: number; asked?: boolean }): boolean =>
  s.now - s.seen > s.fresh && (s.asked === true || s.now - s.openedAt > ADP_OPEN_GAP_MS);

/**
 * One working ADP tab (owner 2026-11-30: "lets keep a single page then"): among the open mykplan and ADP sign-in tabs
 * one leads (reads, takes the viewer's asks, signs in), the others wait. A tab may take the lead when nobody holds it,
 * when the holder stopped beating (closed, crashed: ADP_LEAD_FRESH_MS) or when it holds it itself
 */
export const ADP_LEAD_FRESH_MS = 150_000;
export interface Lead { id: string; at: number }
export function mayLead(raw: unknown, me: string, now: number, fresh = ADP_LEAD_FRESH_MS): boolean {
  const l = raw as Partial<Lead> | null;
  return !l || typeof l.id !== 'string' || typeof l.at !== 'number' || l.id === me || now - l.at >= fresh || l.at > now;
}

/**
 * A half-dead mykplan session (owner 2026-12-01: "can u fix cases if sessions was expired?"): signed in, yet the history
 * answers an empty last price day and mykplan's own pages its GlobalError ("Close your browser and try again", seen
 * 2026-11-30). The tab goes through mykplan's entry for a fresh session at most once in REENTER_GAP_MS, then waits
 */
export const REENTER_GAP_MS = 60 * 60 * 1000;
export const mayReenter = (lastAt: unknown, now: number): boolean => typeof lastAt !== 'number' || lastAt > now || now - lastAt >= REENTER_GAP_MS;

/** mykplan's Log Off pages: an idle session timed out (ISITimeout.html), or the session logged off (ISIlogout.html) */
export const isAdpTimeout = (pathname: string): boolean => /^\/ParticipantNonSecure_Net\/ISI(Timeout|logout)\.html$/i.test(pathname);
/**
 * a Log Off page goes to the start page at most once in LOGOFF_GAP_MS: when mykplan logs off again right after that
 * sign-in, the tab waits and says so instead of signing in round and round
 */
export const LOGOFF_GAP_MS = 10 * 60 * 1000;
export const mayLeaveLogoff = (lastAt: unknown, now: number): boolean => typeof lastAt !== 'number' || lastAt > now || now - lastAt >= LOGOFF_GAP_MS;
/**
 * What the timed-out tab does (owner 2026-12-01: "if session expired we need to open from scratch and login"): mykplan's
 * entry again, so its sign-in types the saved login and the read goes on, when there is a reason to read: a fresh ask of
 * the viewer (a reload), or 👀 on and the hourly read due, or 👀 on and the daily table still missing days (`filling`,
 * owner 2026-12-07: "you must always do refreshes and keep it open active": the backfill does not wait for the hourly
 * read). Otherwise it waits on the page: signing in only to time out again would bring the sign-in to the front for nothing
 */
export const timeoutNext = (s: { asked: boolean; watching: boolean; due: boolean; filling?: boolean }): 'enter' | 'wait' =>
  (s.asked || (s.watching && (s.due || s.filling === true)) ? 'enter' : 'wait');

/**
 * mykplan's Log Off page never stays on screen (owner 2026-12-07: "after login we saw that page on a screen and nothing
 * else has happened ... we still see this session timeout page ... we must fix it!"): the tab goes to mykplan's start
 * page at once, which sends to the sign-in when the session is gone and to the 401k home when it is not, also when a
 * sign-in itself landed on a Log Off page. A loop guard: at most LOGOFF_TRIPS such trips in LOGOFF_TRIPS_MS, then the
 * tab stops on the page and says why; a read asked later (a reload of the viewer, 👀 and the hourly read due) tries
 * again once the window is free. The saved password stays bounded by the sign-in itself (signin.ts planSignin, retryAt)
 */
export const LOGOFF_TRIPS = 2;
export const LOGOFF_TRIPS_MS = 10 * 60 * 1000;
/**
 * the trips from a Log Off page still inside the window, oldest first; the single time kept up to 0.1.113 counts as one
 * trip, a time ahead of `now` (a clock set back) counts as none
 */
export function logoffTrips(raw: unknown, now: number): number[] {
  const list: unknown[] = typeof raw === 'number' ? [raw] : Array.isArray(raw) ? raw : [];
  return list
    .filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t <= now && now - t < LOGOFF_TRIPS_MS)
    .sort((a, b) => a - b)
    .slice(-LOGOFF_TRIPS);
}
/**
 * What the Log Off page does now: `go` to the start page (`trips`: the list to keep, this trip included), or `wait`
 * until `at`: ADP is down for maintenance (`down`, the maintenance page handles the site meanwhile), or the loop guard
 * holds (`loop`: LOGOFF_TRIPS trips in the window already)
 */
export type LogoffStep = { next: 'go'; trips: number[] } | { next: 'wait'; at: number; why: 'down' | 'loop' };
export function logoffNext(s: { trips: unknown; now: number; downUntil: number | null }): LogoffStep {
  if (s.downUntil !== null && s.downUntil > s.now) return { next: 'wait', at: s.downUntil, why: 'down' };
  const trips = logoffTrips(s.trips, s.now);
  if (trips.length >= LOGOFF_TRIPS) return { next: 'wait', at: trips[0]! + LOGOFF_TRIPS_MS, why: 'loop' };
  return { next: 'go', trips: trips.concat(s.now) };
}
/**
 * A trip from the Log Off page carries the mark of a read (the signed-in page reads the history at once) only when one is
 * wanted: a fresh ask of the viewer, or 👀 on and the hourly read due; a mark a stopped read left before its sign-in is
 * kept as it is (its trips count on). Days still missing (`filling`) need no mark: every signed-in page load runs the next
 * part of the daily table when its gap passed, so the history is not read again for them
 */
export const logoffResume = (s: { kept: boolean; asked: boolean; watching: boolean; due: boolean; filling?: boolean }): 'keep' | 'mark' | 'none' =>
  (s.kept ? 'keep' : timeoutNext({ asked: s.asked, watching: s.watching, due: s.due }) === 'enter' ? 'mark' : 'none');

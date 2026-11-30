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

/// <reference lib="esnext" />
// The ADP Workforce Now tab (owner 2026-12-03 and 2026-12-05): its pay statements and W-2 list for the Taxes page,
// read only with the page's own session (shared/adp/workforce.ts parses them). The tab opens third, only after the
// mykplan sign-in succeeded (same ADP sign-in, so Workforce lands signed in); later reloads of the viewer read Fidelity,
// mykplan and Workforce at the same time (mykplan.ts onMykplan, workforce.ts onWorkforce)
import { isPdf } from '../shared/adp/pay-slip';
import { WorkforceSignedOut, isStatementPdf, workforceAllowed, type WorkforceGet, type WorkforcePdfGet } from '../shared/adp/workforce';
import { LOGOFF_GAP_MS, mayLeaveLogoff } from './adp-sync';

declare const unsafeWindow: Window | undefined;

/** Myself -> Pay -> Pay & Tax Statements: the page the script reads on */
export const WORKFORCE_PAY_HASH = '#/Myself/PayandAnnualStatements';
export const isPayPage = (hash: string): boolean => /^#\/Myself\/PayandAnnualStatements(\b|\/|$|\?)/i.test(hash);
/** one second between requests, as on mykplan: no burst */
const WORKFORCE_PAUSE_MS = 1000;
/** an open page reads at most this often by itself; a reload of the viewer asks for more */
export const WORKFORCE_GAP_MS = 60 * 60 * 1000;
export const workforceDue = (at: string | undefined, now: number): boolean => !at || Number.isNaN(Date.parse(at)) || now - Date.parse(at) >= WORKFORCE_GAP_MS;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A slow connection (owner 2026-12-05: "Failed ADP pay statements read: Failed to fetch", "internet is slow", "just wait
// until some specific elemets will be here maybe? and setup some timeout for that", "and or retries"): the read waits
// for the page to finish loading, every request has a time limit, and a dropped or timed-out request or a 5xx or 429
// of the site is asked again after these pauses before it counts as failed
/** the pauses before the second and the third try */
const WORKFORCE_RETRY_WAITS_MS: readonly number[] = [3000, 10000];
/** one request, headers and body, at most this long */
const WORKFORCE_TIMEOUT_MS = 30_000; // owner 2026-12-05: "30 sec enough"
/** the page gets this long to load (its title names Pay & Tax Statements) before the read starts anyway */
export const WORKFORCE_READY_MS = 30_000; // owner 2026-12-05: "30 sec enough"
/** the page finished loading: its title names the statements page (seen live 2026-12-05: "ADP Workforce Now" while it loads, "ADP Workforce Now - Pay & Tax Statements" once it is there) */
export const payPageReady = (title: string): boolean => /statements/i.test(title);

/** a try that may pass when asked again: the connection dropped (fetch throws a TypeError), the time limit, a 5xx or 429 */
class Transient extends Error {}
export const transient = (err: unknown): boolean => err instanceof Transient || err instanceof TypeError || (err instanceof Error && (err.name === 'AbortError' || err.name === 'TimeoutError'));

/** checks every `stepMs` until `ready` says yes or `timeoutMs` passed; true when it got ready */
export async function waitFor(ready: () => boolean, timeoutMs: number, stepMs = 1000, now: () => number = Date.now): Promise<boolean> {
  const until = now() + timeoutMs;
  for (;;) {
    if (ready()) return true;
    if (now() >= until) return false;
    await sleep(stepMs);
  }
}

/**
 * One GET of an allowed address with the page's own credentials (CORS allowed from workforcenow.adp.com); an address that is
 * not `allowed` throws before a request goes out. 401 or 403 means the session ended, and so does the answer `take` takes
 * for a sign-in page; another failed status keeps its number, so a 5xx reads as the site's side (shared/site-trouble.ts)
 */
function reader<T>(allowed: (url: string) => boolean, accept: string, take: (r: Response) => Promise<T>, fetcher: Fetch, pause: number, waits: readonly number[], timeoutMs: number): (url: string) => Promise<T> {
  const what = (url: string) => (isStatementPdf(url) ? 'pay statement PDF' : /tax-statements$/.test(url) ? 'tax statements' : /pay-statements\?/.test(url) ? 'pay statements list' : 'pay statement');
  const once = async (url: string): Promise<T> => {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      const r = await fetcher(url, { credentials: 'include', cache: 'no-store', headers: { accept }, signal: stop.signal });
      if (r.status === 401 || r.status === 403) throw new WorkforceSignedOut();
      if (r.status >= 500 || r.status === 429) throw new Transient(`ADP Workforce ${what(url)} ${r.status}`);
      if (!r.ok) throw new Error(`ADP Workforce ${what(url)} ${r.status}`);
      return await take(r);
    } finally {
      clearTimeout(timer);
    }
  };
  return async (url) => {
    if (!workforceAllowed(url) || !allowed(url)) throw new Error(`not allowed: ${url.replace(/workers\/[^/?#]+/, 'workers/…')}`);
    await sleep(pause);
    for (let i = 0; ; i++) {
      try {
        return await once(url);
      } catch (err) {
        if (!transient(err) || i >= waits.length) throw err;
        await sleep(waits[i] ?? 0);
      }
    }
  };
}

const typeOf = (r: Response): string => r.headers.get('content-type') ?? '';
/** GET the list, a statement or the tax statements: JSON; a page that is not JSON is a sign-in */
export function workforceGet(fetcher: Fetch = fetch, pause = WORKFORCE_PAUSE_MS, waits: readonly number[] = WORKFORCE_RETRY_WAITS_MS, timeoutMs = WORKFORCE_TIMEOUT_MS): WorkforceGet {
  return reader<unknown>((url) => !isStatementPdf(url), 'application/json', async (r) => {
    if (!/json/i.test(typeOf(r))) throw new WorkforceSignedOut();
    return r.json();
  }, fetcher, pause, waits, timeoutMs);
}
/** GET the PDF of one statement (owner 2026-12-26), its bytes; a web page in its place is a sign-in, anything else no PDF */
export function workforcePdf(fetcher: Fetch = fetch, pause = WORKFORCE_PAUSE_MS, waits: readonly number[] = WORKFORCE_RETRY_WAITS_MS, timeoutMs = WORKFORCE_TIMEOUT_MS): WorkforcePdfGet {
  return reader(isStatementPdf, 'application/pdf', async (r) => {
    if (/html/i.test(typeOf(r))) throw new WorkforceSignedOut();
    const bytes = /^application\/pdf\b/i.test(typeOf(r)) ? new Uint8Array(await r.arrayBuffer()) : null;
    if (!bytes || !isPdf(bytes)) throw new Error('ADP Workforce pay statement PDF: the answer is no PDF');
    return bytes;
  }, fetcher, pause, waits, timeoutMs);
}

/** the worker id the page keeps (globalContextObject.sessionContext.user.associateOId), '' until the page has it */
export function workerIdOf(win: unknown): string {
  try {
    const g = (win as { globalContextObject?: { sessionContext?: { user?: { associateOId?: unknown } } } } | null)?.globalContextObject;
    const id = g?.sessionContext?.user?.associateOId;
    return typeof id === 'string' && /^[^/?#\s]+$/.test(id) ? id : '';
  } catch {
    return '';
  }
}

/**
 * fetch of the page's own window: the very call that answered from the owner's signed-in Workforce page on 2026-12-05;
 * the script's own fetch when the page's is not there
 */
export function pageFetch(): Fetch {
  const win = pageWindow() as { fetch?: unknown } | null;
  const f = win && typeof win.fetch === 'function' ? (win.fetch as typeof fetch) : null;
  return f ? (input, init) => f.call(win, input, init) : (input, init) => fetch(input, init);
}

/** the page's own window (the worker id lives there, outside the script's sandbox) */
export function pageWindow(): unknown {
  try { return typeof unsafeWindow !== 'undefined' && unsafeWindow ? unsafeWindow : window; } catch { return window; }
}

/**
 * The Workforce tab opens from a signed-in mykplan page (the sign-in succeeded there), from the working ADP tab only,
 * when a read is wanted: 👀 on, or the viewer asked on this load. `shouldOpen` is the same rule as for the other tabs
 * (adp-sync.ts shouldOpenTab: none beats, none opened in the last 5 minutes)
 */
export const openWorkforceNow = (s: { lead: boolean; watching: boolean; asked: boolean; shouldOpen: boolean }): boolean => s.lead && (s.watching || s.asked) && s.shouldOpen;

/**
 * a tab of the script opened a moment ago that landed on another Workforce page goes to Pay & Tax Statements (a hash of
 * the page's own app, no request); a page the owner opened himself stays where it is
 */
/**
 * Workforce's page of an ended session (owner 2026-12-05: `/public/logout_en.htm?now=...`, "You have logged out"): like
 * mykplan's Log Off pages it goes to the start page, which signs in with the saved login and goes on to Pay & Tax
 * Statements, when there is a reason to read and at most once in 10 minutes (adp-sync.ts timeoutNext, mayLeaveLogoff)
 */
export const isWorkforceLogout = (pathname: string): boolean => /^\/public\/logout(_[a-z]{2})?\.html?$/i.test(pathname);
export const OPENED_FRESH_MS = 10 * 60 * 1000; // the tab opens at the start page, a sign-in may come first (entry.ts)
export const goToPayPage = (s: { hash: string; openedAt: number; now: number }): boolean => !isPayPage(s.hash) && s.now - s.openedAt >= 0 && s.now - s.openedAt < OPENED_FRESH_MS;

/**
 * Workforce's app page after a sign-in that did not carry over (owner 2026-12-05, a screenshot of /theme/index.html: a red
 * box "Sign In Failed" / "We could not retrieve your information. Please try again later." / "Return to Sign In Page"):
 * both sentences, so a pay statement that happens to say one of them is not taken for it
 */
export const signinFailed = (text: string): boolean => /sign\s*in\s+failed/i.test(text) && /could\s+not\s+retrieve\s+your\s+information/i.test(text);
/** the app renders late: the page is looked at this long after the load for that box */
export const SIGNIN_FAILED_WATCH_MS = 60_000;
/**
 * What that page does (owner: "just go to https://workforcenow.adp.com/ and u will be redirected to login page again and
 * after login we will be able to access"): the start page at once, no ask needed, at most once in 10 minutes (`lastAt`:
 * the gap key shared with the logged-out page, adp-sync.ts mayLeaveLogoff) and never while ADP is down for maintenance
 * (`downUntil`: until when, adp-down.ts). `at`: when to try again
 */
type FailedNext = { next: 'go' } | { next: 'wait'; at: number; why: 'gap' | 'down' };
export function failedNext(s: { lastAt: unknown; now: number; downUntil: number | null }): FailedNext {
  if (s.downUntil !== null && s.now < s.downUntil) return { next: 'wait', at: s.downUntil, why: 'down' };
  if (!mayLeaveLogoff(s.lastAt, s.now)) return { next: 'wait', at: (s.lastAt as number) + LOGOFF_GAP_MS, why: 'gap' };
  return { next: 'go' };
}

/**
 * Pay & Tax Statements that stayed blank (owner 2026-12-07: a blank page that only a hard refresh fixed): no worker id
 * after WORKFORCE_READY_MS and no "Sign In Failed" box. The page loads again by itself, at once the first time, then at
 * most once in 10 minutes and never during a maintenance (failedNext); blank again inside that gap is a real change of
 * the page: 'give-up' (the "changed" notice)
 */
export function blankNext(s: { id: string; failed: boolean; lastAt: unknown; now: number; downUntil: number | null }): 'read' | 'reload' | 'give-up' {
  if (s.id || s.failed) return 'read';
  return failedNext(s).next === 'go' ? 'reload' : 'give-up';
}

/**
 * Pay & Tax Statements read fine but drew nothing (owner 2026-12-07: the tab showed only the title, a reload showed My
 * Pay and Tax Statements): the worker id was there, so blankNext took it for a good page. Drawn = the My Pay card is on
 * the page, or ADP's own error box (adpTrouble takes that one)
 */
export const payPageDrawn = (text: string): boolean => /\bmy\s+pay\b/i.test(text) || adpTrouble(text);
/** a tab the owner switched to loads again at most this often while it stays undrawn */
export const REDRAW_SEEN_GAP_MS = 60_000;
/**
 * What an undrawn page does: loads again, without a new read (the read already passed). After a read: at once the first
 * time, then at most once in 10 minutes (failedNext, the gap of blankNext). When the owner switches to the tab (`seen`):
 * again, at most once a minute, since someone is looking at it. Never during a maintenance
 */
export function redrawNext(s: { drawn: boolean; seen: boolean; lastAt: unknown; now: number; downUntil: number | null }): 'fine' | 'reload' | 'wait' {
  if (s.drawn) return 'fine';
  if (s.downUntil !== null && s.now < s.downUntil) return 'wait';
  if (s.seen) return typeof s.lastAt === 'number' && s.now - s.lastAt < REDRAW_SEEN_GAP_MS ? 'wait' : 'reload';
  return failedNext(s).next === 'go' ? 'reload' : 'wait';
}

/**
 * ADP's own error boxes on Pay & Tax Statements (owner 2026-12-05: a blank page said "Failed to fetch"; a full reload and
 * a few seconds later the page showed the real issue): My Pay "Something went wrong. We're aware of the issue. Wait a few
 * minutes and try again." and Tax Statements "We apologize. There is a problem. Please try again later." That is the
 * site's side. A failed read then reloads the whole page (failedNext: at once, then at most once in 10 minutes, never
 * during a maintenance) instead of asking the half loaded page again
 */
export const adpTrouble = (text: string): boolean =>
  (/something\s+went\s+wrong/i.test(text) && /wait\s+a\s+few\s+minutes/i.test(text)) || /we\s+apologi[sz]e\.?\s+there\s+is\s+a\s+problem/i.test(text);

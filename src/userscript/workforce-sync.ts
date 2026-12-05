/// <reference lib="esnext" />
// The ADP Workforce Now tab (owner 2026-12-03 and 2026-12-05): its pay statements and W-2 list for the Taxes page,
// read only with the page's own session (shared/adp/workforce.ts parses them). The tab opens third, only after the
// mykplan sign-in succeeded (same ADP sign-in, so Workforce lands signed in); later reloads of the viewer read Fidelity,
// mykplan and Workforce at the same time (main.ts onMykplan, onWorkforce)
import { WorkforceSignedOut, workforceAllowed, type WorkforceGet } from '../shared/adp/workforce';

declare const unsafeWindow: Window | undefined;

/** Myself -> Pay -> Pay & Tax Statements: the page the script reads on */
export const WORKFORCE_PAY_HASH = '#/Myself/PayandAnnualStatements';
export const isPayPage = (hash: string): boolean => /^#\/Myself\/PayandAnnualStatements(\b|\/|$|\?)/i.test(hash);
/** one second between requests, as on mykplan: no burst */
export const WORKFORCE_PAUSE_MS = 1000;
/** an open page reads at most this often by itself; a reload of the viewer asks for more */
export const WORKFORCE_GAP_MS = 60 * 60 * 1000;
export const workforceDue = (at: string | undefined, now: number): boolean => !at || Number.isNaN(Date.parse(at)) || now - Date.parse(at) >= WORKFORCE_GAP_MS;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET one of the three allowed addresses with the page's own credentials (CORS allowed from workforcenow.adp.com);
 * anything else throws before a request goes out. 401 or 403, or a page that is not JSON (a sign-in), means the
 * session ended; another failed status keeps its number, so a 5xx reads as the site's side (shared/site-trouble.ts)
 */
export function workforceGet(fetcher: Fetch = fetch, pause = WORKFORCE_PAUSE_MS): WorkforceGet {
  return async (url) => {
    if (!workforceAllowed(url)) throw new Error(`not allowed: ${url.replace(/workers\/[^/?#]+/, 'workers/…')}`);
    await sleep(pause);
    const r = await fetcher(url, { credentials: 'include', cache: 'no-store', headers: { accept: 'application/json' } });
    if (r.status === 401 || r.status === 403) throw new WorkforceSignedOut();
    const what = /tax-statements$/.test(url) ? 'tax statements' : /pay-statements\?/.test(url) ? 'pay statements list' : 'pay statement';
    if (!r.ok) throw new Error(`ADP Workforce ${what} ${r.status}`);
    if (!/json/i.test(r.headers.get('content-type') ?? '')) throw new WorkforceSignedOut();
    return r.json();
  };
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
export const OPENED_FRESH_MS = 2 * 60 * 1000;
export const goToPayPage = (s: { hash: string; openedAt: number; now: number }): boolean => !isPayPage(s.hash) && s.now - s.openedAt >= 0 && s.now - s.openedAt < OPENED_FRESH_MS;

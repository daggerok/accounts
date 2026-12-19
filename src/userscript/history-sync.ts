/// <reference lib="esnext" />
// Daily account values for the viewer's chart and periods: Fidelity's own BalanceHistory, read with the page's session
// (a read: the same request Fidelity's Summary chart makes). The first time 3Y per account (= since it opened), then 1M
// every 6 hours to add the new days (when: schedule.ts). pagePost below asks only the URLs it lists
import { BALANCE_HISTORY_URL, historyRange, parseBalanceHistory, type History } from '../shared/history';
import { TRANSACTIONS_HEADERS, TRANSACTIONS_URL } from '../shared/transactions';
import { TAX_DETAIL_URL } from '../shared/tax';
import { PERF_FLOW_URL } from '../shared/performance';
import { TAX_SUMMARY_URL } from '../shared/tax-summary';
import { CLOSED_LOTS_URL, CLOSED_POSITIONS_URL } from '../shared/realized';
import type { Account } from '../shared/model';
import { nyDay } from '../shared/dates';

export type Post = (url: string, body: unknown, headers?: Record<string, string>) => Promise<unknown>;

/**
 * one request per account: 3Y for an account without points or with the newest older than 25 days, else 1M; a failed
 * account is skipped. `today` is Fidelity's day, a New York day (the UTC day until 0.1.133: a day ahead in the evening)
 */
export async function readHistory(accounts: Account[], have: History | undefined, post: Post, today: string = nyDay(new Date())): Promise<History> {
  const out: History = {};
  for (const a of accounts) {
    const range = historyRange(have?.[a.number], today);
    try {
      const points = parseBalanceHistory(await post(BALANCE_HISTORY_URL, { range, acctList: [{ acctNum: a.number, acctType: a.type || 'Brokerage' }] }));
      if (points.length) out[a.number] = points;
    } catch { /* this account waits for the next day */ }
  }
  return out;
}

/**
 * same-origin POST with the owner's session; only seven reads are allowed: BalanceHistory (the Summary chart's data),
 * the transactions history (the Activity page's data, with the page's own appId and appName headers), the tax info
 * detail of the year (the Tax Info YTD page's data: which dividends are qualified), the Performance page's Balance
 * change data, the tax info summary of the year (the Tax Info YTD page's own totals per 1099 box and the gains), and
 * the closed positions of a tax year with the lots of one closed position (the Positions page's Closed positions view)
 */
// the Balance change data since 2026-12-01 (owner: "yes I'm allow it", Fidelity's own investment results per account
// and period); the tax info summary since 2026-12-03 (owner: "no read as you reading, its not so hard": read along with
// the other reads); the closed positions and their lots since 2026-12-18 (plan closed-positions)
const ALLOWED: Record<string, Record<string, string>> = { [BALANCE_HISTORY_URL]: {}, [TRANSACTIONS_URL]: { ...TRANSACTIONS_HEADERS }, [TAX_DETAIL_URL]: {}, [PERF_FLOW_URL]: {}, [TAX_SUMMARY_URL]: {}, [CLOSED_POSITIONS_URL]: {}, [CLOSED_LOTS_URL]: {} };
// the headers a caller may add per URL: the page's request token of the two closed positions reads changes with every
// page load (step 0 of the plan: both answer 403 without it), so it cannot sit in ALLOWED. Its value is never logged
// and never part of an error
const CALLER_HEADERS: Record<string, readonly string[]> = { [CLOSED_POSITIONS_URL]: ['x-csrf-token'], [CLOSED_LOTS_URL]: ['x-csrf-token'] };

// the allowlist check and the one fetch both reads share
async function send(url: string, body: unknown, accept: string, headers: Record<string, string> = {}): Promise<Response> {
  const extra = ALLOWED[url];
  if (!extra) throw new Error(`not allowed: ${url}`);
  const may = CALLER_HEADERS[url] ?? [];
  Object.keys(headers).forEach((name) => {
    if (may.indexOf(name.toLowerCase()) < 0 || !headers[name]) throw new Error(`header not allowed: ${name}`);
  });
  const r = await fetch(url, { method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json', accept, ...extra, ...headers }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${url.split('/').pop()} ${r.status}`);
  return r;
}

export const pagePost: Post = async (url, body, headers) => (await send(url, body, 'application/json', headers)).json();
/** the same POST for a read that answers an HTML fragment (the lots of a closed position) */
export const pagePostText = async (url: string, body: unknown, headers?: Record<string, string>): Promise<string> => (await send(url, body, 'text/html', headers)).text();

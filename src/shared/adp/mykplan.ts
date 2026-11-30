/// <reference lib="esnext" />
// The ADP 401k history from mykplan.adp.com (owner 2026-11-30: "ADP Summary and ADP Activity", every transaction since
// the beginning). The site is ASP.NET WebForms with no JSON: its Transaction History form is posted (a query, read only)
// for one window of days and answers a page whose "Activity by Investment Fund" table lists every row of the window.
// Facts seen live 2026-11-30 (and in the mykplan-adp repo, the plan section 1): a window is at most 13 months; the end
// day must not be after the last price day ("The ending date must be prior to or equal to the last price date:
// 11/27/2026") and the start day not before the plan's first day ("The start date can be no earlier than ..."); a
// month with no activity yet answers without the table. Framework-free: the userscript posts and
// stores, the viewer shows
import { addDays } from '../dates';
import { monthWindows } from '../transactions';

export const MYKPLAN_ORIGIN = 'https://mykplan.adp.com';
export const MYKPLAN_BASE = '/ParticipantSecure_Net/';
export const HISTORY_PATH = `${MYKPLAN_BASE}TransactionHistory.aspx`;
/** nothing before this month exists in the plan's history online (the Quicken limit and the plan start, 2023) */
export const FIRST_MONTH = '2023-05-01';
/** a read goes this many months back again: a late posting or a correction of the last month is caught */
export const OVERLAP_MONTHS = 1;

/** where a contribution comes from: the employee before tax or Roth, the employer match or non-elective */
export type AdpSource = 'pretax' | 'roth' | 'match' | 'nec' | '';
export type AdpKind = 'contribution' | 'dividend' | 'transferIn' | 'transferOut' | 'fee' | 'withdrawal' | 'other';
/** one row of the history (the beginning, ending and market value lines of each window are not rows) */
export interface AdpTxn {
  date: string; // activity day, ISO
  payDate: string; // the paycheck day of a contribution, '' for others
  fund: string;
  type: string; // the site's own words: "Contribution - Employee Roth 401k"
  kind: AdpKind;
  source: AdpSource;
  quantity: number; // units bought (minus: sold)
  price: number;
  net: number; // dollars, minus = out
}
/** `through`: the last day read; `at`: when */
export interface AdpStore { version: 1; at: string; through: string; rows: AdpTxn[] }

const SOURCES: Array<[RegExp, AdpSource]> = [[/Roth/i, 'roth'], [/Before-Tax|Pre-Tax/i, 'pretax'], [/Match/i, 'match'], [/Non-?Elective|NEC\b/i, 'nec']];
export function kindOf(type: string): { kind: AdpKind; source: AdpSource } | null {
  if (/^(Beginning|Ending) Balance|^Market Value Change/i.test(type)) return null;
  if (/^Contribution/i.test(type)) return { kind: 'contribution', source: SOURCES.find(([re]) => re.test(type))?.[1] ?? '' };
  if (/^Dividend/i.test(type)) return { kind: 'dividend', source: '' };
  if (/^Transfer In/i.test(type)) return { kind: 'transferIn', source: '' };
  if (/^Transfer Out/i.test(type)) return { kind: 'transferOut', source: '' };
  if (/Fee/i.test(type)) return { kind: 'fee', source: '' };
  if (/Withdrawal|Distribution|Loan/i.test(type)) return { kind: 'withdrawal', source: '' };
  return { kind: 'other', source: '' };
}

/** "10/9/2026" -> "2026-10-09"; '' when it is not a day */
export function isoDay(us: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(us.trim());
  return m ? `${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}` : '';
}
/** "2026-10-09" -> "10/09/2026", the form's own spelling */
export const usDay = (iso: string): string => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
/** "$1,234.56", "(12.30)", "-0.5" -> a number; NaN when it is not one */
export function num(text: string): number {
  const t = text.replace(/[$,\s]/g, '');
  const neg = /^\(.*\)$/.test(t) || t.indexOf('-') === 0;
  const n = Number(t.replace(/[()-]/g, ''));
  return t === '' || !Number.isFinite(n) ? NaN : neg ? -n : n;
}

const decode = (s: string): string => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
const cellsOf = (row: string): string[] => (row.match(/<td[\s\S]*?(?=<td|<\/tr|$)/gi) ?? []).map((c) => decode(c.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim());

/** the hidden fields of a form page (the view state the post must carry back) */
export function hiddenFields(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  (html.match(/<input[^>]*type=["']?hidden["']?[^>]*>/gi) ?? []).forEach((tag) => {
    const name = /name=["']([^"']+)["']/i.exec(tag)?.[1];
    if (name) out[name] = decode(/value=["']([^"']*)["']/i.exec(tag)?.[1] ?? '');
  });
  return out;
}

const P = '_ctl0:PageContent:';
/** the query of one window of days, by fund */
export function historyFields(from: string, to: string): Record<string, string> {
  return { [`${P}Option`]: 'RadiobuttonTrxHistory', [`${P}Type`]: 'RadioButtonFund', [`${P}Range`]: 'RadioButtonUDef', [`${P}TextBoxStartDate`]: usDay(from), [`${P}TextBoxEndDate`]: usDay(to), [`${P}btnSubmit`]: ' Submit ' };
}

/**
 * The rows of one answer: the "Activity by Investment Fund" table, 12 cells a row ([1] fund on the first row of its
 * block, [3] activity day, [5] paycheck day, [7] type, [8] units, [9] price, [10] amount). Null when the page has no
 * such table (a window before the first activity, an error or a sign-in page)
 */
export function parseHistory(html: string): AdpTxn[] | null {
  const rows = html.split(/<tr[\s>]/i);
  const head = rows.findIndex((r) => /Investment Fund/.test(r) && /Unit\/Share Balance/.test(r));
  if (head < 0) return null;
  const out: AdpTxn[] = [];
  let fund = '';
  rows.slice(head + 1).forEach((r) => {
    const c = cellsOf(r);
    if (c.length !== 12) return;
    if (c[1]) fund = c[1];
    const k = kindOf(c[7] ?? '');
    const date = isoDay(c[3] ?? '');
    const net = num(c[10] ?? '');
    if (!k || !fund || !date || !Number.isFinite(net)) return;
    const q = num(c[8] ?? '');
    const price = num(c[9] ?? '');
    out.push({ date, payDate: isoDay(c[5] ?? ''), fund, type: c[7]!, ...k, quantity: Number.isFinite(q) ? q : 0, price: Number.isFinite(price) ? price : 0, net });
  });
  return out;
}

/** the last price day an error page names ("... last price date: 11/27/2026"), or '' */
export function lastPriceDay(html: string): string {
  const m = /last price date[^0-9]{0,20}(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(decode(html.replace(/<[^>]+>/g, ' ')));
  return m ? isoDay(m[1]!) : '';
}

/** the first day the site allows ("The start date can be no earlier than 5/12/2023. To continue, ..."), or '' */
export function earliestDay(html: string): string {
  const m = /no earlier than[^0-9]{0,20}(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(decode(html.replace(/<[^>]+>/g, ' ')));
  return m ? isoDay(m[1]!) : '';
}

/** the first day to read: the start of the month before the last day read, or the plan's first month */
export function startOf(store: AdpStore | null): string {
  if (!store?.through) return FIRST_MONTH;
  const d = new Date(`${store.through.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - OVERLAP_MONTHS);
  const from = d.toISOString().slice(0, 10);
  return from < FIRST_MONTH ? FIRST_MONTH : from;
}

/** the stored rows with every row from `from` on replaced by the fresh ones, oldest first */
export function replaceFrom(rows: AdpTxn[], from: string, fresh: AdpTxn[]): AdpTxn[] {
  return rows.filter((r) => r.date < from).concat(fresh).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** posts one window and answers its page and the address it ended on */
export type PostWindow = (from: string, to: string) => Promise<{ url: string; html: string }>;
export class SessionEnded extends Error { constructor() { super('the mykplan session ended: log in to mykplan again'); } }
// the session is gone or waits for the browser: a sign-in, a timeout page, ADP's SSO pages that only a real page load
// passes ("This page is used to hold your data while you are being authorized", the "Federation Redirector"; seen live
// 2026-11-30: every fetch answered them for a while, and an answer without the table looked like a month with nothing)
export const AUTH_WAIT = /hold your data while you are being authorized|<title>\s*Federation Redirector/i;
export const signedOut = (url: string, html: string): boolean => /ISITimeout|ISIlogout|signin/i.test(url) || /<input[^>]+type=["']?password/i.test(html) || AUTH_WAIT.test(html);

/**
 * Reads month windows from `startOf(store)` to `today`. A window that ends after the last price day is asked again up
 * to that day. Returns the new store; a window that fails stops the read and keeps what came before it
 */
export async function readAdpHistory(store: AdpStore | null, today: string, post: PostWindow, now: () => string = () => new Date().toISOString()): Promise<{ store: AdpStore; months: number }> {
  const from = startOf(store);
  const fresh: AdpTxn[] = [];
  let through = '';
  let months = 0;
  let tables = 0;
  for (const w of monthWindows(from, today)) {
    let [a, b] = w;
    let page = await post(a, b);
    if (signedOut(page.url, page.html)) throw new SessionEnded();
    // before the plan's first day: the window starts there, or is skipped when it ends before it
    const earliest = /ErrorP/i.test(page.url) ? earliestDay(page.html) : '';
    if (earliest) {
      if (earliest > b) continue;
      a = earliest;
      page = await post(a, b);
      if (signedOut(page.url, page.html)) throw new SessionEnded();
    }
    const last = /ErrorP/i.test(page.url) ? lastPriceDay(page.html) : '';
    if (last) {
      if (last < a) break; // nothing priced in this window yet
      b = last;
      page = await post(a, b);
      if (signedOut(page.url, page.html)) throw new SessionEnded();
    }
    const rows = parseHistory(page.html);
    if (rows === null && /ErrorP/i.test(page.url)) throw new Error(`mykplan answered an error page for ${a}..${b}`);
    // a month after the first one that had the table always has it (its beginning and ending balance at least): an
    // answer without it is not "nothing happened", and nothing read so far may replace the stored rows
    if (rows === null && (tables > 0 || (store?.rows.length ?? 0) > 0)) throw new Error(`mykplan answered without the history table for ${a}..${b}`);
    if (rows !== null) tables += 1;
    fresh.push(...(rows ?? []));
    through = b;
    months += 1;
    if (last) break;
  }
  const rows = replaceFrom(store?.rows ?? [], from, fresh);
  return { store: { version: 1, at: now(), through: through || store?.through || addDays(from, -1), rows }, months };
}

/**
 * the history as the viewer reads it back from adp_mykplan_transactions: `at` is when the sheet marked the set. An
 * empty cell comes back missing (no pay date, no source): every field gets its plain empty value, as the script wrote it
 */
const cleanRow = (r: Partial<AdpTxn>): AdpTxn => ({ date: r.date!, payDate: r.payDate ?? '', fund: r.fund ?? '', type: r.type ?? '', kind: r.kind ?? 'other', source: r.source ?? '', quantity: r.quantity ?? 0, price: r.price ?? 0, net: r.net ?? 0 });
export function adpStoreFromRows(read: Array<Partial<AdpTxn>>, at: string): AdpStore | null {
  const rows: AdpTxn[] = read.filter((r) => !!r.date).map(cleanRow);
  if (!rows.length) return null;
  const sorted = rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { version: 1, at, through: sorted[sorted.length - 1]!.date, rows: sorted };
}

/** what some rows add up to: my contributions (Roth and before tax), the employer's (match and non-elective), dividends */
export function adpTotals(rows: readonly AdpTxn[]): { mine: number; employer: number; dividends: number } {
  let mine = 0;
  let employer = 0;
  let dividends = 0;
  rows.forEach((r) => {
    if (r.kind === 'contribution' && (r.source === 'roth' || r.source === 'pretax')) mine += r.net;
    else if (r.kind === 'contribution') employer += r.net;
    else if (r.kind === 'dividend') dividends += r.net;
  });
  const c = (x: number) => Math.round(x * 100) / 100;
  return { mine: c(mine), employer: c(employer), dividends: c(dividends) };
}

/** the stored history, or null */
export function parseAdpStore(json: unknown): AdpStore | null {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    // a copy cached before the rows were cleaned (0.1.46 viewer) may hold missing fields: cleaned here too
    return s && s.version === 1 && Array.isArray(s.rows) && typeof s.through === 'string' ? { ...(s as AdpStore), rows: (s.rows as Array<Partial<AdpTxn>>).filter((r) => !!r?.date).map(cleanRow) } : null;
  } catch {
    return null;
  }
}

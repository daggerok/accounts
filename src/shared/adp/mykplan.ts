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
/** the balance of a fund at the end of a window read (a month, or the last price day for the open month) */
export interface AdpBalance { date: string; fund: string; quantity: number; price: number; value: number }
/**
 * A balance with units but no price is a day mykplan has not priced yet, not a balance (owner 2026-12-03: its statement
 * for 12/1..12/2/2026 gave the fund a price of 0.000000 with all the units still there, a Market Value Change of minus
 * the whole balance and an Ending Balance of $0.00; the 401k chart fell to $0 and Fund allocation went empty). Such a
 * balance is left out wherever balances come in: the page, the sheet, the cached store. A fund sold out (no units, $0)
 * stays a real balance
 */
export const priced = (b: { quantity: number; price: number }): boolean => !(b.quantity > 0 && !(b.price > 0));
/**
 * `through`: the last day read; `at`: when; `balances`: the end of every month read, per fund (since 0.1.51); `daily`:
 * the balance of each fund on a trading day, one row per fund and day (since 0.1.111, tab adp_mykplan_balances_daily,
 * owner 2026-12-07: "a table with data, for every day since I have some money in my account"); `closed`: weekdays
 * mykplan has no price for (holidays), never asked again. Both are kept across reads
 */
export interface AdpStore { version: 1; at: string; through: string; rows: AdpTxn[]; balances?: AdpBalance[]; daily?: AdpBalance[]; closed?: string[] }

/** Monday to Friday: the only days a trading day can be (weekends are never stored nor asked) */
export const weekday = (iso: string): boolean => { const d = new Date(`${iso}T00:00:00Z`).getUTCDay(); return d >= 1 && d <= 5; };
const byDayFund = (x: AdpBalance, y: AdpBalance): number => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.fund < y.fund ? -1 : x.fund > y.fund ? 1 : 0);
/**
 * The daily balances with the fresh rows put in: a day that comes again replaces every stored row of that day (a day's
 * answer lists all its funds), the other days stay. Oldest first, by fund within a day
 */
export function mergeDays(kept: readonly AdpBalance[], fresh: readonly AdpBalance[]): AdpBalance[] {
  const days = new Set(fresh.map((b) => b.date));
  return kept.filter((b) => !days.has(b.date)).concat(fresh).sort(byDayFund);
}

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
/** the history table of one window: its rows and the ending balance of each fund (null: no table) */
export function parseHistory(html: string): AdpTxn[] | null {
  return parseWindow(html)?.rows ?? null;
}

export function parseWindow(html: string): { rows: AdpTxn[]; ends: Array<{ fund: string; quantity: number; price: number; value: number }> } | null {
  const rows = html.split(/<tr[\s>]/i);
  const head = rows.findIndex((r) => /Investment Fund/.test(r) && /Unit\/Share Balance/.test(r));
  if (head < 0) return null;
  const out: AdpTxn[] = [];
  const ends: Array<{ fund: string; quantity: number; price: number; value: number }> = [];
  let fund = '';
  rows.slice(head + 1).forEach((r) => {
    const c = cellsOf(r);
    if (c.length !== 12) return;
    if (c[1]) fund = c[1];
    if (/^Ending Balance/i.test(c[7] ?? '') && fund) {
      const v = num(c[10] ?? '');
      const q = num(c[8] ?? '');
      const pr = num(c[9] ?? '');
      const end = { fund, quantity: Number.isFinite(q) ? q : 0, price: Number.isFinite(pr) ? pr : 0, value: v };
      if (Number.isFinite(v) && priced(end)) ends.push(end);
      return;
    }
    const k = kindOf(c[7] ?? '');
    const date = isoDay(c[3] ?? '');
    const net = num(c[10] ?? '');
    if (!k || !fund || !date || !Number.isFinite(net)) return;
    const q = num(c[8] ?? '');
    const price = num(c[9] ?? '');
    out.push({ date, payDate: isoDay(c[5] ?? ''), fund, type: c[7]!, ...k, quantity: Number.isFinite(q) ? q : 0, price: Number.isFinite(price) ? price : 0, net });
  });
  return { rows: out, ends };
}

/**
 * What an error page of mykplan says, for the notice: the first sentence that reads like an error (error, unable,
 * cannot, invalid, try again...), else the page's first words; at most 140 characters
 */
export function errorText(html: string): string {
  const body = (/<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const text = decode(body.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  const said = /[^.!?]*(error|unable|cannot|can not|invalid|try again|not available|problem)[^.!?]*[.!?]?/i.exec(text)?.[0].trim();
  return (said || text).slice(0, 140);
}

/** an error page that says the session is over: a sign-in on the way and the read goes on (main.ts onMykplan) */
export const SESSION_WORDS = /session|expired|timed? ?out|log ?(in|on) again|sign ?in again|re-?authenticat/i;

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
  // a history read before the balances were kept (0.1.50 and earlier) is read once more from the start to get them
  if (!store?.through || !store.balances?.length) return FIRST_MONTH;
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
/**
 * mykplan has no last price day for now: every history query answers "The ending date must be prior to or equal to
 * the last price date: . 12:00:00 AM." with the date empty (seen live 2026-11-30 in the evening, every month alike; its
 * nightly update of prices?). Nothing is wrong with the read: it waits for the next ask or the hourly read
 */
export class NoPriceDay extends Error { constructor() { super('mykplan gives no last price day right now (its nightly update?): the 401k read waits'); } }
/**
 * mykplan's own trouble page (GlobalError.aspx: "An error occurred while processing this request. Close your browser and
 * try again."; seen 2026-11-30 on its own balance pages too): the site's side, the read waits as for NoPriceDay
 */
export const GLOBAL_ERROR = /GlobalError\.aspx/i;
export class SiteTrouble extends Error { constructor() { super('mykplan answers its own error page right now (its side): the 401k read waits'); } }
/** the date rule's answer with the date left empty */
export const noPriceDay = (html: string): boolean => /last price date\s*:?\s*\.?\s*(12:00:00\s*AM)?\s*\.?\s*(<|$)/i.test(html) && !lastPriceDay(html);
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
  const ends: AdpBalance[] = [];
  // the ending balances of the newest window read: its end is the last price day (or today when today is priced)
  let lastEnds: AdpBalance[] = [];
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
    if (/ErrorP/i.test(page.url) && noPriceDay(page.html)) throw new NoPriceDay();
    const last = /ErrorP/i.test(page.url) ? lastPriceDay(page.html) : '';
    if (last) {
      if (last < a) break; // nothing priced in this window yet
      b = last;
      page = await post(a, b);
      if (signedOut(page.url, page.html)) throw new SessionEnded();
    }
    // an error page that names no date rule: asked once more (the site fails now and then; two tabs posting the form of
    // one session at once did too, owner 2026-11-30: "mykplan answered an error page for 2026-10-01..2026-10-31")
    if ((/ErrorP/i.test(page.url) || GLOBAL_ERROR.test(page.url)) && !parseWindow(page.html)) {
      if (SESSION_WORDS.test(errorText(page.html))) throw new SessionEnded();
      page = await post(a, b);
      if (signedOut(page.url, page.html) || (/ErrorP/i.test(page.url) && SESSION_WORDS.test(errorText(page.html)))) throw new SessionEnded();
    }
    const win = parseWindow(page.html);
    const rows = win ? win.rows : null;
    const winEnds: AdpBalance[] = win ? win.ends.map((e) => ({ date: b, ...e })) : [];
    ends.push(...winEnds);
    lastEnds = winEnds;
    if (rows === null && GLOBAL_ERROR.test(page.url)) throw new SiteTrouble();
    if (rows === null && /ErrorP/i.test(page.url)) throw new Error(`mykplan answered an error page for ${a}..${b}: ${errorText(page.html)}`);
    // a month after the first one that had the table always has it (its beginning and ending balance at least), and so
    // does a month with stored rows: an answer without it there is not "nothing happened", and nothing read so far may
    // replace the stored rows. Months before the first activity have no table (seen live: May and June 2023)
    const storedIn = (store?.rows ?? []).some((r) => r.date >= a && r.date <= b);
    if (rows === null && (tables > 0 || storedIn)) throw new Error(`mykplan answered without the history table for ${a}..${b}`);
    if (rows !== null) tables += 1;
    fresh.push(...(rows ?? []));
    through = b;
    months += 1;
    if (last) break;
  }
  const rows = replaceFrom(store?.rows ?? [], from, fresh);
  const balances = (store?.balances ?? []).filter((x) => x.date < from).concat(ends).sort(byDayFund);
  // the hourly read keeps its last price day as a daily row for free: the newest window ends on it, a weekday with
  // prices; month ends before it may be weekends and stay monthly only
  const day = through && lastEnds.length && weekday(through) ? lastEnds : [];
  const daily = mergeDays(store?.daily ?? [], day);
  return { store: { version: 1, at: now(), through: through || store?.through || addDays(from, -1), rows, balances, daily, closed: store?.closed ?? [] }, months };
}

/**
 * the history as the viewer reads it back from adp_mykplan_transactions: `at` is when the sheet marked the set. An
 * empty cell comes back missing (no pay date, no source): every field gets its plain empty value, as the script wrote it
 */
const cleanRow = (r: Partial<AdpTxn>): AdpTxn => ({ date: r.date!, payDate: r.payDate ?? '', fund: r.fund ?? '', type: r.type ?? '', kind: r.kind ?? 'other', source: r.source ?? '', quantity: r.quantity ?? 0, price: r.price ?? 0, net: r.net ?? 0 });
/** balances read back from a tab: a row needs its day and dollars, an empty cell reads as 0 or '', an unpriced day is left out */
const cleanBalances = (read: Array<Partial<AdpBalance>>): AdpBalance[] =>
  read.filter((b) => !!b.date && typeof b.value === 'number').map((b) => ({ date: b.date!, fund: b.fund ?? '', quantity: b.quantity ?? 0, price: b.price ?? 0, value: b.value! })).filter(priced).sort(byDayFund);
export function adpStoreFromRows(read: Array<Partial<AdpTxn>>, at: string, balances: Array<Partial<AdpBalance>> = [], daily: Array<Partial<AdpBalance>> = []): AdpStore | null {
  const rows: AdpTxn[] = read.filter((r) => !!r.date).map(cleanRow);
  if (!rows.length) return null;
  const sorted = rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const bal = cleanBalances(balances);
  const days = cleanBalances(daily).filter((b) => weekday(b.date));
  const last = [sorted[sorted.length - 1]!.date, bal[bal.length - 1]?.date ?? '', days[days.length - 1]?.date ?? ''].sort().pop()!;
  return { version: 1, at, through: last, rows: sorted, balances: bal, daily: days };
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

/**
 * The plan's value over time: the funds' ending balances summed per day, oldest first. The daily table gives the days it
 * has (the sum of that day's funds, no stored total); the month ends fill only the days it lacks, so a day is never the
 * sum of both. It starts at $0 the day before the first money came in (owner 2026-12-01: "start the ADP chart from
 * $0"): the first balance is a month end, weeks after the first contribution, and the line began there as if the plan
 * had always held that much
 */
export function adpSeries(store: AdpStore): Array<{ date: string; value: number }> {
  const by = new Map<string, number>();
  const daily = store.daily ?? [];
  const inDaily = new Set(daily.map((b) => b.date));
  daily.forEach((b) => by.set(b.date, (by.get(b.date) ?? 0) + b.value));
  (store.balances ?? []).forEach((b) => { if (!inDaily.has(b.date)) by.set(b.date, (by.get(b.date) ?? 0) + b.value); });
  const out = Array.from(by.keys()).sort().map((date) => ({ date, value: Math.round(by.get(date)! * 100) / 100 }));
  const first = store.rows.reduce((d, r) => ((r.kind === 'contribution' || r.kind === 'transferIn') && (!d || r.date < d) ? r.date : d), '');
  if (!out.length || !first || first > out[0]!.date) return out;
  const before = new Date(Date.parse(`${first}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  return [{ date: before, value: 0 }].concat(out);
}

/** the funds held at the newest balance day (a fund sold out ends at zero and is left out) */
export function adpHoldings(store: AdpStore): AdpBalance[] {
  const bal = store.balances ?? [];
  const last = bal.reduce((m, b) => (b.date > m ? b.date : m), '');
  return bal.filter((b) => b.date === last && b.value > 0);
}

/** the money that came into or left the plan (contributions, rollovers and transfers, withdrawals), not what it earned
 * (dividends, fees): set aside from the period gain of ADP Summary (shared/history.ts periodGain) */
export const adpFlows = (rows: readonly AdpTxn[]): Array<{ date: string; net: number }> =>
  rows.filter((r) => r.kind === 'contribution' || r.kind === 'withdrawal' || r.kind === 'transferIn' || r.kind === 'transferOut').map((r) => ({ date: r.date, net: r.net }));

/** what the rows of [from, to] add up to: my contributions by source, the employer's, dividends and earnings */
export function adpIn(rows: readonly AdpTxn[], from: string, to: string): { roth: number; pretax: number; employer: number; dividends: number } {
  let roth = 0;
  let pretax = 0;
  let employer = 0;
  let dividends = 0;
  rows.forEach((r) => {
    if (r.date < from || r.date > to) return;
    if (r.kind === 'contribution') { if (r.source === 'roth') roth += r.net; else if (r.source === 'pretax') pretax += r.net; else employer += r.net; }
    else if (r.kind === 'dividend') dividends += r.net;
  });
  const c = (x: number) => Math.round(x * 100) / 100;
  return { roth: c(roth), pretax: c(pretax), employer: c(employer), dividends: c(dividends) };
}

/** the stored history, or null */
export function parseAdpStore(json: unknown): AdpStore | null {
  try {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    // a copy cached before the rows were cleaned (0.1.46 viewer) may hold missing fields: cleaned here too
    if (!(s && s.version === 1 && Array.isArray(s.rows) && typeof s.through === 'string')) return null;
    const goodBalances = (list: unknown): AdpBalance[] => (list as AdpBalance[]).filter((b) => !!b && priced(b));
    return {
      ...(s as AdpStore),
      rows: (s.rows as Array<Partial<AdpTxn>>).filter((r) => !!r?.date).map(cleanRow),
      ...(Array.isArray(s.balances) ? { balances: goodBalances(s.balances) } : {}),
      ...(Array.isArray(s.daily) ? { daily: goodBalances(s.daily) } : {}),
      ...(Array.isArray(s.closed) ? { closed: (s.closed as unknown[]).filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d)) } : {}),
    };
  } catch {
    return null;
  }
}

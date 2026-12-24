/// <reference lib="esnext" />
// The ADP 401k history from mykplan.adp.com (owner 2026-11-30: "ADP Summary and ADP Activity", every transaction since
// the beginning). The site is ASP.NET WebForms with no JSON: its Transaction History form is posted (a query, read only)
// for one window of days and answers a page whose "Activity by Investment Fund" table lists every row of the window.
// Facts seen live 2026-11-30 (and in the mykplan-adp repo, the plan section 1): a window is at most 13 months; the end
// day must not be after the last price day ("The ending date must be prior to or equal to the last price date:
// 11/27/2026") and the start day not before the plan's first day ("The start date can be no earlier than ..."); a
// month with no activity yet answers without the table. Framework-free: the userscript posts and
// stores, the viewer shows
import { addDays, isoFromUs } from '../dates';
import { cellsOf, decodeHtml as decode } from '../html-cells';
import { monthWindows } from '../transactions';

const MYKPLAN_BASE = '/ParticipantSecure_Net/';
export const HISTORY_PATH = `${MYKPLAN_BASE}TransactionHistory.aspx`;
/** nothing before this month exists in the plan's history online (the Quicken limit and the plan start, 2023) */
export const FIRST_MONTH = '2023-05-01';
/** a read goes this many months back again: a late posting or a correction of the last month is caught */
const OVERLAP_MONTHS = 1;

/** where a contribution comes from: the employee before tax or Roth, the employer match or non-elective */
type AdpSource = 'pretax' | 'roth' | 'match' | 'nec' | '';
type AdpKind = 'contribution' | 'dividend' | 'transferIn' | 'transferOut' | 'fee' | 'withdrawal' | 'other';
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
export interface AdpStore { version: 1; at: string; through: string; rows: AdpTxn[]; balances?: AdpBalance[]; daily?: AdpBalance[]; closed?: string[]; fill?: DaysFill }
/**
 * How the read of the past days goes (readAdpDays, since 0.1.113). Not a cursor: the missing days are the state
 * (missingDays); this only paces the parts and keeps what a notice or a stubborn day needs. `at`: when the last part
 * started; `announced`: the first-part notice was given and the complete one is still due; `seeded`: the daily rows of
 * the tab were read back once into this store; `misses`: per day, the runs it answered with no usable page
 */
interface DaysFill { at?: string; announced?: boolean; seeded?: boolean; misses?: Record<string, number> }

/** Monday to Friday: the only days a trading day can be (weekends are never stored nor asked) */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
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
  // money rolled over from another plan or an IRA comes from outside, as a transfer in: never the employer's, never a
  // gain (review FIN10: "Contribution - Rollover" counted as the employer's, "Rollover Contribution" as other)
  if (/Rollover/i.test(type)) return { kind: 'transferIn', source: '' };
  if (/^Contribution/i.test(type)) return { kind: 'contribution', source: SOURCES.find(([re]) => re.test(type))?.[1] ?? '' };
  if (/^Dividend/i.test(type)) return { kind: 'dividend', source: '' };
  if (/^Transfer In/i.test(type)) return { kind: 'transferIn', source: '' };
  if (/^Transfer Out/i.test(type)) return { kind: 'transferOut', source: '' };
  if (/Fee/i.test(type)) return { kind: 'fee', source: '' };
  if (/Withdrawal|Distribution|Loan/i.test(type)) return { kind: 'withdrawal', source: '' };
  return { kind: 'other', source: '' };
}

/** "10/9/2026" -> "2026-10-09"; '' when it is not a day */
export const isoDay = (us: string): string => isoFromUs(us.trim());
/** "2026-10-09" -> "10/09/2026", the form's own spelling */
export const usDay = (iso: string): string => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
/** "$1,234.56", "(12.30)", "-0.5" -> a number; NaN when it is not one */
export function num(text: string): number {
  const t = text.replace(/[$,\s]/g, '');
  const neg = /^\(.*\)$/.test(t) || t.indexOf('-') === 0;
  const n = Number(t.replace(/[()-]/g, ''));
  return t === '' || !Number.isFinite(n) ? NaN : neg ? -n : n;
}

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

/**
 * `ends`: the priced ending balance of each fund; `unpriced`: the funds whose ending balance has units and no price (a
 * day mykplan has not priced, see `priced`), left out of `ends`
 */
/** a fund of a window whose balance lines do not add up (balanceGaps) */
export interface AdpGap { fund: string; gap: number }

/**
 * The check line of one window (review FIN10): for each fund that has both balance lines and a priced ending one,
 * Beginning Balance + every row of a kind we know (contributions, dividends, transfers, fees, withdrawals) + Market Value
 * Change = Ending Balance, to the cent. A fund that misses it holds a row of a type we do not know (kind `other`) or a
 * table that changed: its gap is what is unexplained
 */
export function balanceGaps(funds: ReadonlyArray<{ fund: string; begin?: number; moved: number; market: number; end?: number }>): AdpGap[] {
  const out: AdpGap[] = [];
  funds.forEach((f) => {
    if (f.begin === undefined || f.end === undefined) return;
    const gap = Math.round((f.end - f.begin - f.moved - f.market) * 100) / 100;
    if (Math.abs(gap) >= 0.01) out.push({ fund: f.fund, gap });
  });
  return out;
}

export function parseWindow(html: string): { rows: AdpTxn[]; ends: Array<{ fund: string; quantity: number; price: number; value: number }>; unpriced: string[]; gaps: AdpGap[] } | null {
  const rows = html.split(/<tr[\s>]/i);
  const head = rows.findIndex((r) => /Investment Fund/.test(r) && /Unit\/Share Balance/.test(r));
  if (head < 0) return null;
  const out: AdpTxn[] = [];
  const ends: Array<{ fund: string; quantity: number; price: number; value: number }> = [];
  const unpriced: string[] = [];
  // the balance lines and the amounts of each fund block, for the check line (balanceGaps)
  const sums = new Map<string, { fund: string; begin?: number; moved: number; market: number; end?: number }>();
  const sumOf = (f: string) => { let x = sums.get(f); if (!x) { x = { fund: f, moved: 0, market: 0 }; sums.set(f, x); } return x; };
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
      if (!priced(end)) unpriced.push(fund);
      else if (Number.isFinite(v)) { ends.push(end); sumOf(fund).end = v; }
      return;
    }
    const amount = num(c[10] ?? '');
    if (fund && Number.isFinite(amount)) {
      if (/^Beginning Balance/i.test(c[7] ?? '')) sumOf(fund).begin = amount;
      else if (/^Market Value Change/i.test(c[7] ?? '')) sumOf(fund).market += amount;
    }
    const k = kindOf(c[7] ?? '');
    const date = isoDay(c[3] ?? '');
    const net = num(c[10] ?? '');
    if (!k || !fund || !date || !Number.isFinite(net)) return;
    if (k.kind !== 'other') sumOf(fund).moved += net;
    const q = num(c[8] ?? '');
    const price = num(c[9] ?? '');
    out.push({ date, payDate: isoDay(c[5] ?? ''), fund, type: c[7]!, ...k, quantity: Number.isFinite(q) ? q : 0, price: Number.isFinite(price) ? price : 0, net });
  });
  return { rows: out, ends, unpriced, gaps: balanceGaps(Array.from(sums.values())) };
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

/** an error page that says the session is over: a sign-in on the way and the read goes on (userscript/mykplan.ts onMykplan) */
const SESSION_WORDS = /session|expired|timed? ?out|log ?(in|on) again|sign ?in again|re-?authenticat/i;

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
const GLOBAL_ERROR = /GlobalError\.aspx/i;
/**
 * The same kind of trouble on the history's own error page (ErrorP.aspx), seen 2026-12-24 for a month that answered
 * with its table to the same query later that day
 */
const HISTORY_TROUBLE = /error occurred while attempting to retrieve your transaction history/i;
const siteTrouble = (url: string, html: string): boolean => GLOBAL_ERROR.test(url) || (/ErrorP/i.test(url) && HISTORY_TROUBLE.test(errorText(html)));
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
export async function readAdpHistory(store: AdpStore | null, today: string, post: PostWindow, now: () => string = () => new Date().toISOString()): Promise<{ store: AdpStore; months: number; gaps: Array<AdpGap & { from: string; to: string }> }> {
  const from = startOf(store);
  const fresh: AdpTxn[] = [];
  let through = '';
  let months = 0;
  let tables = 0;
  const ends: AdpBalance[] = [];
  // the ending balances of the newest window read: its end is the last price day (or today when today is priced)
  let lastEnds: AdpBalance[] = [];
  // the funds whose balance lines did not add up, by window (parseWindow gaps)
  const gaps: Array<AdpGap & { from: string; to: string }> = [];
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
    // the header is there and nothing under it, not even the balance lines: the table changed its shape (a column added), it is
    // not a quiet month; the stored rows stay
    if (win && !win.rows.length && !win.ends.length && !win.unpriced.length) throw new Error('mykplan changed its history table');
    const rows = win ? win.rows : null;
    if (win) win.gaps.forEach((x) => gaps.push({ ...x, from: a, to: b }));
    const winEnds: AdpBalance[] = win ? win.ends.map((e) => ({ date: b, ...e })) : [];
    ends.push(...winEnds);
    lastEnds = winEnds;
    if (rows === null && siteTrouble(page.url, page.html)) throw new SiteTrouble();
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
  return { store: { version: 1, at: now(), through: through || store?.through || addDays(from, -1), rows, balances, daily, closed: store?.closed ?? [], ...(store?.fill ? { fill: store.fill } : {}) }, months, gaps };
}

/**
 * the history as the viewer reads it back from adp_mykplan_transactions: `at` is when the sheet marked the set. An
 * empty cell comes back missing (no pay date, no source): every field gets its plain empty value, as the script wrote it
 */
const cleanRow = (r: Partial<AdpTxn>): AdpTxn => {
  // the kind and source follow the type by today's rules (kindOf), so rows stored before a rule changed (a rollover read
  // as the employer's before FIN10) are right without a new read; a row with no type, or one today's rules do not
  // know, keeps what it carries
  const known = r.type ? kindOf(r.type) : null;
  const k = known && known.kind !== 'other' ? known : null;
  return { date: r.date!, payDate: r.payDate ?? '', fund: r.fund ?? '', type: r.type ?? '', kind: k ? k.kind : r.kind ?? 'other', source: k ? k.source : r.source ?? '', quantity: r.quantity ?? 0, price: r.price ?? 0, net: r.net ?? 0 };
};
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

// The past days of the 401k, one day a query (owner 2026-12-07, decision 3 of the candles plan: "a table with data, for
// every day since I have some money in my account ... same process will go if we would remove our tables in the google
// sheet doc"). The only form is the TransactionHistory query the history read posts, with the window [day, day]: its
// ending balances are that day's. Nothing is invented: a day is a trading day only when mykplan answers it with prices

/** days in one part of the read of the past (a part is about 60 requests, under 3 minutes) */
export const DAYS_PART = 30;
/** between two days of a part; each day is a GET of the form and its POST a second apart (userscript/adp-sync.ts mykplanPost) */
export const DAY_PAUSE_MS = 3000;
/**
 * at most one part this often (from the start of one part to the next), whatever asks for reads (a reload of the viewer,
 * 👀, a keep-alive reload of the tab): about 60 requests in 10 minutes while days are missing, so a few years of days
 * take hours (owner 2026-12-07: "you must always do refreshes and keep it open active"; 30 minutes up to 0.1.116)
 */
export const ADP_FILL_GAP_MS = 10 * 60 * 1000;
/** the store is saved after this many days of a part: a closed tab or a sign-out loses at most 4 days */
const DAYS_SAVE_EVERY = 5;
/** runs a day may answer with no usable page; the last one leaves it out (closed), so the read never loops */
export const DAY_TRIES = 3;

/** Monday to Friday from `from` to `to`, both included, oldest first */
export function weekdays(from: string, to: string): string[] {
  const out: string[] = [];
  if (!ISO_DAY.test(from) || !ISO_DAY.test(to)) return out;
  for (let d = from; d <= to; d = addDays(d, 1)) if (weekday(d)) out.push(d);
  return out;
}

/** the weekdays from the first money day to the last price day (`through`): the days the daily table must answer */
const candidates = (store: AdpStore | null): string[] => {
  const first = store ? firstMoney(store.rows) : '';
  return first && store?.through ? weekdays(first, store.through) : [];
};

/**
 * The days still to ask, newest first: the candidates minus the days stored and the closed ones. There is no cursor and
 * no "done" flag: a lost store, a deleted gap or a part cut short show up here by themselves
 */
export function missingDays(store: AdpStore | null): string[] {
  if (!store) return [];
  const known = new Set((store.daily ?? []).map((b) => b.date).concat(store.closed ?? []));
  return candidates(store).filter((d) => !known.has(d)).reverse();
}

/** how far the daily table is: the candidate days answered (stored or closed) of all of them, since the first money day */
export function daysProgress(store: AdpStore): { done: number; total: number; since: string; days: number } {
  const total = candidates(store).length;
  const since = firstMoney(store.rows);
  const days = new Set((store.daily ?? []).filter((b) => b.date >= since).map((b) => b.date)).size;
  return { done: total - missingDays(store).length, total, since, days };
}

type End = { fund: string; quantity: number; price: number; value: number };
/** the same funds with the same units at the same price */
const sameHoldings = (a: readonly End[], b: readonly End[]): boolean =>
  a.length > 0 && a.length === b.length && a.every((x) => b.some((y) => y.fund === x.fund && y.quantity === x.quantity && y.price === x.price));

/**
 * The funds whose price is not the same on every stored day. Only a day holding one of them can be told a holiday with
 * carried prices: a plan held only in a fund of a constant price (a stable value fund) has equal days that are trading days
 */
export function movingFunds(daily: readonly AdpBalance[]): Set<string> {
  const first = new Map<string, number>();
  const moving = new Set<string>();
  daily.forEach((b) => { const p = first.get(b.fund); if (p === undefined) first.set(b.fund, b.price); else if (p !== b.price) moving.add(b.fund); });
  return moving;
}

/**
 * The stored rows of the trading day next to `day` (`step` -1: before it, +1: after it): the nearest weekday that is not
 * closed. [] when that day is not stored (yet)
 */
export function neighbour(store: AdpStore, day: string, step: -1 | 1): AdpBalance[] {
  const daily = store.daily ?? [];
  if (!daily.length) return [];
  const closed = new Set(store.closed ?? []);
  const edge = step < 0 ? daily[0]!.date : daily[daily.length - 1]!.date;
  for (let d = addDays(day, step); step < 0 ? d >= edge : d <= edge; d = addDays(d, step)) {
    if (weekday(d) && !closed.has(d)) return daily.filter((b) => b.date === d);
  }
  return [];
}

/** what one day's answer means for the daily table (dayAnswer) */
type DayAnswer =
  | { kind: 'priced'; ends: End[] }
  | { kind: 'closed'; why: 'unpriced' | 'empty' | 'carried' | 'dateRule' | 'beforeStart' }
  | { kind: 'session' }
  | { kind: 'noPrice' }
  | { kind: 'failed'; why: string };

/** words of an error page that refuse the day itself (not a price day), not the read */
const DAY_REFUSED = /business day|trading day|valuation date|holiday|market (?:was |is )?closed/i;

/**
 * The answer of the window [day, day]. `prev`: the stored rows of the trading day before it (neighbour), given only when
 * they can tell a carried holiday (movingFunds)
 * - the table with priced ending balances: rows of that day
 * - the table with units and no price, or with no ending balance at all: no price that day, closed
 * - priced, every fund with the units and the price of `prev`, and no transaction that day: a holiday answered with the
 *   prices carried from the day before, closed
 * - the date rule naming a last price day on or after the day, the start rule naming a first day after it, or an error
 *   that refuses the day (business day, holiday...): closed
 * - a sign-in or SSO page, or an error page about the session: the session ended, nothing is marked
 * - the date rule with the date left empty (mykplan's nightly update): the read waits, nothing is marked
 * - anything else without the table (an error page, mykplan's own error page, some funds priced and some not): failed,
 *   the day is tried again on the next run
 */
export function dayAnswer(day: string, page: { url: string; html: string }, prev: readonly End[] = []): DayAnswer {
  const { url, html } = page;
  if (signedOut(url, html)) return { kind: 'session' };
  const win = parseWindow(html);
  if (win) {
    if (win.unpriced.length && win.ends.length) return { kind: 'failed', why: `${day}: some funds have no price yet` };
    if (win.unpriced.length) return { kind: 'closed', why: 'unpriced' };
    if (!win.ends.length) return { kind: 'closed', why: 'empty' };
    if (!win.rows.length && sameHoldings(win.ends, prev)) return { kind: 'closed', why: 'carried' };
    return { kind: 'priced', ends: win.ends };
  }
  const errorPage = /ErrorP/i.test(url);
  if ((errorPage || GLOBAL_ERROR.test(url)) && SESSION_WORDS.test(errorText(html))) return { kind: 'session' };
  if (errorPage) {
    if (noPriceDay(html)) return { kind: 'noPrice' };
    const last = lastPriceDay(html);
    if (last) return last >= day ? { kind: 'closed', why: 'dateRule' } : { kind: 'failed', why: `${day}: after the last price day ${last}` };
    const earliest = earliestDay(html);
    if (earliest) return earliest > day ? { kind: 'closed', why: 'beforeStart' } : { kind: 'failed', why: `${day}: ${errorText(html)}` };
    if (DAY_REFUSED.test(errorText(html))) return { kind: 'closed', why: 'dateRule' };
    return { kind: 'failed', why: `${day}: ${errorText(html)}` };
  }
  if (GLOBAL_ERROR.test(url)) return { kind: 'failed', why: `${day}: mykplan answered its own error page` };
  return { kind: 'failed', why: `${day}: answered without the history table` };
}

/**
 * The daily rows of the sheet's tab put into a store that lost its own (a reinstall, a reset): read back once, so only
 * what the tab lacks is asked again. The store's own rows win for a day both have
 */
export function seedDays(store: AdpStore, tab: Array<Partial<AdpBalance>>): AdpStore {
  const read = cleanBalances(tab).filter((b) => weekday(b.date));
  return { ...store, daily: mergeDays(read, store.daily ?? []), fill: { ...store.fill, seeded: true } };
}

interface DaysRun {
  store: AdpStore;
  /** days asked in this part */
  asked: number;
  /** days answered (stored or closed) of all candidates, after the part */
  done: number;
  total: number;
  since: string;
  /** the last part started less than ADP_FILL_GAP_MS ago: nothing asked */
  waited: boolean;
  /** why the part stopped early on a day ('' when it did not) */
  stopped: string;
  /** days left out after DAY_TRIES runs with no usable answer */
  gaveUp: string[];
}
export interface DaysOptions {
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** keeps the store (Tampermonkey storage): at the start, every DAYS_SAVE_EVERY days and at the end, also on a throw */
  save?: (store: AdpStore) => void;
  /** the day being asked and how many are answered of all */
  seen?: (day: string, done: number, total: number) => void;
  /** the first part of a read that takes several ('start', the days still to ask) and its end ('done', the days stored) */
  notice?: (kind: 'start' | 'done', n: number, since: string) => void;
}

/**
 * One part of the read of the past days (run after readAdpHistory): the newest DAYS_PART missing days, DAY_PAUSE_MS
 * apart, at most one part per ADP_FILL_GAP_MS. Nothing missing: nothing asked. A day that fails stops the part and is
 * asked again on the next run, after DAY_TRIES runs it is closed. A sign-in page throws SessionEnded and the date rule
 * with no date NoPriceDay, after the days read so far are saved
 */
export async function readAdpDays(store: AdpStore, post: PostWindow, o: DaysOptions = {}): Promise<DaysRun> {
  const now = o.now ?? Date.now;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const save = o.save ?? (() => {});
  const missing = missingDays(store);
  const run = (s: AdpStore, more: Partial<DaysRun>): DaysRun => {
    const p = daysProgress(s);
    return { store: s, asked: 0, done: p.done, total: p.total, since: p.since, waited: false, stopped: '', gaveUp: [], ...more };
  };
  if (!missing.length) {
    if (!store.fill?.announced) return run(store, {});
    // the last days came another way (the hourly read): the read of the past is complete all the same
    const s: AdpStore = { ...store, fill: { ...store.fill, announced: false } };
    save(s);
    o.notice?.('done', daysProgress(s).days, daysProgress(s).since);
    return run(s, {});
  }
  const at = Date.parse(store.fill?.at ?? '');
  if (Number.isFinite(at) && at <= now() && now() - at < ADP_FILL_GAP_MS) return run(store, { waited: true });
  let daily = store.daily ?? [];
  const closed = new Set(store.closed ?? []);
  const misses: Record<string, number> = { ...(store.fill?.misses ?? {}) };
  const fill: DaysFill = { ...store.fill, at: new Date(now()).toISOString() };
  const snap = (): AdpStore => {
    const f: DaysFill = { ...fill, misses: { ...misses } };
    if (!Object.keys(misses).length) delete f.misses;
    return { ...store, daily, closed: Array.from(closed).sort(), fill: f };
  };
  const since = firstMoney(store.rows);
  if (missing.length > DAYS_PART && !fill.announced) {
    fill.announced = true;
    o.notice?.('start', missing.length, since);
  }
  save(snap());
  const total = candidates(store).length;
  const gaveUp: string[] = [];
  let asked = 0;
  let stopped = '';
  try {
    const part = missing.slice(0, DAYS_PART);
    for (let i = 0; i < part.length; i++) {
      const day = part[i]!;
      if (i > 0) await sleep(DAY_PAUSE_MS);
      o.seen?.(day, total - missing.length + i, total);
      const s = snap();
      const moving = movingFunds(daily);
      const before = neighbour(s, day, -1);
      const prev = before.some((b) => moving.has(b.fund)) ? before : [];
      asked += 1;
      let a = dayAnswer(day, await post(day, day), prev);
      // the site fails now and then: asked once more before it counts
      if (a.kind === 'failed') { await sleep(DAY_PAUSE_MS); a = dayAnswer(day, await post(day, day), prev); }
      if (a.kind === 'session') throw new SessionEnded();
      if (a.kind === 'noPrice') throw new NoPriceDay();
      if (a.kind === 'failed') {
        const n = (misses[day] ?? 0) + 1;
        if (n >= DAY_TRIES) { delete misses[day]; closed.add(day); gaveUp.push(day); } else misses[day] = n;
        stopped = a.why;
        break;
      }
      delete misses[day];
      if (a.kind === 'closed') closed.add(day);
      else {
        const rows = a.ends.map((e) => ({ date: day, ...e }));
        daily = mergeDays(daily, rows);
        // asked newest first, the day after this one is usually stored already: a holiday after it answered with this
        // day's prices is told only now
        const after = neighbour(snap(), day, 1);
        const d = after[0]?.date ?? '';
        const moved = movingFunds(daily);
        if (d && after.some((b) => moved.has(b.fund)) && !store.rows.some((r) => r.date === d) && sameHoldings(after, rows)) {
          daily = daily.filter((b) => b.date !== d);
          closed.add(d);
        }
      }
      if ((i + 1) % DAYS_SAVE_EVERY === 0) save(snap());
    }
  } finally {
    save(snap());
  }
  let s = snap();
  const p = daysProgress(s);
  if (p.done === p.total && fill.announced) {
    fill.announced = false;
    s = snap();
    save(s);
    o.notice?.('done', p.days, p.since);
  }
  return run(s, { asked, stopped, gaveUp });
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

/** the first day money came into the plan (a contribution or a transfer in), '' when none */
const firstMoney = (rows: readonly AdpTxn[]): string =>
  rows.reduce((d, r) => ((r.kind === 'contribution' || r.kind === 'transferIn') && (!d || r.date < d) ? r.date : d), '');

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
  const first = firstMoney(store.rows);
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

/** the pacing marks of the days read as stored, wrong fields dropped; undefined when none */
function cleanFill(raw: unknown): DaysFill | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const f = raw as Record<string, unknown>;
  const misses: Record<string, number> = {};
  const m = f.misses && typeof f.misses === 'object' ? (f.misses as Record<string, unknown>) : {};
  Object.keys(m).forEach((d) => { const n = m[d]; if (ISO_DAY.test(d) && typeof n === 'number' && n > 0) misses[d] = n; });
  return {
    ...(typeof f.at === 'string' ? { at: f.at } : {}),
    ...(f.announced === true ? { announced: true } : {}),
    ...(f.seeded === true ? { seeded: true } : {}),
    ...(Object.keys(misses).length ? { misses } : {}),
  };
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
      fill: cleanFill(s.fill),
    };
  } catch {
    return null;
  }
}

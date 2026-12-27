/// <reference lib="esnext" />
// The words of a notification (owner 2026-11-25, about "read: 6 accounts, 1090 positions; sheets: positions written ·
// back to summary": "is very low quality"; "they should support i18n"; then "toast should contain 1 line per item, if
// there are 2-3 different items there should be 2-3 lines"): a notice is read by a person away from the panel, so it is
// a short list, one thing a line: what happened first, then each number or step on a line of its own. It is not the
// panel's log lines glued together. Each line is a key (the English text, as everywhere in the viewer's i18n) with its
// values, so the viewer shows it in its language (i18n/ru.ts holds every key of NOTICE_KEYS, a test checks it); the
// English text rides along for a viewer older than the words. Counts follow a colon ("Accounts: 6"), which
// reads right for any number in both languages
export interface Word { key: string; params?: Record<string, string | number> }

const K = {
  positions: 'Positions updated',
  accounts: 'Accounts: {n}',
  positionsCount: 'Positions: {n}',
  sheets: 'Google Sheets updated',
  balancesOf: 'Daily balances, accounts: {read} of {accounts}',
  txnsAdded: '{n} new rows',
  betasOf: 'Betas: {found} of {held}',
  rangesOf: 'Price ranges of funds: {found} of {held}',
  balances: 'Daily balances updated',
  accountsOf: 'Accounts: {read} of {accounts}',
  txnsNew: 'Transactions updated:',
  txnsChecked: 'Transactions checked:',
  rowsSame: 'nothing new in {n} rows',
  txnsFailed: 'Transactions update failed',
  tax: 'Qualified dividends updated',
  adp: '401k history updated:',
  adpChecked: '401k history checked:',
  newRows: '{n} new rows',
  goneRows: '{n} rows no longer there',
  failAdp: '401k history read failed',
  adpDays: '401k daily balances: reading the past',
  adpDaysOf: '{n} trading days since {date}, in parts',
  adpDaysDone: '401k daily balances complete',
  adpDaysDoneOf: '{n} days since {date}',
  adpDown: 'mykplan has a temporary problem on its side',
  adpNoPrice: 'It gives no last price day right now (its nightly update?)',
  adpTrouble: 'It shows its own error page: "An error occurred while processing this request"',
  adpLater: 'Nothing is wrong with the app: the 401k is read again on the next reload',
  adpGap: 'The 401k history does not add up',
  adpGapOf: '{fund}, {from} to {to}: {gap} not explained by its rows',
  adpGapWhy: 'A row of a type the app does not know moved money: totals and returns may be off until the app learns it',
  maintenance: '{site} is down for maintenance until {until}',
  maintenanceNow: '{site} is down for maintenance for now',
  maintenanceWait: 'Nothing is wrong with the app: no new ADP tab opens meanwhile, the tab goes back to the site by itself after it',
  adpLogoffLoop: 'mykplan logs off right after each sign-in: the tab waits, sign in yourself or it tries again after {time}',
  wfSigninFailed: 'ADP Workforce says "Sign In Failed"',
  wfSigninAgain: 'The tab goes to the ADP Workforce start page and signs in again',
  wfSigninLater: 'The next try is at {time}',
  wfTrouble: 'ADP Workforce says "Something went wrong" on its side',
  wfNoAnswer: 'ADP Workforce did not answer the pay statements read',
  wfReloadLater: 'The tab reloads the page by itself at {time} and reads again',
  wfSsoForm: 'ADP Workforce asks to sign in even after the mykplan sign-in',
  wfSsoOwner: 'Sign in to ADP Workforce yourself: the mykplan session did not carry over',
  workforce: 'Pay statements updated:',
  workforceChecked: 'Pay statements checked:',
  yearsSame: 'nothing new in {n} years',
  w2Same: 'nothing new in {n} W-2 forms',
  workforcePay: '{n} new pay statements, the last on {day}',
  workforceNewW2: '{n} new W-2 forms',
  workforceAmounts: 'amounts changed in {years}',
  failWorkforce: 'Pay statements read failed',
  taxMarked: 'Payments marked: {n}',
  failTax: 'Qualified dividends read failed',
  accountsFailed: 'Accounts failed: {n}',
  betas: 'Betas updated',
  ranges: 'Price ranges of funds updated',
  rangesFailed: 'Price ranges update failed',
  failRanges: 'Price ranges read failed',
  closes: 'Daily closes updated',
  closesFailed: 'Daily closes update failed',
  failCloses: 'Daily closes read failed',
  perf: 'Investment results updated',
  perfAccounts: 'Accounts: {n}, as of {day}',
  failPerf: 'Investment results read failed',
  taxSummary: 'Tax summary updated',
  taxSummaryOf: 'Accounts: {n}, tax years: {years}',
  failTaxSummary: 'Tax summary read failed',
  // the positions closed in a tax year and their lots (shared/realized.ts, userscript/realized-sync.ts)
  realizedOf: 'Closed positions: {positions} read, lots of {lots}',
  realizedSame: 'Closed positions: nothing new',
  realizedLeft: 'Closed positions: lots of {left} more at the next read',
  realizedWaiting: 'Closed positions: waiting for Fidelity\'s page to request them. Open the Closed positions view in this tab and press Refresh',
  realizedNoToken: 'Closed positions: Fidelity\'s page gave no request token, nothing is read',
  failRealized: 'Closed positions read failed',
  // the dividend history of the tickers (userscript/dividend-history-sync.ts)
  payouts: 'Dividend history updated',
  payoutsTickers: 'Tickers: {n}',
  failPayouts: 'Dividend history read failed',
  betasFailed: 'Betas update failed',
  found: 'Found: {found} of {held}',
  failedParts: 'Failed: {parts}',
  failPositions: 'Positions update failed',
  failBalances: 'Daily balances update failed',
  failTransactions: 'Transactions read failed',
  failBetas: 'Betas read failed',
  failPage: 'Page read failed',
  // the reason as it came, a line of its own with no label (owner 2026-11-25: "Failed Google sheets update / Error details...")
  reason: '{error}',
  changed: 'Fidelity changed something this script reads',
  changedWhere: 'Details are in ⚙️ Settings of the viewer',
  codeAsked: '{site} asks for a one-time code',
  codeType: 'Type it there: reading starts after the login',
  refused: '{site} did not accept the saved password',
  tooSoon: '{site}: the saved login was tried less than {minutes} minutes ago',
  tooSoonFix: 'Log in yourself this time (no lockout)',
  notForm: '{site}: the sign-in page does not look like a login form',
  notFormFix: 'The saved login is not typed there: log in yourself',
  refusedFix: 'Log in yourself and save the new one in ⚙️ Settings',
  sheetsWaiting: 'Not saved to Google Sheets yet',
  connect: 'Connect Google with ☁️ in the viewer',
  sheetsFailed: 'Google Sheets update failed',
  sheetWaits: 'The viewer points to another spreadsheet',
  sheetTail: 'Spreadsheet: {tail}',
  sheetAllow: 'Nothing is saved until you press Allow on the Fidelity panel',
  noReader: 'Could not start reading the page',
  allowReader: 'Allow GM_addElement for this script in Tampermonkey',
  noPositions: 'Positions were not read within 3 minutes',
  viewMissing: 'The Fidelity Positions view has no Sector, Ex-date or Dist. yield column',
  viewMissingWhat: 'Sector, rates, income, frequency and market cap stay as last read; dividend dates come from Fidelity\'s dividend events',
  outage: '{site} has a temporary problem on its side',
  outageSays: '{site} says: {text}',
  outageWait: 'Nothing is wrong with the app: it reads again by itself once {site} works',
  jobTrouble: 'A temporary problem on the site\'s side or the connection: it is read again next time',
  viewMissingFix: 'Choose My View on Fidelity Positions: the values come back on the next read',
  sweepSell: 'Take profit candidates: closed back below a swept high',
  sweepLine: '{symbol}: {chips}',
  sweepMore: 'and {n} more',
} as const;

/** every key a notice can carry: the viewer's Russian dictionary must hold each one */
export const NOTICE_KEYS: string[] = Object.keys(K).map((k) => K[k as keyof typeof K]);
/** the most lines a notice has */
export const NOTICE_LINES = 6;

const why = (err: unknown): string => (err instanceof Error ? err.message : String(err)).slice(0, 200);
const line = (key: string, params?: Record<string, string | number>): Word => (params ? { key, params } : { key });
// A failure is titled "Failed ..." with the error details on the line under it (owner 2026-11-25: "Failed Google
// sheets update / Error details...")
// A job whose result reached the sheet is announced by that (owner 2026-11-25: not "Positions updated ... Saved to Google
// Sheets" but "Google Sheets updated" on top and the numbers under it): the first line is the sheet, and each line under
// it names what it counts, since the title no longer does. A job that did not write the sheet keeps its own title
const sheet = (...lines: Word[]): Word[] => [line(K.sheets)].concat(lines);

/** the positions were read; `saved`: this read also reached the sheet */
export const positionsRead = (accounts: number, positions: number, saved: boolean): Word[] =>
  (saved ? sheet : (...l: Word[]) => [line(K.positions)].concat(l))(line(K.accounts, { n: accounts }), line(K.positionsCount, { n: positions }));
/** the daily account values for the balance chart */
export const balancesRead = (read: number, accounts: number, saved: boolean): Word[] => (saved ? sheet(line(K.balancesOf, { read, accounts })) : [line(K.balances), line(K.accountsOf, { read, accounts })]);
// A read that brought nothing names what it checked on the first line and "nothing new in" each count under it; a read
// that brought something names only what is new, one thing a line under "... updated:", never the totals that were just
// read again (owner 2026-12-07: "if there are updates I want to see what was updated and do not mix it with what was
// just read but no updates", then "401k history checked: / nothing new in 839 rows", "and similarly others where we have
// something new"). Whether the sheet got a copy is the panel's business, not the notice's
/** the transactions history: the new rows, or one line of nothing new */
export const transactionsRead = (total: number, added: number): Word[] =>
  (added > 0 ? [line(K.txnsNew), line(K.txnsAdded, { n: added })] : [line(K.txnsChecked), line(K.rowsSame, { n: total })]);
/** `reasons`: one line each, the account masked to its last 4 (owner 2026-11-30: the reason was missing) */
export const transactionsFailed = (accounts: number, reasons: string[] = []): Word[] =>
  [line(K.txnsFailed), line(K.accountsFailed, { n: accounts })].concat(reasons.slice(0, NOTICE_LINES - 2).map((r) => line(K.reason, { error: r.slice(0, 120) })));
/** the tax info of the year: how many dividend payments carry a qualified or non-qualified mark now */
export const taxRead = (marked: number, saved: boolean): Word[] => (saved ? sheet(line(K.tax), line(K.taxMarked, { n: marked })) : [line(K.tax), line(K.taxMarked, { n: marked })]);
/** the ADP 401k history read on mykplan: how many rows are new, how many there are */
/**
 * A known trouble of mykplan itself, told as such (owner 2026-11-30: "lets make our app recognize that so we will know
 * that this is not some unknown issue"): what the site does and that the read comes back by itself
 */
export const adpSiteDown = (why: 'noPrice' | 'trouble'): Word[] => [line(K.adpDown), line(why === 'noPrice' ? K.adpNoPrice : K.adpTrouble), line(K.adpLater)];
/**
 * ADP's maintenance page (owner 2026-12-05, sorry.adp.com): until when, or for now when the page names no time
 * (`until`: the time as the reader's browser writes it); told once per maintenance window
 */
export const adpMaintenance = (site: string, until: string | null): Word[] =>
  [until ? line(K.maintenance, { site, until }) : line(K.maintenanceNow, { site }), line(K.maintenanceWait)];
/**
 * mykplan's Log Off page came back after the trips the loop guard allows (userscript/adp-sync.ts logoffNext): the tab
 * stays there; `time`: when a read may try again, as the reader's browser writes it. One line (owner 2026-12-07)
 */
export const adpLogoffLoop = (time: string): Word[] => [line(K.adpLogoffLoop, { time })];
/** Workforce's "Sign In Failed" box (owner 2026-12-05): the tab signs in again now, or at `next` (a time) */
export const workforceSigninFailed = (next: string | null): Word[] =>
  [line(K.wfSigninFailed), next ? line(K.wfSigninLater, { time: next }) : line(K.wfSigninAgain)];
/**
 * ADP's sign-in of Workforce showed its form again right after the tab went there once mykplan had signed in (owner
 * 2026-12-05, option b: "Если ADP всё равно покажет форму, вкладка ждёт тебя"): the owner signs in there
 */
/** a read of the pay statements failed on the connection or ADP's side: the tab reloads the page later (workforce-sync.ts adpTrouble) */
export const workforceTrouble = (side: boolean, next: string): Word[] => [line(side ? K.wfTrouble : K.wfNoAnswer), line(K.wfReloadLater, { time: next })];
export const WORKFORCE_SSO_OWNER: Word[] = [line(K.wfSsoForm), line(K.wfSsoOwner)];
/** the ADP 401k history read on mykplan: the rows that came (or went), or one line of nothing new */
/**
 * The 401k history read found funds whose balance lines do not add up (shared/adp/mykplan.ts balanceGaps, review FIN10):
 * at most three of them, one a line, `gap` already in dollars as the panel writes it
 */
export const adpGaps = (gaps: ReadonlyArray<{ fund: string; from: string; to: string; gap: string }>): Word[] =>
  [line(K.adpGap)].concat(gaps.slice(0, 3).map((g) => line(K.adpGapOf, { fund: g.fund, from: g.from, to: g.to, gap: g.gap })), [line(K.adpGapWhy)]);
export const adpRead = (total: number, added: number): Word[] =>
  (added === 0 ? [line(K.adpChecked), line(K.rowsSame, { n: total })] : [line(K.adp), added > 0 ? line(K.newRows, { n: added }) : line(K.goneRows, { n: -added })]);
/**
 * The read of the past 401k days (shared/adp/mykplan.ts readAdpDays): told when its first part starts and when the
 * last one ends, nothing in between (the panel and the Script audit carry "{done} of {total} days")
 */
export const adpDaysStart = (n: number, date: string): Word[] => [line(K.adpDays), line(K.adpDaysOf, { n, date })];
export const adpDaysDone = (n: number, date: string): Word[] => [line(K.adpDaysDone), line(K.adpDaysDoneOf, { n, date })];
/** what a read of the pay statements brought (shared/adp/workforce.ts workforceNews) */
export interface WorkforceNews { payDates: number; lastPayDate: string; w2: number; years: string[] }
/**
 * the ADP Workforce pay statements and W-2 list: what is new (pay statements, W-2 forms, amounts of a year that
 * changed), or nothing new in the years and the W-2 forms kept
 */
export const workforceRead = (news: WorkforceNews, years: number, w2: number): Word[] => {
  const what: Word[] = [];
  if (news.payDates > 0) what.push(line(K.workforcePay, { n: news.payDates, day: news.lastPayDate }));
  if (news.w2 > 0) what.push(line(K.workforceNewW2, { n: news.w2 }));
  if (news.years.length) what.push(line(K.workforceAmounts, { years: news.years.join(', ') }));
  return what.length ? [line(K.workforce)].concat(what) : [line(K.workforceChecked), line(K.yearsSame, { n: years }), line(K.w2Same, { n: w2 })];
};
/** the betas of the held symbols */
export const betasRead = (found: number, held: number, saved: boolean): Word[] => (saved ? sheet(line(K.betasOf, { found, held })) : [line(K.betas), line(K.found, { found, held })]);
export const betasFailed = (found: number, held: number, parts: string[]): Word[] => [line(K.betasFailed), line(K.found, { found, held }), ...parts.map((part) => line(K.failedParts, { parts: part }))];
/** the price ranges 1W to 10Y of held funds from Fidelity's price history (userscript/ranges-sync.ts) */
export const rangesRead = (found: number, held: number, saved: boolean): Word[] => (saved ? sheet(line(K.rangesOf, { found, held })) : [line(K.ranges), line(K.found, { found, held })]);
export const rangesFailed = (found: number, held: number, parts: string[]): Word[] => [line(K.rangesFailed), line(K.found, { found, held }), ...parts.map((part) => line(K.failedParts, { parts: part }))];
/** the daily closes of the tickers of the transactions from Fidelity's price history (userscript/closes-sync.ts): `found` of the `tracked` tickers have closes */
export const closesRead = (found: number, tracked: number, saved: boolean): Word[] => (saved ? sheet(line(K.closes), line(K.found, { found, held: tracked })) : [line(K.closes), line(K.found, { found, held: tracked })]);
export const closesFailed = (found: number, tracked: number, parts: string[]): Word[] => [line(K.closesFailed), line(K.found, { found, held: tracked }), ...parts.map((part) => line(K.failedParts, { parts: part }))];

/** Fidelity's investment results were read (shared/performance.ts) */
export const perfRead = (n: number, day: string, saved: boolean): Word[] => (saved ? sheet(line(K.perf), line(K.perfAccounts, { n, day })) : [line(K.perf), line(K.perfAccounts, { n, day })]);
/** Fidelity's Tax Info YTD summary was read (shared/tax-summary.ts): how many accounts, which years */
export const taxSummaryRead = (n: number, years: string, saved: boolean): Word[] => (saved ? sheet(line(K.taxSummary), line(K.taxSummaryOf, { n, years })) : [line(K.taxSummary), line(K.taxSummaryOf, { n, years })]);
/**
 * the closed positions of a tax year (userscript/realized-sync.ts): `positions` read, the lots of `lots` positions read
 * now and of `left` more at the next read; nothing read and nothing saved is one line
 */
export const realizedRead = (positions: number, lots: number, left: number, saved: boolean): Word[] => {
  if (!saved && lots === 0 && left === 0) return [line(K.realizedSame)];
  const what = [line(K.realizedOf, { positions, lots })].concat(left > 0 ? [line(K.realizedLeft, { left })] : []);
  return saved ? sheet(...what) : what;
};
/** the dividend history of `n` tickers was read */
export const payoutsRead = (n: number, saved: boolean): Word[] => (saved ? sheet(line(K.payouts), line(K.payoutsTickers, { n })) : [line(K.payouts), line(K.payoutsTickers, { n })]);
/** the status lines of the closed positions read: no page context caught yet (B), the page gave no request token (C) */
export const REALIZED_WAITING: Word[] = [line(K.realizedWaiting)];
export const REALIZED_NO_TOKEN: Word[] = [line(K.realizedNoToken)];
const FAIL = { positions: K.failPositions, balances: K.failBalances, transactions: K.failTransactions, betas: K.failBetas, ranges: K.failRanges, closes: K.failCloses, page: K.failPage, tax: K.failTax, adp: K.failAdp, performance: K.failPerf, taxSummary: K.failTaxSummary, workforce: K.failWorkforce, realized: K.failRealized, payouts: K.failPayouts } as const;
/** a job that threw */
export const jobFailed = (job: keyof typeof FAIL, err: unknown): Word[] => [line(FAIL[job]), line(K.reason, { error: why(err) })];
/** Fidelity's page or answers no longer look as this version expects (contract.ts ids) */
// each thing that is wrong on a line of its own, the same one never twice (owner 2026-11-26, about "What: grid.rowTypes,
// grid.rowTypes, grid.rowTypes": three different problems hid behind one id said three times)
export const fidelityChanged = (problems: readonly string[]): Word[] =>
  [line(K.changed)].concat(Array.from(new Set(problems)).slice(0, NOTICE_LINES - 2).map((p) => line(K.reason, { error: p.slice(0, 120) })), [line(K.changedWhere)]);
/** a sign-in that needs the owner: a one-time code, or a saved password the site refused (in the viewer only) */
export const codeAsked = (site: string): Word[] => [line(K.codeAsked, { site }), line(K.codeType)];
export const loginRefused = (site: string): Word[] => [line(K.refused, { site }), line(K.refusedFix)];
/**
 * why the saved login was not typed (owner 2026-12-01: the panel is folded, so the reason has to reach the viewer);
 * `minutes`: the gap between two tries of that site (signin.ts: Fidelity 30, ADP 10)
 */
export const loginTooSoon = (site: string, minutes: number): Word[] => [line(K.tooSoon, { site, minutes }), line(K.tooSoonFix)];
export const loginNotForm = (site: string): Word[] => [line(K.notForm, { site }), line(K.notFormFix)];
export const SHEETS_WAITING: Word[] = [line(K.sheetsWaiting), line(K.connect)];
export const sheetsFailed = (err: unknown): Word[] => [line(K.sheetsFailed), line(K.reason, { error: why(err) })];
export const sheetWaitsAllow = (tail: string): Word[] => [line(K.sheetWaits), line(K.sheetTail, { tail }), line(K.sheetAllow)];
export const NO_READER: Word[] = [line(K.noReader), line(K.allowReader)];
export const NO_POSITIONS: Word[] = [line(K.noPositions)];
/** the site's own outage banner was on the page (shared/site-trouble.ts): a temporary problem of the source, orange */
export const siteOutage = (site: string, text: string): Word[] => [line(K.outage, { site }), line(K.outageSays, { site, text }), line(K.outageWait, { site })];
/** a job that failed on the site's side or on the way (HTTP 5xx or 429, a timeout, no network): orange, not red */
export const jobTrouble = (job: keyof typeof FAIL, err: unknown): Word[] => [line(FAIL[job]), line(K.reason, { error: why(err) }), line(K.jobTrouble)];
/** the copied Positions view had no Sector, Ex-date or Dist. yield column (contract grid.view), told once a day */
export const VIEW_MISSING: Word[] = [line(K.viewMissing), line(K.viewMissingWhat), line(K.viewMissingFix)];
/** a day between two notices about the same missing view */
export const VIEW_NOTICE_GAP_MS = 24 * 60 * 60 * 1000;
/** an hour between two notices about the same outage of the site (it can last hours; 👀 reads every 30 s) */
export const OUTAGE_NOTICE_GAP_MS = 60 * 60 * 1000;

/**
 * The lines of a notice as text, one item a line. `tr`: the line of a key in the reader's language (the viewer passes
 * its t; none = English, the key itself); numbers are grouped the way `locale` writes them (1,090 or 1 090); a line
 * with forms "one|few|many" (Russian) takes the form of its `n` by `plural`; `message`: the reason of a failure in the
 * reader's language (shared/messages)
 */
export function lines(words: readonly Word[], tr: (key: string) => string = (key) => key, locale = 'en-US', plural: (n: number) => number = () => 0, message: (line: string) => string = (m) => m): string[] {
  return words.map((w) => {
    let out = tr(w.key);
    const params = w.params ?? {};
    if (out.includes('|') && typeof params.n === 'number') out = out.split('|')[plural(params.n)] ?? out;
    Object.keys(params).forEach((k) => { const v = params[k]!; out = out.split(`{${k}}`).join(typeof v === 'number' ? v.toLocaleString(locale) : k === 'error' ? message(v) : v); });
    return out;
  });
}

/** the same lines as one English text (the notice's `text`, for a viewer older than the words) */
export const say = (words: readonly Word[]): string => lines(words).join('\n');

/** words read back from storage or a message: well formed or none */
export function wordsOf(raw: unknown): Word[] | null {
  if (!Array.isArray(raw) || !raw.length || raw.length > NOTICE_LINES) return null;
  const out: Word[] = [];
  for (const w of raw as Word[]) {
    if (!w || typeof w.key !== 'string' || w.key.length > 300) return null;
    const params: Record<string, string | number> = {};
    const given = w.params && typeof w.params === 'object' ? w.params : {};
    for (const k of Object.keys(given)) {
      const v = given[k];
      if (typeof v === 'number') params[k] = v; else if (typeof v === 'string') params[k] = v.slice(0, 300); else return null;
    }
    out.push(Object.keys(params).length ? { key: w.key, params } : { key: w.key });
  }
  return out;
}

/** one symbol of the sweep notice and its new chips ("PWH ATH") */
export interface SweepItem { symbol: string; chips: string }
/**
 * The take profit notice of the viewer (owner 2026-12-07, plan swing-low-screener): held positions whose last week or
 * month closed back below a swept high, or a month back below the all-time high; one symbol a line, the most a notice
 * holds, the rest counted on the last line
 */
export function sweepSell(items: readonly SweepItem[]): Word[] {
  const room = NOTICE_LINES - 1;
  const shown = items.length > room ? items.slice(0, room - 1) : items;
  const out = [line(K.sweepSell)].concat(shown.map((i) => line(K.sweepLine, { symbol: i.symbol, chips: i.chips })));
  return items.length > shown.length ? out.concat(line(K.sweepMore, { n: items.length - shown.length })) : out;
}

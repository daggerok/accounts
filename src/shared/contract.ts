/// <reference lib="esnext" />
// The contract with Fidelity (owner 2026-11-23: "a mapping for each and every functionality or data we fetch from
// Fidelity, so if they change something we will know what it was, what it is now and where to fix it"). Every thing
// this app relies on is one entry: what we expect, where on Fidelity it comes from, and the files that use it. The
// userscript runs the checks on every read and shows the broken entries (panel and ⚙️ in the viewer); the tests run them
// on recorded shapes (made-up values) and on broken copies, so a check that would not notice a change fails too.
// Seen live on 2026-11-23..24 (1,100 positions, 6 accounts): every check below passed

interface Clause {
  id: string;
  what: string; // what we rely on, in plain words
  source: string; // where on Fidelity
  usedIn: string[]; // the files to fix when it breaks
}

export interface Finding { id: string; level: 'error' | 'warning'; problem: string }

export const CLAUSES: Clause[] = [
  { id: 'pages.urls', what: 'the positions, portfolio and login pages live at these paths', source: 'https://digital.fidelity.com/ftgw/digital/portfolio/positions, /portfolio/*, /prgw/digital/login/*', usedIn: ['src/userscript/header.ts', 'src/userscript/portfolio.ts'] },
  { id: 'grid.api', what: 'the positions grid is an ag-grid whose rows keep their data: .ag-row -> __AG_* -> renderedRow.beans.gridApi.forEachNode', source: '/ftgw/digital/portfolio/positions', usedIn: ['src/userscript/inject.ts'] },
  { id: 'grid.rowTypes', what: 'row kinds ACCOUNT, POSITION, POSITION_CORE, PENDING, ACCOUNT_TOTAL, SPACER, GRAND_TOTAL', source: 'positions grid rows', usedIn: ['src/shared/parse.ts'] },
  { id: 'grid.fields', what: 'the fields we read on each row kind exist, cells as { val, disp }, names as text', source: 'positions grid rows', usedIn: ['src/shared/parse.ts', 'src/shared/sheets/tabs.ts'] },
  { id: 'grid.dates', what: 'dates shown as Mon-DD-YYYY (Dec-12-2026) or --', source: 'exDvDte, pyDte of positions', usedIn: ['src/shared/parse.ts'] },
  { id: 'grid.percents', what: 'percents in percent units: val 4.06 is shown as 4.06%', source: 'todGLPct, totGLPct, actPer', usedIn: ['src/shared/parse.ts', 'src/viewer/app/format.ts'] },
  // owner 2026-12-04 ("what is wrong with dividends?"): the script copies the columns the Positions view shows
  { id: 'grid.view', what: 'the Positions view shows the Sector, Ex-date and Dist. yield columns (Sector allocation, Dividends, rates)', source: 'the view chosen on /ftgw/digital/portfolio/positions', usedIn: ['src/shared/parse.ts', 'src/shared/model.ts'] },
  // review FT5 (2026-12-08): the positions of an account add up to its total, so a row dropped or doubled is seen
  { id: 'grid.total', what: 'the rows of an account (securities, cash, with or without pending activity) add up to its Account total within $1 or 0.1%', source: 'positions grid: POSITION, POSITION_CORE, PENDING and ACCOUNT_TOTAL curVal', usedIn: ['src/shared/parse.ts'] },
  { id: 'sidebar', what: 'the account list: .acct-selector__group (-name), __acct-wrapper, __acct-name, __acct-num, __balance-wrapper', source: 'left column of the portfolio pages', usedIn: ['src/userscript/read.ts'] },
  { id: 'asOf', what: 'the line "As of Nov-23-2026 9:37 p.m. ET"', source: 'portfolio pages', usedIn: ['src/userscript/read.ts', 'src/shared/sheets/sync.ts'] },
  { id: 'refresh', what: 'a button named "Refresh Positions" (👀 Watch presses it)', source: 'positions grid toolbar', usedIn: ['src/userscript/watch.ts'] },
  { id: 'balanceHistory', what: 'POST /ftgw/digital/portfolio/api/BalanceHistory { range, acctList } answers balHistoryDetail.balances [{ value, date MM/DD/YYYY }]', source: 'the Summary balance chart', usedIn: ['src/shared/history.ts', 'src/userscript/history-sync.ts'] },
  { id: 'betas.stock', what: 'POST research2.fidelity.com/pi/stock-screener/LoadResults (form, ResultFields[] FI.Beta5y, FI.Beta3y, FI.Beta1y, Criteria ticker Like) answers JSON { html } with rows [data-symbol] and td.fibeta5y, .fibeta3y, .fibeta1y ("--" = none)', source: 'the stock screener', usedIn: ['src/shared/beta.ts', 'src/userscript/beta-sync.ts'] },
  { id: 'betas.etf', what: 'POST research2.fidelity.com/pi/etf-screener/LoadResults (ResultFields[] FIETF.BetaMonthEnd3Yr) answers JSON { html } with rows [data-symbol] and td.fietfbetamonthend3yr', source: 'the ETF screener', usedIn: ['src/shared/beta.ts', 'src/userscript/beta-sync.ts'] },
  { id: 'betas.chart', what: 'GET fastquote.fidelity.com/service/marketdata/historical/chart/json (symbols, startDate, endDate, barWidth, callback) answers JSONP { Symbol: [{ RequestedSymbol, BarList.BarRecord [{ lt YYYY/MM/DD-.., cl }], CorporateActions.CorporateActionsList [{ actionType CD.*, rate, exDate epoch s }] }] }', source: 'the quote pages\' price chart', usedIn: ['src/shared/chart.ts', 'src/shared/beta.ts', 'src/userscript/beta-sync.ts'] },
  // owner 2026-12-06: the price ranges 1W to 10Y of held funds read the same address, 10 years of DAILY bars, 5 symbols a request
  { id: 'ranges.chart', what: 'GET fastquote.fidelity.com/service/marketdata/historical/chart/json (symbols, 5 at most, startDate 10 years and 10 days back, endDate, barWidth DAILY, callback) answers JSONP { Symbol: [{ RequestedSymbol, BarList.BarRecord [{ lt YYYY/MM/DD-.., cl split-adjusted }] }] }, one bar a day for mutual funds too', source: 'the quote pages\' price chart', usedIn: ['src/shared/chart.ts', 'src/shared/price-ranges.ts', 'src/userscript/ranges-sync.ts'] },
  // plan personal-perf-columns PR 2 (owner answer Q4 a): the daily closes of every ticker of the transactions read the same address
  { id: 'closes.chart', what: 'GET fastquote.fidelity.com/service/marketdata/historical/chart/json (symbols, 5 at most, startDate 10 days before the first transaction or the last stored close, endDate, barWidth DAILY, callback) answers JSONP { Symbol: [{ RequestedSymbol, BarList.BarRecord [{ lt YYYY/MM/DD-.., cl split-adjusted }] }] }: the daily closes of every ticker of the transactions', source: 'the quote pages\' price chart', usedIn: ['src/shared/chart.ts', 'src/shared/closes.ts', 'src/userscript/closes-sync.ts'] },
  // owner 2026-12-02 ("add that check"): a payment is dated by the day it posts, as Fidelity lists it; without postedDate
  // it would fall back to its "as of" day and leave the day Fidelity shows it on, as before script 0.1.85
  { id: 'transactions.posted', what: 'every dividend, interest or reinvestment row (catDetail.txnCatCode DV) of the transactions answer has dateDetail.postedDate besides tradedDate', source: 'POST /ftgw/digital/activityapi/api/v1/transactions/history, data.transactions', usedIn: ['src/shared/transactions.ts', 'src/userscript/transactions-sync.ts'] },
  // plan closed-positions (owner 2026-12-18): the closed positions of a tax year and their lots, for Taxes: Realized gains
  { id: 'closed-positions-shape', what: 'POST /ftgw/digital/positions/poswebex/api/closedpositions (accts, dateType TAX_YEAR, taxYear, pico, externalCustId, header x-csrf-token) answers rowData rows of kinds POSITION, ACCOUNT_TOTAL, NO_CLOSED_POSITIONS, SPACER, GRAND_TOTAL and actGroupData per account (Taxes: Realized gains)', source: 'Fidelity closedpositions', usedIn: ['src/shared/realized.ts', 'src/userscript/realized-sync.ts'] },
  { id: 'closed-positions-money', what: 'the money cells of closedpositions (cstBasCloPos, proceedsAmt, stGL, ltGL, totGLCloPos) are { val } with a number, or empty (Taxes: Realized gains)', source: 'Fidelity closedpositions', usedIn: ['src/shared/realized.ts'] },
  { id: 'closed-account-sum', what: 'the closed positions of an account add up to its short and long term gain to the half cent (Taxes: Realized gains)', source: 'Fidelity closedpositions', usedIn: ['src/shared/realized.ts'] },
  { id: 'closed-lots-shape', what: 'POST /ftgw/digital/positions/poswebex/api/closedlots (acctNum, cusip, startDate, endDate, pageNum, pageSize, pico, header x-csrf-token) answers HTML: meta nextPage and lastPage, rows tr.posweb-lots-table-row of nine cells (Acquired, Date sold, Quantity, Cost basis, per share, Proceeds, per share, Short-term, Long-term), dates Mon-DD-YYYY, one gain a row and a dash in the other (Taxes: Realized gains)', source: 'Fidelity closedlots', usedIn: ['src/shared/realized.ts', 'src/shared/html-cells.ts'] },
  { id: 'closed-context-token', what: 'the page sends its own poswebex POSTs with the header x-csrf-token, or keeps the token in window.ap126216PWE.ctoken (Taxes: Realized gains)', source: 'Fidelity closedpositions', usedIn: ['src/userscript/inject.ts', 'src/userscript/portfolio.ts'] },
  { id: 'closed-lots-sum', what: 'the lots of a closed position add up to its cost, proceeds, short and long term gain to the cent (Taxes: Realized gains)', source: 'Fidelity closedlots', usedIn: ['src/userscript/realized-sync.ts'] },
  // owner 2026-12-27: the payout type of a dividend, for the filters of the Dividend calendar
  { id: 'dividend-history-token', what: 'GET /prgw/digital/research/api/tokens answers JSON with the text csrfToken, the header X-CSRF-TOKEN of the dividend history (Dividend calendar: Type)', source: 'the research pages', usedIn: ['src/shared/dividend-history.ts', 'src/userscript/dividend-history-sync.ts'] },
  { id: 'dividend-history-shape', what: 'POST /prgw/digital/research/api/dividend-history { symbol } (header X-CSRF-TOKEN) answers { dividends: [{ symbol, paysDividends, history: [{ amt, exDate and pmtDate Mon-DD-YYYY, typeDes Regular or Special }] }] }, one symbol a request (Dividend calendar: Type)', source: 'the research pages', usedIn: ['src/shared/dividend-history.ts', 'src/userscript/dividend-history-sync.ts'] },
  // review FIN10: a row type the app does not know (it reads as "other") would move money unseen
  { id: 'adp.balance', what: 'each fund of a mykplan history window adds up: Beginning Balance + the rows of the types we know + Market Value Change = Ending Balance, to the cent', source: 'mykplan TransactionHistory, the Activity by Investment Fund table', usedIn: ['src/shared/adp/mykplan.ts'] },
  { id: 'login', what: 'the login page has a username field, a password field and a "Log In" button; a one-time code page has a code field', source: '/prgw/digital/login/full-page', usedIn: ['src/userscript/signin.ts'] },
];

const clause = (id: string): Clause => CLAUSES.find((c) => c.id === id)!;

const ROW_TYPES = ['ACCOUNT', 'POSITION', 'POSITION_CORE', 'PENDING', 'ACCOUNT_TOTAL', 'SPACER', 'GRAND_TOTAL'];

// t = text, c = { val, disp } cell; required = an error when no row of that kind has it, optional = a warning
type Want = Record<string, 't' | 'c'>;
const REQUIRED: Record<string, Want> = {
  POSITION: { actNum: 't', 'sym.name': 't', 'sym.desc': 't', qty: 'c', lstPrc: 'c', curVal: 'c', todGL: 'c', todGLPct: 'c', totGL: 'c', totGLPct: 'c', cstBasTot: 'c', 'meta.securityType': 't' },
  POSITION_CORE: { actNum: 't', 'sym.name': 't', curVal: 'c' },
  PENDING: { actNum: 't', curVal: 'c' },
  ACCOUNT: { actNum: 't', actNam: 't', 'meta.acctType': 't' },
  ACCOUNT_TOTAL: { actNum: 't', curVal: 'c', todGL: 'c', todGLPct: 'c' },
};
const OPTIONAL: Record<string, Want> = {
  POSITION: { 'sym.cusip': 't', 'meta.securitySubType': 't', cstBasShr: 'c', actPer: 'c', distYld: 'c', secYld: 'c', estAnuInc: 'c', dvAmt: 'c', dividendFrequency: 'c', exDvDte: 'c', pyDte: 'c', marketCap: 'c', sector: 'c', industry: 'c', 'fifTwo.low': 'c', 'fifTwo.high': 'c', lstPrChg: 'c', lstPrChgPct: 'c' },
  ACCOUNT_TOTAL: { totGL: 'c', cstBasTot: 'c', estAnuInc: 'c' },
};

const get = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((x, k) => (x === null || x === undefined ? undefined : (x as Record<string, unknown>)[k]), o);
const isCell = (v: unknown): boolean => !!v && typeof v === 'object' && ('val' in (v as object) || 'disp' in (v as object));

/** grid rows against grid.rowTypes, grid.fields, grid.dates, grid.percents */
export function checkGridRows(rows: Array<Record<string, unknown>>): Finding[] {
  const out: Finding[] = [];
  if (!rows.length) return [{ id: 'grid.api', level: 'error', problem: 'the grid gave no rows' }];
  // not the positions grid at all (another ag-grid of the page): one finding that says what the rows do carry, names only
  if (!rows.some((r) => typeof r.rowType === 'string')) {
    return [{ id: 'grid.api', level: 'error', problem: `the grid that was read is not the positions one (${rows.length} rows without a row kind, fields ${Object.keys(rows[0] ?? {}).slice(0, 8).join(', ') || 'none'})` }];
  }
  const kinds = new Set(rows.map((r) => String(r.rowType)));
  ['POSITION', 'ACCOUNT', 'ACCOUNT_TOTAL'].forEach((k) => { if (!kinds.has(k)) out.push({ id: 'grid.rowTypes', level: 'error', problem: `no ${k} rows` }); });
  kinds.forEach((k) => { if (ROW_TYPES.indexOf(k) < 0) out.push({ id: 'grid.rowTypes', level: 'warning', problem: `a new row kind: ${k}` }); });
  const fields = (want: Record<string, Want>, level: Finding['level']) => Object.keys(want).forEach((kind) => {
    const rs = rows.filter((r) => r.rowType === kind);
    if (!rs.length) return;
    Object.keys(want[kind]!).forEach((path) => {
      const vals = rs.map((r) => get(r, path)).filter((v) => v !== undefined && v !== null);
      if (!vals.length) { out.push({ id: 'grid.fields', level, problem: `${kind}.${path} is gone` }); return; }
      const t = want[kind]![path];
      const bad = vals.filter((v) => (t === 't' ? typeof v !== 'string' : !isCell(v))).length;
      if (bad) out.push({ id: 'grid.fields', level, problem: `${kind}.${path} is not ${t === 't' ? 'text' : 'a { val, disp } cell'} in ${bad} of ${vals.length} rows` });
    });
  });
  fields(REQUIRED, 'error');
  fields(OPTIONAL, 'warning');
  const positions = rows.filter((r) => r.rowType === 'POSITION');
  // a view without them (the owner's choice, or on 2026-12-04 a Fidelity outage where only Overview loaded) is no change
  // of Fidelity: a warning for ⚙️, the script tells it once a day with its own notice (viewMissing), not as "Fidelity
  // changed" on every read (owner 2026-12-04, about that notice popping up again and again)
  if (positions.length && !positions.some((r) => ['sector', 'exDvDte', 'distYld'].some((k) => get(r, k) !== undefined && get(r, k) !== null))) {
    out.push({ id: 'grid.view', level: 'warning', problem: 'the Positions view has no Sector, Ex-date or Dist. yield column: choose a view with them on Fidelity Positions' });
  }
  const dates = positions.flatMap((r) => ['exDvDte', 'pyDte'].map((k) => (get(r, k) as { disp?: unknown } | undefined)?.disp)).filter((d) => d !== undefined && d !== null).map(String);
  const badDates = dates.filter((d) => !/^[A-Z][a-z]{2}-\d{2}-\d{4}$/.test(d) && d.trim() !== '--' && d.trim() !== '');
  if (badDates.length) out.push({ id: 'grid.dates', level: 'error', problem: `dates in another format, e.g. "${badDates[0]}" (${badDates.length} of ${dates.length})` });
  const ratios = positions.map((r) => r.todGLPct as { val?: unknown; disp?: unknown } | undefined)
    .filter((c) => c && typeof c.val === 'number' && Math.abs(c.val) >= 0.5 && /%/.test(String(c.disp)))
    .map((c) => Math.abs(parseFloat(String(c!.disp).replace(/[^0-9.-]/g, '')) / (c!.val as number)));
  if (ratios.length && ratios.some((x) => Math.abs(x - 1) > 0.02)) out.push({ id: 'grid.percents', level: 'error', problem: `todGLPct val is not in percent units (disp / val = ${ratios.find((x) => Math.abs(x - 1) > 0.02)!.toFixed(3)})` });
  return out;
}

/** the account list, the "As of" line and the refresh button of a portfolio page */
export function checkPage(doc: Document, onPositions: boolean): Finding[] {
  const out: Finding[] = [];
  const need = ['.acct-selector__group', '.acct-selector__group-name', '.acct-selector__acct-wrapper', '.acct-selector__acct-num', '.acct-selector__acct-name', '.acct-selector__balance-wrapper'];
  const missing = need.filter((s) => !doc.querySelector(s));
  if (missing.length) out.push({ id: 'sidebar', level: 'error', problem: `not found: ${missing.join(', ')}` });
  if (!/As of [A-Z][a-z]{2}-\d{2}-\d{4}[^\n]{0,20}?(a\.m\.|p\.m\.) ET/.test(doc.body?.innerText ?? doc.body?.textContent ?? '')) out.push({ id: 'asOf', level: 'warning', problem: 'no "As of Mon-DD-YYYY h:mm a.m./p.m. ET" line' });
  if (onPositions) {
    const refresh = Array.from(doc.querySelectorAll('button')).some((b) => /^refresh positions$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()));
    if (!refresh) out.push({ id: 'refresh', level: 'warning', problem: 'no "Refresh Positions" button (👀 Watch cannot refresh)' });
  }
  return out;
}

/** a BalanceHistory answer */
export function checkBalanceHistory(json: unknown): Finding[] {
  const list = (json as { balHistoryDetail?: { balances?: unknown } } | null)?.balHistoryDetail?.balances;
  if (!Array.isArray(list)) return [{ id: 'balanceHistory', level: 'error', problem: 'no balHistoryDetail.balances list in the answer' }];
  const bad = list.filter((b) => typeof (b as { value?: unknown })?.value !== 'number' || !/^\d{2}\/\d{2}\/\d{4}$/.test(String((b as { date?: unknown })?.date)));
  return bad.length ? [{ id: 'balanceHistory', level: 'error', problem: `${bad.length} of ${list.length} points are not { value: number, date: MM/DD/YYYY }` }] : [];
}

/** the transactions answer: every payment row (category DV) carries the day it posted (dateDetail.postedDate) */
export function checkTransactions(json: unknown): Finding[] {
  const list = (json as { data?: { transactions?: unknown } } | null)?.data?.transactions;
  if (!Array.isArray(list)) return [];
  const pays = list.filter((t) => (t as { catDetail?: { txnCatCode?: unknown } })?.catDetail?.txnCatCode === 'DV');
  const bad = pays.filter((t) => !(Number((t as { dateDetail?: { postedDate?: unknown } })?.dateDetail?.postedDate) > 0));
  return bad.length ? [{ id: 'transactions.posted', level: 'error', problem: `${bad.length} of ${pays.length} payments have no dateDetail.postedDate: they are dated by their "as of" day, not the day Fidelity lists them on` }] : [];
}

/** the checks whose error means the rows cannot be trusted: nothing of such a read is stored or written */
const FATAL_CHECKS = ['grid.api', 'grid.rowTypes', 'grid.fields', 'grid.percents'];

/** false when a read has an error of a check in FATAL_CHECKS (a renamed field would blank the stored copy); warnings and the other checks never stop a store */
export const shouldStore = (findings: readonly Finding[]): boolean => !findings.some((f) => f.level === 'error' && FATAL_CHECKS.indexOf(f.id) >= 0);

/** the places of the grid rows the page reader left out as ag-grid's own objects (inject.ts `left`): one warning for
 * ⚙️, so a field that goes missing that way is seen; nothing when none was left out */
export function leftOutFindings(left: unknown): Finding[] {
  const names = Array.isArray(left) ? left.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  return names.length ? [{ id: 'grid.api', level: 'warning', problem: `left out of the rows as the grid's own objects, not data: ${names.join(', ')}` }] : [];
}

/** a stored report for the viewer and the panel */
export interface Report { at: string; checked: string[]; findings: Finding[] }

/** "id: problem (fix in file, file)" lines for people */
export function describe(f: Finding): string {
  const c = clause(f.id);
  return `${f.level === 'error' ? '✗' : '!'} ${f.id}: ${f.problem} (fix in ${c ? c.usedIn.join(', ') : '?'})`;
}

/**
 * what a notice says about a broken read: the problems of every check that has an error, the errors first, then the
 * warnings of the same checks (a missing row kind next to "a new row kind: X" names the rename)
 */
export function brokenProblems(findings: readonly Finding[]): string[] {
  const ids = new Set(findings.filter((f) => f.level === 'error').map((f) => f.id));
  const of = (level: Finding['level']) => findings.filter((f) => f.level === level && ids.has(f.id)).map((f) => f.problem);
  return Array.from(new Set(of('error').concat(of('warning'))));
}

/** the newest report wins per check, so a page that only checks the sidebar keeps the grid's last result */
/** the findings of the given checks only (a read judges what it checked, not what an earlier page left) */
export const findingsOf = (findings: readonly Finding[], ids: readonly string[]): Finding[] => findings.filter((f) => ids.indexOf(f.id) >= 0);

export function mergeReport(prev: Report | null, next: Report): Report {
  if (!prev) return next;
  const findings = prev.findings.filter((f) => next.checked.indexOf(f.id) < 0).concat(next.findings);
  return { at: next.at, checked: Array.from(new Set(prev.checked.concat(next.checked))), findings };
}

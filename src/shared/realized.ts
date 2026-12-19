/// <reference lib="esnext" />
// The positions closed in a tax year and their lots (plan closed-positions, owner 2026-12-18: "Closed positions" and
// "Realized gains"). Fidelity's Positions page has a Closed positions view: its page POSTs closedpositions (JSON, one row
// per closed position and per account total, the realized short and long term gain of each) and closedlots (an HTML
// fragment, the lots of one position). The userscript sends the same two read POSTs with the page's own context
// (userscript/realized-sync.ts), keeps the result under REALIZED_KEY and writes the tabs fidelity_closed_positions and
// fidelity_closed_lots; the viewer reads them back. Facts seen live 2026-12-18 (step 0 of the plan, no values copied):
// both POSTs answer 403 without the page's x-csrf-token header; a lots fragment of one page names itself as next and
// last page; the zero gain reads $0.00, a loss -$1.00; disallowedLoss (wash sale) is positive and not part of the total.
// Framework-free, pure
import { isoDate } from './parse';
import { addDays } from './dates';
import { taxSummaryDue, taxYearsToRead } from './tax-summary';
import { anyCellsOf, rowsOf } from './html-cells';
import type { Finding } from './contract';
import type { ClosedLotRow, ClosedPositionRow } from './sheets/tabs';

export const CLOSED_POSITIONS_URL = '/ftgw/digital/positions/poswebex/api/closedpositions';
export const CLOSED_LOTS_URL = '/ftgw/digital/positions/poswebex/api/closedlots';
export const LOTS_PAGE_SIZE = 500; // the page's own "Show all"
export const LOTS_PAGES_MAX = 20; // per position
export const LOT_POSTS_PER_RUN = 40; // lots requests of one run, the rest waits for the next run
export const LOT_GAP_MS = 250;

export type Term = 'short' | 'long';
/** the opaque values Fidelity's page sends with its own requests: memory only, never stored or logged */
export interface PageContext { pico: string; externalCustId: string; csrf: string }
const filled = (v: unknown): boolean => typeof v === 'string' && v !== '';
/** all three values are non-empty strings */
export const contextReady = (ctx: PageContext | null): ctx is PageContext => !!ctx && filled(ctx.pico) && filled(ctx.externalCustId) && filled(ctx.csrf);
/** the one header the two POSTs need: { 'x-csrf-token': ctx.csrf }; the token is never part of a body */
export const contextHeaders = (ctx: PageContext): Record<string, string> => ({ 'x-csrf-token': ctx.csrf });

export interface RealizedLot { acquired: string; sold: string; quantity: number; cost: number; proceeds: number; gain: number; term: Term } // ISO dates, dollars
export interface RealizedPosition {
  symbol: string; description: string; cusip: string;
  cost: number | null; proceeds: number | null; shortTerm: number | null; longTerm: number | null; total: number | null;
  noLots?: true; // Fidelity says the row has no lots (meta.isEligibleForLots === false)
  lots?: RealizedLot[]; // absent until read
  lotsPrint?: string; // positionPrint at the time the lots were last asked for (read or refused)
}
export interface RealizedAccount { shortTerm: number | null; longTerm: number | null; total: number | null; washShort: number | null; washLong: number | null; positions: RealizedPosition[] }
export interface RealizedStore { version: 1; at: string; years: Record<string, Record<string, RealizedAccount>> } // year -> account number

// ---- request bodies, as the page sends them

/** one tax year of every account of the login, protected ones too */
export function closedPositionsRequest(accounts: readonly string[], year: number, ctx: PageContext): Record<string, unknown> {
  return { accts: accounts.slice(), dateType: 'TAX_YEAR', taxYear: String(year), externalCustId: ctx.externalCustId, pico: ctx.pico, settings: { filter: '', isUnadjusted: true }, ineligibleAccounts: [] };
}

/** one page of the lots of one position: the whole year, up to today for the current year */
export function closedLotsRequest(account: string, cusip: string, year: number, today: string, page: number, ctx: PageContext): Record<string, unknown> {
  const endDate = today.slice(0, 4) === String(year) ? today : `${year}-12-31`;
  return { acctNum: account, cusip, startDate: `${year}-01-01`, endDate, isUnadjusted: true, pageNum: page, pageSize: LOTS_PAGE_SIZE, pico: ctx.pico, toggles: {} };
}

// ---- closedpositions

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const str = (x: unknown): string => (typeof x === 'string' ? x : '');
const near = (a: number | null, b: number | null): boolean => Math.abs((a ?? 0) - (b ?? 0)) < 0.005;
const KNOWN_ROWS = ['POSITION', 'ACCOUNT_TOTAL', 'NO_CLOSED_POSITIONS', 'SPACER', 'GRAND_TOTAL'];

export function parseClosedPositions(raw: unknown, asked: readonly string[]): { accounts: Record<string, RealizedAccount>; problems: Finding[] } {
  const problems: Finding[] = [];
  if (!isObj(raw) || !Array.isArray(raw.rowData)) {
    return { accounts: {}, problems: [{ id: 'closed-positions-shape', level: 'error', problem: 'no rowData list in the closed positions answer' }] };
  }
  let badMoney = 0;
  // a { val } cell: a finite number, or null for an empty cell; anything else is null and counted
  const money = (cell: unknown): number | null => {
    if (!isObj(cell)) return null;
    const v = cell.val;
    if (v === '' || v === null || v === undefined) return null;
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    badMoney += 1;
    return null;
  };
  const totals: Record<string, Record<string, unknown>> = {}; // the ACCOUNT_TOTAL row of each account
  const positions: Record<string, RealizedPosition[]> = {};
  const seen: string[] = [];
  const unknown: string[] = [];
  (raw.rowData as unknown[]).forEach((r) => {
    if (!isObj(r)) return;
    const type = str(r.rowType);
    if (KNOWN_ROWS.indexOf(type) < 0) {
      if (unknown.indexOf(type) < 0) unknown.push(type);
      return;
    }
    if (type === 'SPACER' || type === 'GRAND_TOTAL') return;
    const account = str(r.actNum);
    if (asked.indexOf(account) < 0) return;
    if (seen.indexOf(account) < 0) seen.push(account);
    const list = positions[account] = positions[account] ?? [];
    if (type === 'ACCOUNT_TOTAL') totals[account] = r;
    if (type !== 'POSITION') return;
    const sym = isObj(r.sym) ? r.sym : {};
    const p: RealizedPosition = {
      symbol: str(sym.name), description: str(sym.desc), cusip: str(sym.cusip),
      cost: money(r.cstBasCloPos), proceeds: money(r.proceedsAmt), shortTerm: money(r.stGL), longTerm: money(r.ltGL), total: money(r.totGLCloPos),
    };
    if (isObj(r.meta) && r.meta.isEligibleForLots === false) p.noLots = true;
    list.push(p);
  });
  unknown.forEach((t) => problems.push({ id: 'closed-positions-shape', level: 'warning', problem: `a new closed positions row kind: ${t || 'none'}` }));

  const groups = isObj(raw.actGroupData) ? raw.actGroupData : {};
  asked.forEach((a) => { if (isObj(groups[a]) && seen.indexOf(a) < 0) seen.push(a); });
  // the raw disallowed loss of a term: shown apart, never added to a gain
  const wash = (cell: unknown): number | null => {
    const d = isObj(cell) && isObj(cell.detail) && isObj(cell.detail.disallowedLoss) ? cell.detail.disallowedLoss.val : null;
    return typeof d === 'number' && Number.isFinite(d) && d !== 0 ? d : null;
  };
  const accounts: Record<string, RealizedAccount> = {};
  let offSum = 0;
  seen.forEach((account) => {
    const g = groups[account];
    const from = isObj(g) ? g : totals[account];
    const list = positions[account] ?? [];
    const acct: RealizedAccount = {
      shortTerm: from ? money(from.stGL) : null, longTerm: from ? money(from.ltGL) : null, total: from ? money(from.totGLCloPos) : null,
      washShort: isObj(g) ? wash(g.stGL) : null, washLong: isObj(g) ? wash(g.ltGL) : null,
      positions: list,
    };
    const sum = (k: 'shortTerm' | 'longTerm'): number => list.reduce((s, p) => s + (p[k] ?? 0), 0);
    if (!near(sum('shortTerm'), acct.shortTerm) || !near(sum('longTerm'), acct.longTerm)) offSum += 1;
    accounts[account] = acct;
  });
  if (badMoney) problems.push({ id: 'closed-positions-money', level: 'warning', problem: `${badMoney} money cells of the closed positions are not numbers` });
  if (offSum) problems.push({ id: 'closed-account-sum', level: 'warning', problem: `the closed positions of ${offSum} account(s) do not add up to the account's short or long term gain` });
  return { accounts, problems };
}

// ---- closedlots

/** true for '', '-', '--' and the unicode dashes: the cell Fidelity leaves empty */
export const isDash = (text: string): boolean => /^[-\u2012\u2013\u2014\u2015\u2212]*$/.test(text.trim());

/** '$1,234.56' -> 1234.56; '+$0.34' -> 0.34; '-$0.34', '\u2212$0.34', '($0.34)' -> -0.34; a dash, '' or anything unreadable -> null */
export function lotMoney(text: string): number | null {
  const t = text.trim();
  if (isDash(t)) return null;
  const neg = /^\(.*\)$/.test(t) || /^[-\u2212\u2013]/.test(t);
  const digits = t.replace(/[$,\s()+\-\u2212\u2013]/g, '');
  if (!/^\d+(\.\d+)?$/.test(digits)) return null;
  const n = Number(digits);
  return neg && n !== 0 ? -n : n;
}

// the content of <meta name="..."> as a positive whole number
function metaPage(html: string, name: string): number | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (let i = 0; i < tags.length; i++) {
    const tag = tags[i]!;
    const n = /\bname\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (n !== name) continue;
    const c = (/\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? '').trim();
    return /^\d+$/.test(c) && Number(c) > 0 ? Number(c) : null;
  }
  return null;
}

type LotCol = 'acquired' | 'sold' | 'quantity' | 'cost' | 'proceeds' | 'short' | 'long';
const LOT_COLS: LotCol[] = ['acquired', 'sold', 'quantity', 'cost', 'proceeds', 'short', 'long'];
// header words -> column, the first rule a header contains wins (the "per share" columns are not read)
const HEADER_RULES: Array<[string, LotCol | null]> = [['cost basis per share', null], ['proceeds per share', null], ['acquired', 'acquired'], ['sold', 'sold'], ['quantity', 'quantity'], ['cost', 'cost'], ['proceeds', 'proceeds'], ['short', 'short'], ['long', 'long']];
// Fidelity's nine columns in order, when the fragment has no header row
const FIXED: Record<LotCol, number> = { acquired: 0, sold: 1, quantity: 2, cost: 3, proceeds: 5, short: 7, long: 8 };
const HEADER_CLASS = 'posweb-lots-table-row-header';
const ROW_CLASS = 'posweb-lots-table-row';

export function parseClosedLots(html: string): { lots: RealizedLot[]; nextPage: number | null; lastPage: number | null; problems: Finding[] } {
  const nextPage = metaPage(html, 'nextPage');
  const lastPage = metaPage(html, 'lastPage');
  const rows = rowsOf(html);
  const header = rows.find((r) => r.cls.indexOf(HEADER_CLASS) >= 0);
  const data = rows.filter((r) => r.cls.indexOf(ROW_CLASS) >= 0);
  const fail = (problem: string) => ({ lots: [], nextPage, lastPage, problems: [{ id: 'closed-lots-shape', level: 'error' as const, problem }] });
  let at: Record<LotCol, number> = FIXED;
  let width = 9;
  if (header) {
    const found: Partial<Record<LotCol, number>> = {};
    anyCellsOf(header.html).forEach((h, i) => {
      const low = h.toLowerCase();
      const rule = HEADER_RULES.find((r) => low.indexOf(r[0]) >= 0);
      if (rule && rule[1] && found[rule[1]] === undefined) found[rule[1]] = i;
    });
    const missing = LOT_COLS.filter((c) => found[c] === undefined);
    if (missing.length) return fail(`the closed lots table has no ${missing.join(', ')} column`);
    at = found as Record<LotCol, number>;
    width = 0;
  }
  const lots: RealizedLot[] = [];
  let bad = 0;
  data.forEach((r) => {
    const c = anyCellsOf(r.html);
    if (width && c.length !== width) { bad += 1; return; }
    const cell = (k: LotCol): string => c[at[k]] ?? '';
    const acquired = isoDate(cell('acquired'));
    const sold = isoDate(cell('sold'));
    const q = cell('quantity').replace(/,/g, '');
    const quantity = q === '' ? NaN : Number(q);
    const cost = lotMoney(cell('cost'));
    const proceeds = lotMoney(cell('proceeds'));
    const short = lotMoney(cell('short'));
    const long = lotMoney(cell('long'));
    const oneTerm = (short !== null && long === null && isDash(cell('long'))) || (long !== null && short === null && isDash(cell('short')));
    if (!acquired || !sold || !Number.isFinite(quantity) || cost === null || proceeds === null || !oneTerm) { bad += 1; return; }
    lots.push({ acquired, sold, quantity, cost, proceeds, gain: (short ?? long)!, term: short !== null ? 'short' : 'long' });
  });
  if (bad) return fail(`${bad} of ${data.length} closed lots rows are not readable`);
  return { lots, nextPage, lastPage, problems: [] };
}

// ---- the store

export const positionKey = (p: RealizedPosition): string => p.cusip || p.symbol;
const printOf = (v: number | null): string => (v === null ? '' : String(v));
export const positionPrint = (p: RealizedPosition): string => `${printOf(p.cost)}|${printOf(p.proceeds)}|${printOf(p.shortTerm)}|${printOf(p.longTerm)}`;

/** the lots add up to the position: cost, proceeds, short gain, long gain, each to the cent (null as 0) */
export function lotsMatch(p: RealizedPosition, lots: readonly RealizedLot[]): boolean {
  if (!lots.length) return false;
  const sum = (f: (l: RealizedLot) => number): number => lots.reduce((s, l) => s + f(l), 0);
  return near(sum((l) => l.cost), p.cost) && near(sum((l) => l.proceeds), p.proceeds)
    && near(sum((l) => (l.term === 'short' ? l.gain : 0)), p.shortTerm) && near(sum((l) => (l.term === 'long' ? l.gain : 0)), p.longTerm);
}

/** a year of `accounts` put into the store: the accounts given replace theirs, the others stay; a position found again (same positionKey) carries over its stored lots and lotsPrint, whatever its new numbers */
export function mergeRealized(prev: RealizedStore | null, year: string, accounts: Record<string, RealizedAccount>, at: string): RealizedStore {
  const years: Record<string, Record<string, RealizedAccount>> = { ...(prev?.years ?? {}) };
  const old = years[year] ?? {};
  const next: Record<string, RealizedAccount> = { ...old };
  Object.keys(accounts).forEach((account) => {
    const a = accounts[account]!;
    const before = old[account]?.positions ?? [];
    next[account] = {
      ...a,
      positions: a.positions.map((p) => {
        const was = before.find((b) => positionKey(b) === positionKey(p));
        const out: RealizedPosition = { ...p };
        if (was && was.lots) out.lots = was.lots;
        if (was && was.lotsPrint !== undefined) out.lotsPrint = was.lotsPrint;
        return out;
      }),
    };
  });
  years[year] = next;
  return { version: 1, at, years };
}

/** the positions of a year whose lots must be asked for: not noLots, a cusip present, lotsPrint !== positionPrint */
export function lotsToRead(store: RealizedStore, year: string, mine: readonly string[]): Array<{ account: string; cusip: string }> {
  const out: Array<{ account: string; cusip: string }> = [];
  const accounts = store.years[year] ?? {};
  mine.forEach((account) => (accounts[account]?.positions ?? []).forEach((p) => {
    if (!p.noLots && p.cusip && p.lotsPrint !== positionPrint(p)) out.push({ account, cusip: p.cusip });
  }));
  return out;
}

/** the lots of one position put into the store with lotsPrint = its print now */
export function withLots(store: RealizedStore, year: string, account: string, cusip: string, lots: RealizedLot[]): RealizedStore {
  const acct = store.years[year]?.[account];
  if (!acct) return store;
  const positions = acct.positions.map((p) => (p.cusip === cusip ? { ...p, lots, lotsPrint: positionPrint(p) } : p));
  return { ...store, years: { ...store.years, [year]: { ...store.years[year], [account]: { ...acct, positions } } } };
}

/** the current year always; the previous one when it is not stored yet or in the filing season (taxYearsToRead) */
export function realizedYearsToRead(today: string, have: readonly string[]): number[] {
  const year = Number(today.slice(0, 4));
  const prev = year - 1;
  return have.indexOf(String(prev)) < 0 || taxYearsToRead(today).indexOf(prev) >= 0 ? [prev, year] : [year];
}

// lots left for the next run come at most this often
const REALIZED_PENDING_MS = 5 * 60_000;
/** times in ms, null = never: the tax summary's rule, or lots still to read and 5 minutes since the last read */
export function realizedDue(lastRead: number | null, lastGridRead: number | null, pending: boolean, now: number): boolean {
  return taxSummaryDue(lastRead, lastGridRead, now) || (pending && (lastRead === null || now - lastRead >= REALIZED_PENDING_MS));
}

/** the stored copy, checked: version 1, `at` a string, `years` an object, each account's positions an array; anything else null */
export function parseRealizedStore(json: string | null): RealizedStore | null {
  try {
    const s = (json === null ? null : JSON.parse(json)) as Partial<RealizedStore> | null;
    if (!isObj(s) || s.version !== 1 || typeof s.at !== 'string' || !isObj(s.years)) return null;
    const years = s.years as Record<string, unknown>;
    const ok = Object.keys(years).every((y) => {
      const accounts = years[y];
      return isObj(accounts) && Object.keys(accounts).every((a) => isObj(accounts[a]) && Array.isArray((accounts[a] as Record<string, unknown>).positions));
    });
    return ok ? (s as RealizedStore) : null;
  } catch {
    return null;
  }
}

/** equal years, whatever `at`: nothing to store again */
export function sameRealized(a: RealizedStore | null, b: RealizedStore | null): boolean {
  if (!a || !b) return a === b;
  return JSON.stringify(a.years) === JSON.stringify(b.years);
}

/** long-term by the dates alone (IRS: the holding starts the day after the purchase, long from the same date a year later); null when a date is missing */
export function longByDates(acquired: string, sold: string): boolean | null {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(acquired) || !iso.test(sold)) return null;
  const start = addDays(acquired, 1);
  const next = Number(start.slice(0, 4)) + 1;
  const from = start.slice(5) === '02-29' ? `${next}-03-01` : `${next}${start.slice(4)}`;
  return sold >= from;
}

// ---- the two sheet tabs

const sortedKeys = (o: object): string[] => Object.keys(o).sort();

/** years ascending, accounts sorted, per account its positions in order then ONE account_total row */
export function realizedPositionRows(store: RealizedStore): ClosedPositionRow[] {
  const out: ClosedPositionRow[] = [];
  sortedKeys(store.years).forEach((year) => {
    const accounts = store.years[year]!;
    sortedKeys(accounts).forEach((account) => {
      const a = accounts[account]!;
      a.positions.forEach((p) => out.push({
        year, account, rowKind: 'position', symbol: p.symbol, description: p.description, cusip: p.cusip,
        cost: p.cost, proceeds: p.proceeds, shortTerm: p.shortTerm, longTerm: p.longTerm, total: p.total, washShort: null, washLong: null, lotsEligible: !p.noLots,
      }));
      out.push({
        year, account, rowKind: 'account_total', symbol: '', description: '', cusip: '',
        cost: null, proceeds: null, shortTerm: a.shortTerm, longTerm: a.longTerm, total: a.total, washShort: a.washShort, washLong: a.washLong, lotsEligible: true,
      });
    });
  });
  return out;
}

/** the same order as realizedPositionRows, the lots of each position in stored order */
export function realizedLotRows(store: RealizedStore): ClosedLotRow[] {
  const out: ClosedLotRow[] = [];
  sortedKeys(store.years).forEach((year) => {
    const accounts = store.years[year]!;
    sortedKeys(accounts).forEach((account) => accounts[account]!.positions.forEach((p) => (p.lots ?? []).forEach((l) => out.push({
      year, account, cusip: p.cusip, symbol: p.symbol, acquired: l.acquired, sold: l.sold, quantity: l.quantity, cost: l.cost, proceeds: l.proceeds, gain: l.gain, term: l.term,
    }))));
  });
  return out;
}

const orNull = (v: number | null | undefined): number | null => (typeof v === 'number' ? v : null);

/** the store back from the two tabs: lots attach by year, account and cusip (symbol when none) */
export function realizedFromRows(positions: readonly ClosedPositionRow[], lots: readonly ClosedLotRow[], at: string): RealizedStore {
  const years: Record<string, Record<string, RealizedAccount>> = {};
  const accountOf = (year: string, account: string): RealizedAccount => {
    const y = years[year] = years[year] ?? {};
    return y[account] = y[account] ?? { shortTerm: null, longTerm: null, total: null, washShort: null, washLong: null, positions: [] };
  };
  positions.forEach((r) => {
    const a = accountOf(r.year, r.account);
    if (r.rowKind === 'account_total') {
      a.shortTerm = orNull(r.shortTerm); a.longTerm = orNull(r.longTerm); a.total = orNull(r.total);
      a.washShort = orNull(r.washShort); a.washLong = orNull(r.washLong);
      return;
    }
    const p: RealizedPosition = {
      symbol: r.symbol, description: r.description, cusip: r.cusip,
      cost: orNull(r.cost), proceeds: orNull(r.proceeds), shortTerm: orNull(r.shortTerm), longTerm: orNull(r.longTerm), total: orNull(r.total),
    };
    if (r.lotsEligible === false) p.noLots = true;
    a.positions.push(p);
  });
  lots.forEach((l) => {
    const p = years[l.year]?.[l.account]?.positions.find((x) => positionKey(x) === (l.cusip || l.symbol));
    if (!p) return;
    (p.lots = p.lots ?? []).push({ acquired: l.acquired, sold: l.sold, quantity: l.quantity, cost: l.cost, proceeds: l.proceeds, gain: l.gain, term: l.term });
  });
  Object.keys(years).forEach((y) => Object.keys(years[y]!).forEach((a) => years[y]![a]!.positions.forEach((p) => {
    if (p.lots) p.lotsPrint = positionPrint(p);
  })));
  return { version: 1, at, years };
}

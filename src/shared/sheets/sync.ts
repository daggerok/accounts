/// <reference lib="esnext" />
// One way data flow (owner 2026-11-24: "my app initiate action, refresh or we start watch, when data changes it should
// come into google sheets db, when we have new data in google sheets db, my app should be updated"): only the Fidelity
// tab writes the fidelity_* tabs (with its GM_xmlhttpRequest fetch), then it signals which data sets changed and the
// viewer reads only those back. Three sets, as Fidelity changes them apart (owner: "and summary, and positions, and
// even transactions"): summary = fidelity_accounts + fidelity_balances_daily, positions = fidelity_positions (the wide
// fidelity_positions_all is no longer written, owner 2026-12-08: "if we are no using it why we writing it?"),
// transactions = fidelity_transactions + fidelity_transactions_synced.
// betas = fidelity_betas (shared/beta.ts, a daily run of their own), ranges = fidelity_price_ranges (shared/price-ranges.ts,
// a daily run of their own), performance = fidelity_performance, taxes = fidelity_tax_summary (shared/tax-summary.ts),
// closes = fidelity_price_closes (shared/closes.ts, a daily run of its own, plan personal-perf-columns PR 2),
// realized = fidelity_closed_positions + fidelity_closed_lots (shared/realized.ts, plan closed-positions),
// payouts = fidelity_dividend_history (shared/dividend-history.ts).
// Accounts, positions, transactions, betas and ranges are the state now (rewritten), balances_daily is history (upsert by date|account)
import { perfFromRows, perfRows, type PerfRow } from '../performance';
import { taxSummaryFromRows, taxSummaryRows, type TaxSummaryRow } from '../tax-summary';
import type { Betas } from '../beta';
import { barsOf, cleanSeries, packCloses, type ClosesStore, type SymbolCloses } from '../closes';
import { fromCells, toCells, type DividendHistory, type DividendStore } from '../dividend-history';
import { realizedLotRows, realizedPositionRows, type RealizedStore } from '../realized';
import { cleanEntry, type SymbolCandles } from '../price-candles';
import { cleanRanges, type SymbolRanges } from '../price-ranges';
import { DATASET_VERSION, parseDataset, type Account, type Dataset } from '../model';
import { nyDay } from '../dates';
import type { Txn, TxnStore } from '../transactions';
import type { AdpBalance, AdpStore, AdpTxn } from '../adp/mykplan';
import { deductionRows, sheetStatements, type PayStatement, type PayYear, type W2, type WorkforceDeductionRow, type WorkforceStore } from '../adp/workforce';
import { statusOf, type ChunkPrint, type SheetsClient } from './client';
import type { Cell, TabSpec } from './tabs';
import { planUpsert } from './upsert-rows';
import { sheetFields } from '../position-fields';
import { ACCOUNTS, ADP_BALANCES, ADP_DAILY, ADP_TRANSACTIONS, BALANCES, BETAS, CLOSED_LOTS, CLOSED_POSITIONS, PERFORMANCE, POSITIONS, PRICE_CANDLES, PRICE_CLOSES, DIVIDEND_HISTORY, type DividendHistoryRow, PRICE_RANGES, RANGE_COLUMNS, TAX_SUMMARY, TRANSACTIONS, TXN_SYNCED, UPDATES, WORKFORCE_DEDUCTIONS, WORKFORCE_PAY, WORKFORCE_STATEMENTS, WORKFORCE_W2, type BalanceRow, type BetaRow, type ClosedLotRow, type ClosedPositionRow, type PositionRow, type PriceCandleRow, type PriceCloseRow, type PriceRangeRow, type TxnSyncedRow, type UpdateRow } from './tabs';

// adp: the ADP 401k history, written from a mykplan tab (owner 2026-11-30); taxes: Fidelity's Tax Info YTD summary
// (owner 2026-12-03; `tax` is the name of the qualified marks' read time, here.ts); workforce: the ADP pay statements
// and W-2 list, written from a Workforce tab (owner 2026-12-05); ranges: the price ranges of held funds from Fidelity's
// price history (owner 2026-12-06); closes: the daily closes of every ticker of the transactions (2026-12-14); realized:
// the closed positions of a tax year and their lots (2026-12-18); payouts: the dividend history of the tickers (2026-12-27), the last set, so the rows of fidelity_updates before it
// never move
export type DataSet = 'summary' | 'positions' | 'transactions' | 'betas' | 'ranges' | 'adp' | 'performance' | 'taxes' | 'workforce' | 'closes' | 'realized' | 'payouts';
export const DATA_SETS: readonly DataSet[] = ['summary', 'positions', 'transactions', 'betas', 'ranges', 'adp', 'performance', 'taxes', 'workforce', 'closes', 'realized', 'payouts'];
/** what the script holds for the sets: the Fidelity copy, its transactions, the ADP history and the ADP pay */
export interface SetData { ds: Dataset | null; store: TxnStore | null; adp?: AdpStore | null; workforce?: WorkforceStore | null; closes?: ClosesStore | null; realized?: RealizedStore | null; payouts?: DividendStore | null }
/** the tabs each set writes: a set whose tab is gone from the spreadsheet is written again whatever its print says */
export const SET_TABS: Record<DataSet, string[]> = {
  summary: [ACCOUNTS.name, BALANCES.name],
  positions: [POSITIONS.name],
  transactions: [TRANSACTIONS.name, TXN_SYNCED.name],
  betas: [BETAS.name],
  ranges: [PRICE_RANGES.name, PRICE_CANDLES.name],
  adp: [ADP_TRANSACTIONS.name, ADP_BALANCES.name, ADP_DAILY.name],
  performance: [PERFORMANCE.name],
  taxes: [TAX_SUMMARY.name],
  workforce: [WORKFORCE_PAY.name, WORKFORCE_W2.name, WORKFORCE_STATEMENTS.name, WORKFORCE_DEDUCTIONS.name],
  closes: [PRICE_CLOSES.name],
  realized: [CLOSED_POSITIONS.name, CLOSED_LOTS.name],
  payouts: [DIVIDEND_HISTORY.name],
};

/** the signal the Fidelity tab leaves after a write: when, and which sets the sheet has new */
export interface SheetsSignal { at: number; sets: DataSet[] }
export function parseSignal(raw: unknown): SheetsSignal | null {
  try {
    const s = (typeof raw === 'string' ? JSON.parse(raw) : raw) as SheetsSignal | null;
    if (!s || typeof s.at !== 'number' || !Array.isArray(s.sets)) return null;
    const sets = DATA_SETS.filter((d) => s.sets.includes(d));
    return sets.length ? { at: s.at, sets } : null;
  } catch {
    return null;
  }
}

/** the day the numbers belong to: the page's "As of Nov-23-2026 ..." when there, else the New York day of the read */
export function dayOf(ds: Dataset): string {
  const m = /([A-Z][a-z]{2})-(\d{2})-(\d{4})/.exec(ds.asOf ?? '');
  const months = 'JanFebMarAprMayJunJulAugSepOctNovDec';
  if (m && months.indexOf(m[1]!) >= 0) return `${m[3]}-${String(months.indexOf(m[1]!) / 3 + 1).padStart(2, '0')}-${m[2]}`;
  return nyDay(new Date(ds.builtAt));
}

// each position with its own read time (review FT4): positions kept from an earlier read are not stamped with this one
export const positionRows = (ds: Dataset): PositionRow[] => ds.positions.map((p) => ({ ...p, fields: sheetFields(p.fields), asOf: p.asOf ?? ds.builtAt }));

// every day of BalanceHistory (value only) plus today's row of each account this read listed, with its gains, cost basis
// and cash. An account kept from an earlier read (another login) gets no row for today; one listed with its positions not
// read (one account chosen on the site) gets the balance and today's gain only, the rest would be old numbers
export const balanceRows = (ds: Dataset): BalanceRow[] => {
  const names = new Map(ds.accounts.map((a) => [a.number, a.name]));
  const rows: BalanceRow[] = [];
  Object.keys(ds.history ?? {}).forEach((acct) => (ds.history![acct] ?? []).forEach((p) => rows.push({ date: p.date, account: acct, name: names.get(acct) ?? acct, balance: p.value })));
  // no row for a Saturday or a Sunday: the markets were shut, the numbers are Friday's
  const day = dayOf(ds);
  const dow = new Date(`${day}T00:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) return rows;
  const unread = new Set(ds.positions.filter((p) => p.asOf && p.asOf !== ds.builtAt).map((p) => p.account));
  ds.accounts.filter((a) => a.asOf === ds.builtAt).forEach((a) => {
    const read = unread.has(a.number) ? {} : { totalGl: a.totalGl, costBasis: a.costBasis, cash: a.cash };
    rows.push({ date: day, account: a.number, name: a.name, balance: a.balance, todayGl: a.todayGl, ...read });
  });
  return rows;
};

// a stored row keeps the fields a new row of the same day does not have (a history value never wipes today's gains)
export const keepFilled = (stored: BalanceRow, incoming: BalanceRow): BalanceRow => {
  const out: BalanceRow = { ...stored };
  (Object.keys(incoming) as Array<keyof BalanceRow>).forEach((k) => { if (incoming[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = incoming[k]; });
  return out;
};

type Log = (line: string) => void;
const byDate = (x: BalanceRow, y: BalanceRow): number => (x.date === y.date ? (x.account < y.account ? -1 : 1) : x.date < y.date ? -1 : 1);

/**
 * summary: the accounts now and the daily balances (history days plus today's row of each account). The balances are
 * edited by rows (review PERF6, upsert-rows.ts planUpsert): a changed row in place, new days under the last row, in one
 * or two requests; the whole tab is merged and written again only when a new row sorts before the last stored one (a
 * backfill of history, a new account on a stored day) or the stored rows are out of order
 */
export async function pushSummary(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.accounts.length) return;
  const a = await client.writeAll(ACCOUNTS, ds.accounts);
  log(`${ACCOUNTS.name}: ${a.written} rows`);
  const rows = balanceRows(ds);
  const tab = await client.ensureTab(BALANCES);
  const { rows: stored, last } = await client.readRowsAt(BALANCES);
  const plan = planUpsert(BALANCES, stored, last, rows, keepFilled, byDate);
  if (!plan) {
    const b = await client.upsertById(BALANCES, rows, { merge: keepFilled, sort: byDate });
    log(`${BALANCES.name}: ${b.inserted} new, ${b.updated} updated, ${b.total} rows (written whole)`);
    return;
  }
  if (plan.updates.length || plan.appends.length) await client.writeRowEdits(BALANCES, tab, { updates: plan.updates, clears: [], appendAt: plan.appendAt, appends: plan.appends });
  log(`${BALANCES.name}: ${plan.inserted} new, ${plan.updated} updated (${plan.updates.length} changed), ${plan.total} rows`);
}

/** positions: the common columns with every field in JSON */
export async function pushPositions(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.positions.length) return;
  const p = await client.writeAll(POSITIONS, positionRows(ds));
  log(`${POSITIONS.name}: ${p.written} rows`);
}

export const syncedRows = (store: TxnStore): TxnSyncedRow[] => Object.keys(store.synced).sort().map((account) => ({ account, synced: store.synced[account]!, at: store.at }));

/**
 * transactions: every row, and how far each account was read. fidelity_transactions grows by about 18k rows a year and
 * is written in parts: with `chunks` (the prints of its last successful write to this spreadsheet) only the parts from
 * the first changed one on are sent (client.writeAll); the prints of this write come back for the caller to keep
 */
export async function pushTransactions(client: SheetsClient, store: TxnStore, log: Log, chunks: ChunkPrint[] = []): Promise<ChunkPrint[]> {
  const r = await client.writeAll(TRANSACTIONS, store.rows, chunks);
  log(`${TRANSACTIONS.name}: ${r.written} rows`);
  const s = await client.writeAll(TXN_SYNCED, syncedRows(store));
  log(`${TXN_SYNCED.name}: ${s.written} rows`);
  return r.chunks ?? [];
}

/** adp: every row of the ADP 401k history, the month-end balances and the daily balances */
export async function pushAdp(client: SheetsClient, adp: AdpStore, log: Log): Promise<void> {
  const r = await client.writeAll(ADP_TRANSACTIONS, adp.rows);
  log(`${ADP_TRANSACTIONS.name}: ${r.written} rows`);
  const b = await client.writeAll(ADP_BALANCES, adp.balances ?? []);
  log(`${ADP_BALANCES.name}: ${b.written} rows`);
  const d = await client.writeAll(ADP_DAILY, adp.daily ?? []);
  log(`${ADP_DAILY.name}: ${d.written} rows`);
}

/** workforce: one row per year of the ADP pay statements, one per W-2, one per pay statement and one per deduction line */
export async function pushWorkforce(client: SheetsClient, wf: WorkforceStore, log: Log): Promise<void> {
  const p = await client.writeAll(WORKFORCE_PAY, wf.years);
  log(`${WORKFORCE_PAY.name}: ${p.written} rows`);
  const w = await client.writeAll(WORKFORCE_W2, wf.w2);
  log(`${WORKFORCE_W2.name}: ${w.written} rows`);
  const s = await client.writeAll(WORKFORCE_STATEMENTS, wf.statements ?? []);
  log(`${WORKFORCE_STATEMENTS.name}: ${s.written} rows`);
  const d = await client.writeAll(WORKFORCE_DEDUCTIONS, deductionRows(wf));
  log(`${WORKFORCE_DEDUCTIONS.name}: ${d.written} rows`);
}

export const betaRows = (betas: Betas): BetaRow[] => Object.keys(betas).sort().map((symbol) => ({ symbol, ...betas[symbol]! }));
export function betasFromRows(rows: BetaRow[]): Betas {
  const out: Betas = {};
  rows.forEach(({ symbol, ...b }) => { if (symbol && Number.isFinite(b.beta)) out[symbol] = b; });
  return out;
}

/** betas: one row per held symbol with its beta, source, months and day */
export async function pushBetas(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.betas) return;
  const r = await client.writeAll(BETAS, betaRows(ds.betas));
  log(`${BETAS.name}: ${r.written} rows`);
}

/** the price ranges as rows of fidelity_price_ranges, by symbol: an empty window leaves its two cells empty */
export const rangeRows = (ranges: Record<string, SymbolRanges>): PriceRangeRow[] => Object.keys(ranges).sort().map((symbol) => {
  const r = ranges[symbol]!;
  const row: PriceRangeRow = { symbol, asOf: r.asOf, close: r.close, since: r.since };
  RANGE_COLUMNS.forEach((c, i) => {
    const lo = r.low[i];
    const hi = r.high[i];
    if (typeof lo === 'number' && typeof hi === 'number') { row[c.low] = lo; row[c.high] = hi; }
  });
  return row;
});
/** the rows read back, through the same checks as a stored copy (shared/price-ranges.ts cleanRanges) */
export function rangesFromRows(rows: PriceRangeRow[]): Record<string, SymbolRanges> {
  const raw: Record<string, unknown> = {};
  rows.forEach((r) => {
    if (!r.symbol) return;
    // a window counts only with both ends, as it was written
    const ends = RANGE_COLUMNS.map((c) => (typeof r[c.low] === 'number' && typeof r[c.high] === 'number' ? [r[c.low]!, r[c.high]!] : [null, null]));
    raw[r.symbol] = { asOf: r.asOf, close: r.close, since: r.since, low: ends.map((e) => e[0]), high: ends.map((e) => e[1]) };
  });
  return cleanRanges(raw) ?? {};
}

/** the userscript's candles as rows of fidelity_price_candles, by symbol, each timeframe as the feed writes it */
export const candleRows = (candles: Record<string, SymbolCandles>): PriceCandleRow[] => Object.keys(candles).sort().map((symbol) => {
  const c = candles[symbol]!;
  return { symbol, asOf: c.asOf, close: c.close, since: c.since, d: c.D, w: c.W, m: c.M, q: c.Q, y: c.Y, ath: c.ath };
});
/** the rows read back, each through the feed's checks (shared/price-candles.ts cleanEntry): a broken row is left out */
export function candlesFromRows(rows: PriceCandleRow[]): Record<string, SymbolCandles> {
  const out: Record<string, SymbolCandles> = {};
  rows.forEach((r) => {
    if (!r.symbol) return;
    const e = cleanEntry({ asOf: r.asOf, close: r.close, since: r.since, D: r.d, W: r.w, M: r.m, Q: r.q, Y: r.y, ath: r.ath }, 'fidelity');
    if (e) out[r.symbol] = e;
  });
  return out;
}

/** ranges: one row per held fund with its last close and the low and high of each window, then its candles */
export async function pushRanges(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.ranges) return;
  const r = await client.writeAll(PRICE_RANGES, rangeRows(ds.ranges));
  log(`${PRICE_RANGES.name}: ${r.written} rows`);
  const c = await client.writeAll(PRICE_CANDLES, candleRows(ds.candles ?? {}));
  log(`${PRICE_CANDLES.name}: ${c.written} rows`);
}

/** the most characters of the JSON in one cell of fidelity_price_closes (a cell holds 50,000) */
export const CLOSES_CELL_CHARS = 45_000;
const fitsCell = (c: SymbolCloses): boolean => JSON.stringify(c.days).length <= CLOSES_CELL_CHARS && JSON.stringify(c.closes).length <= CLOSES_CELL_CHARS;
/** the series cut from its oldest end until both JSON cells fit (about 10 years of one ticker); the newest bars stay */
function fitCell(c: SymbolCloses): SymbolCloses {
  if (fitsCell(c)) return c;
  const bars = barsOf(c);
  // the fewest oldest bars to drop: the cells only shrink as the start moves later, so a binary search finds it
  let lo = 1;
  let hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (fitsCell(packCloses(bars.slice(mid))!)) hi = mid; else lo = mid + 1;
  }
  return packCloses(bars.slice(lo))!;
}
/** the closes as rows of fidelity_price_closes, by symbol */
export const closeRows = (store: ClosesStore): PriceCloseRow[] => Object.keys(store.symbols).sort().map((symbol) => {
  const c = fitCell(store.symbols[symbol]!);
  return { symbol, from: c.from, asOf: c.asOf, days: c.days, closes: c.closes };
});
/** the rows read back, each through the stored copy's checks (shared/closes.ts cleanSeries): a broken row is left out */
export function closesFromRows(rows: PriceCloseRow[]): Record<string, SymbolCloses> {
  const out: Record<string, SymbolCloses> = {};
  rows.forEach((r) => {
    if (!r.symbol) return;
    const c = cleanSeries({ from: r.from, days: r.days, closes: r.closes });
    if (c) out[r.symbol] = c;
  });
  return out;
}

/** closes: one row per ticker of the transactions with its daily closes */
export async function pushCloses(client: SheetsClient, store: ClosesStore, log: Log): Promise<void> {
  const r = await client.writeAll(PRICE_CLOSES, closeRows(store));
  log(`${PRICE_CLOSES.name}: ${r.written} rows`);
}

/** realized: the closed positions of each year read with their account totals, then their lots */
export async function pushRealized(client: SheetsClient, store: RealizedStore, log: Log): Promise<void> {
  const p = await client.writeAll(CLOSED_POSITIONS, realizedPositionRows(store));
  log(`${CLOSED_POSITIONS.name}: ${p.written} rows`);
  const l = await client.writeAll(CLOSED_LOTS, realizedLotRows(store));
  log(`${CLOSED_LOTS.name}: ${l.written} rows`);
}

/** the dividend history as rows of fidelity_dividend_history, by symbol; the oldest dividends go when a cell would not hold them */
export const dividendRows = (store: DividendStore): DividendHistoryRow[] => Object.keys(store.symbols).sort().map((symbol) => {
  const dividends = toCells(store.symbols[symbol]!);
  while (JSON.stringify(dividends).length > CLOSES_CELL_CHARS) dividends.splice(-20);
  return { symbol, dividends };
});
export function dividendsFromRows(rows: DividendHistoryRow[]): DividendHistory {
  const out: DividendHistory = {};
  rows.forEach((r) => { const d = r.symbol ? fromCells(r.dividends) : []; if (d.length) out[r.symbol] = d; });
  return out;
}
/** payouts: one row per ticker with its dividends */
export async function pushDividendHistory(client: SheetsClient, store: DividendStore, log: Log): Promise<void> {
  const r = await client.writeAll(DIVIDEND_HISTORY, dividendRows(store));
  log(`${DIVIDEND_HISTORY.name}: ${r.written} rows`);
}

/** Fidelity's investment results: one row per account and period */
export async function pushPerformance(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.performance) return;
  const r = await client.writeAll(PERFORMANCE, perfRows(ds.performance));
  log(`${PERFORMANCE.name}: ${r.written} rows`);
}

/** Fidelity's tax summary: one row per account, tax year and box */
export async function pushTaxSummary(client: SheetsClient, ds: Dataset, log: Log): Promise<void> {
  if (!ds.taxSummary) return;
  const r = await client.writeAll(TAX_SUMMARY, taxSummaryRows(ds.taxSummary));
  log(`${TAX_SUMMARY.name}: ${r.written} rows`);
}

/**
 * A short print of a set's content, to skip a write that would change nothing (owner 2026-11-24: signal "when anything
 * useful was sent, not just empty try"). The read time is left out: accounts carry it in asOf, a refresh of a closed
 * market brings the same numbers with a new time. Null when the set has nothing to write
 */
export function fingerprint(set: DataSet, data: SetData): string | null {
  let json: string;
  if (set === 'summary') {
    if (!data.ds?.accounts.length) return null;
    // what fidelity_accounts holds: a change of a number it does not keep (est_annual_income, 2026-12-09) writes nothing
    json = JSON.stringify([data.ds.accounts.map(({ asOf: _asOf, estAnnualIncome: _income, ...a }) => a), data.ds.history ?? null]);
  } else if (set === 'positions') {
    if (!data.ds?.positions.length) return null;
    // the read time is left out (review FT4): the same positions read again an hour later are not written again
    json = JSON.stringify(positionRows(data.ds).map(({ asOf: _asOf, ...p }) => p));
  } else if (set === 'betas') {
    const betas = data.ds?.betas;
    if (!betas || !Object.keys(betas).length) return null;
    // the run day is left out like the read time: the same betas the next day are not written again
    json = JSON.stringify(betaRows(betas).map(({ asOf: _asOf, ...b }) => b));
  } else if (set === 'ranges') {
    const ranges = data.ds?.ranges;
    if (!ranges || !Object.keys(ranges).length) return null;
    // the rows only: the run time (rangesAt) is not in them, so a run that brought the same closes writes nothing
    json = JSON.stringify([rangeRows(ranges), candleRows(data.ds?.candles ?? {})]);
  } else if (set === 'performance') {
    const perf = data.ds?.performance;
    if (!perf || !Object.keys(perf.accounts).length) return null;
    // the cells fidelity_performance holds: a change of a number it does not keep (fees, market change, 2026-12-09) writes nothing
    json = JSON.stringify(perfRows(perf).map(PERFORMANCE.toRow));
  } else if (set === 'taxes') {
    const rows = data.ds?.taxSummary ? taxSummaryRows(data.ds.taxSummary) : [];
    if (!rows.length) return null;
    json = JSON.stringify(rows);
  } else if (set === 'workforce') {
    if (!data.workforce?.years.length) return null;
    // the read time is left out: the same pay read again the next hour is not written again
    json = JSON.stringify([data.workforce.years.map(({ asOf: _asOf, ...y }) => y), data.workforce.w2.map(({ asOf: _asOf, ...w }) => w), sheetStatements(data.workforce.statements)]);
  } else if (set === 'adp') {
    if (!data.adp?.rows.length) return null;
    json = JSON.stringify([data.adp.rows, data.adp.balances ?? [], data.adp.daily ?? [], data.adp.closed ?? []]);
  } else if (set === 'closes') {
    if (!data.closes || !Object.keys(data.closes.symbols).length) return null;
    // the rows only: the run time is not in them, so a run that brought the same closes writes nothing
    json = JSON.stringify(closeRows(data.closes));
  } else if (set === 'realized') {
    if (!data.realized) return null;
    // the years only: the run time (at) is not in them, so a run that brought the same positions and lots writes nothing
    json = JSON.stringify(data.realized.years);
  } else if (set === 'payouts') {
    if (!data.payouts || !Object.keys(data.payouts.symbols).length) return null;
    // the rows only: a weekly read that brought the same dividends writes nothing
    json = JSON.stringify(dividendRows(data.payouts));
  } else {
    if (!data.store) return null;
    // 'repeats': the tab now holds every transaction, also those that are the same in every column (0.1.31). The mark
    // makes this print differ from the one of the last write, so the tab is written whole once with the same rows
    json = JSON.stringify(['repeats', data.store.synced, data.store.rows]);
  }
  let h = 5381;
  for (let i = 0; i < json.length; i++) h = (Math.imul(h, 33) ^ json.charCodeAt(i)) >>> 0;
  // NAMES: the version of the column names in the sheet. A new one makes every print differ from the stored one, so each
  // set is written once more and its tabs get their new header (0.1.38: one name for one thing in every tab)
  return `${NAMES}:${json.length}:${h.toString(36)}`;
}
const NAMES = 'n2';

/**
 * The sheet row of a set in fidelity_updates: DATA_SETS order from row 2, so a mark is one write with no read. A new set is
 * only ever added at the END of DATA_SETS, so the rows of the sets before it never move
 */
export const updateRow = (set: DataSet): number => DATA_SETS.indexOf(set) + 2;

/** the heartbeat part of a mark (review FT3): the sets found unchanged */
interface MarkMore { checked?: readonly DataSet[] }

/**
 * After the sets are written: their time in fidelity_updates (the viewer watches it). `laidOut`: this spreadsheet's tab is
 * already in DATA_SETS order (the script keeps that per spreadsheet), so each mark goes to its own row in one
 * values:batchUpdate with no read: two tabs marking at once (Fidelity and mykplan) never put back each other's old time
 * (review FT7: a read-modify-write of every row did). Otherwise, and when that write gets a 400 (the tab was deleted, or
 * the grid is shorter than a set's row), the tab is laid out once: the stored marks are read, every set goes to its own
 * row (a set never marked leaves its row blank), rows of sets this version does not know follow them, then these marks.
 * A written set's checked_at is its updated_at; a set in `more.checked` (found unchanged) gets only checked_at, in column
 * C, so its updated_at stays and the viewer reads nothing new (review FT3). The header goes with the fast write, so a tab
 * laid out before these columns gets their names without a read; a tab still in a previous layout (rows and
 * script_version, removed 2026-12-09) is never written the fast way: the script trusts `laidOut` only for this layout
 * (sheets-gm.ts MARKS_LAYOUT), so the slow way's ensureTab lays it out again first
 */
export async function markUpdated(client: SheetsClient, sets: readonly DataSet[], at: string, laidOut = false, more: MarkMore = {}): Promise<void> {
  const checked = (more.checked ?? []).filter((set) => !sets.includes(set));
  if (!sets.length && !checked.length) return;
  const full = (set: DataSet): UpdateRow => ({ set, at, checkedAt: at });
  const tail = (set: DataSet): Cell[] => UPDATES.toRow({ set, at: '', checkedAt: at }).slice(2);
  if (laidOut) {
    try {
      await client.writeRowsAt(UPDATES, [{ row: 1, cells: UPDATES.columns.slice() as Cell[] }]
        .concat(sets.map((set) => ({ row: updateRow(set), cells: UPDATES.toRow(full(set)) })))
        .concat(checked.map((set) => ({ row: updateRow(set), cells: tail(set), col: 2 }))));
      return;
    } catch (err) {
      if (statusOf(err) !== 400) throw err;
    }
  }
  const tab = await client.ensureTab(UPDATES);
  const { rows, last } = await client.readRowsAt(UPDATES);
  const byId = new Map<string, UpdateRow>();
  rows.forEach(({ rec }) => byId.set(rec.set, rec));
  sets.forEach((set) => byId.set(set, full(set)));
  // a set never marked has no updated_at to keep: its heartbeat waits for its first write
  checked.forEach((set) => { const old = byId.get(set); if (old) byId.set(set, { ...old, checkedAt: at }); });
  const blank = UPDATES.columns.map(() => '');
  const laid: Cell[][] = DATA_SETS.map((set) => (byId.has(set) ? UPDATES.toRow(byId.get(set)!) : blank));
  byId.forEach((r, set) => { if (!(DATA_SETS as readonly string[]).includes(set)) laid.push(UPDATES.toRow(r)); });
  const clears: number[] = [];
  for (let row = laid.length + 2; row <= last; row++) clears.push(row);
  await client.writeRowEdits(UPDATES, tab, { updates: [], clears, appendAt: 2, appends: laid });
}

/** what fidelity_updates says of each set: `at` when it was last written, `checked` when the script last saw it (written or found unchanged) */
export interface Marks { at: Partial<Record<DataSet, string>>; checked: Partial<Record<DataSet, string>> }
export async function readMarks(client: Pick<SheetsClient, 'readRows'>): Promise<Marks> {
  const rows: UpdateRow[] = await readTab(client, UPDATES);
  const out: Marks = { at: {}, checked: {} };
  rows.forEach((r) => {
    if (!(DATA_SETS as readonly string[]).includes(r.set)) return;
    const set = r.set as DataSet;
    out.at[set] = r.at;
    // an older script writes only updated_at and leaves an older checked_at beside it: the newer of the two counts
    const c = [r.at, r.checkedAt ?? ''].reduce((m, x) => (x > m ? x : m), '');
    if (c) out.checked[set] = c;
  });
  return out;
}

/** the time of each set in fidelity_updates */
export async function readUpdates(client: Pick<SheetsClient, 'readRows'>): Promise<Partial<Record<DataSet, string>>> {
  return (await readMarks(client)).at;
}

/** the sets the sheet has newer than the ones the viewer loaded (a set never marked is not new) */
export function changedSets(sheet: Partial<Record<DataSet, string>>, seen: Partial<Record<DataSet, string>>): DataSet[] {
  return DATA_SETS.filter((d) => !!sheet[d] && (!seen[d] || sheet[d]! > seen[d]!));
}

/** what the viewer reads back for some sets; a set left out stays undefined */
interface SheetTabs { accounts?: Account[]; positions?: PositionRow[]; days?: BalanceRow[]; txns?: Txn[]; synced?: TxnSyncedRow[]; betas?: BetaRow[]; ranges?: PriceRangeRow[]; candles?: PriceCandleRow[]; adp?: AdpTxn[]; adpBalances?: AdpBalance[]; adpDaily?: AdpBalance[]; performance?: PerfRow[]; taxes?: TaxSummaryRow[]; workforcePay?: PayYear[]; workforceW2?: W2[]; workforceStatements?: PayStatement[]; workforceDeductions?: WorkforceDeductionRow[]; closes?: PriceCloseRow[]; realizedPositions?: ClosedPositionRow[]; realizedLots?: ClosedLotRow[]; payouts?: DividendHistoryRow[] }
/** the rows of a tab; a tab not created yet (400 "Unable to parse range") reads as empty, other errors surface */
export async function readTab<T>(client: Pick<SheetsClient, 'readRows'>, spec: TabSpec<T>): Promise<T[]> {
  try {
    return await client.readRows(spec);
  } catch (err) {
    if (statusOf(err) === 400) return [];
    throw err;
  }
}

export async function readSets(client: Pick<SheetsClient, 'readMany'>, sets: readonly DataSet[]): Promise<SheetTabs> {
  // every tab of every wanted set in ONE batch (a first load of all sets was 15 calls), then each set takes its own tabs
  const wanted: Array<TabSpec<any>> = [];
  const take = (...specs: Array<TabSpec<any>>): number => { const at = wanted.length; wanted.push(...specs); return at; };
  const at = {
    summary: sets.includes('summary') ? take(ACCOUNTS, BALANCES) : -1,
    positions: sets.includes('positions') ? take(POSITIONS) : -1,
    transactions: sets.includes('transactions') ? take(TRANSACTIONS, TXN_SYNCED) : -1,
    betas: sets.includes('betas') ? take(BETAS) : -1,
    ranges: sets.includes('ranges') ? take(PRICE_RANGES, PRICE_CANDLES) : -1,
    performance: sets.includes('performance') ? take(PERFORMANCE) : -1,
    taxes: sets.includes('taxes') ? take(TAX_SUMMARY) : -1,
    workforce: sets.includes('workforce') ? take(WORKFORCE_PAY, WORKFORCE_W2, WORKFORCE_STATEMENTS, WORKFORCE_DEDUCTIONS) : -1,
    adp: sets.includes('adp') ? take(ADP_TRANSACTIONS, ADP_BALANCES, ADP_DAILY) : -1,
    closes: sets.includes('closes') ? take(PRICE_CLOSES) : -1,
    realized: sets.includes('realized') ? take(CLOSED_POSITIONS, CLOSED_LOTS) : -1,
    payouts: sets.includes('payouts') ? take(DIVIDEND_HISTORY) : -1,
  };
  const got = await client.readMany(wanted);
  const out: SheetTabs = {};
  if (at.summary >= 0) { out.accounts = got[at.summary] as Account[]; out.days = got[at.summary + 1] as BalanceRow[]; }
  if (at.positions >= 0) out.positions = got[at.positions] as PositionRow[];
  if (at.transactions >= 0) { out.txns = got[at.transactions] as Txn[]; out.synced = got[at.transactions + 1] as TxnSyncedRow[]; }
  if (at.betas >= 0) out.betas = got[at.betas] as BetaRow[];
  if (at.ranges >= 0) { out.ranges = got[at.ranges] as PriceRangeRow[]; out.candles = got[at.ranges + 1] as PriceCandleRow[]; }
  if (at.performance >= 0) out.performance = got[at.performance] as PerfRow[];
  if (at.taxes >= 0) out.taxes = got[at.taxes] as TaxSummaryRow[];
  if (at.workforce >= 0) { out.workforcePay = got[at.workforce] as PayYear[]; out.workforceW2 = got[at.workforce + 1] as W2[]; out.workforceStatements = got[at.workforce + 2] as PayStatement[]; out.workforceDeductions = got[at.workforce + 3] as WorkforceDeductionRow[]; }
  if (at.closes >= 0) out.closes = got[at.closes] as PriceCloseRow[];
  if (at.realized >= 0) { out.realizedPositions = got[at.realized] as ClosedPositionRow[]; out.realizedLots = got[at.realized + 1] as ClosedLotRow[]; }
  if (at.payouts >= 0) out.payouts = got[at.payouts] as DividendHistoryRow[];
  if (at.adp >= 0) { out.adp = got[at.adp] as AdpTxn[]; out.adpBalances = got[at.adp + 1] as AdpBalance[]; out.adpDaily = got[at.adp + 2] as AdpBalance[]; }
  return out;
}

/**
 * The shown dataset with the sets read from the sheet put in: accounts and the daily history from summary, positions
 * from positions, the betas from betas, the price ranges from ranges, the tax summary from taxes; what was not read stays as it was. The read time is the newest asOf of the rows read (the time
 * the Fidelity tab read them), never older than the shown one. Null when nothing is there yet
 */
export function datasetFromTabs(prev: Dataset | null, tabs: SheetTabs): Dataset | null {
  const accounts = tabs.accounts ?? prev?.accounts ?? [];
  // each position keeps its own read time (review FT4); an empty one (a row written before) is left out
  const positions = tabs.positions ? tabs.positions.map(({ asOf, ...p }) => (asOf ? { ...p, asOf } : p)) : prev?.positions ?? [];
  if (!accounts.length && !positions.length) return null;
  let history = prev?.history;
  if (tabs.days) {
    const h: Record<string, Array<{ date: string; value: number }>> = {};
    tabs.days.forEach((d) => { if (typeof d.balance === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(d.date)) (h[d.account] = h[d.account] ?? []).push({ date: d.date, value: d.balance }); });
    Object.keys(h).forEach((k) => h[k]!.sort((a, b) => (a.date < b.date ? -1 : 1)));
    history = Object.keys(h).length ? h : history;
  }
  const read = tabs.betas ? betasFromRows(tabs.betas) : undefined;
  const betas = read && Object.keys(read).length ? read : prev?.betas;
  const betasAt = read && Object.keys(read).length ? tabs.betas!.reduce((m, b) => (b.asOf > m ? b.asOf : m), '') || prev?.betasAt : prev?.betasAt;
  const perfRead = tabs.performance ? perfFromRows(tabs.performance) : undefined;
  const performance = perfRead ?? prev?.performance;
  const taxRead = tabs.taxes ? taxSummaryFromRows(tabs.taxes) : undefined;
  const taxSummary = taxRead ?? prev?.taxSummary;
  // an empty or missing tab keeps the shown ranges, as the betas
  const rangesRead = tabs.ranges ? rangesFromRows(tabs.ranges) : undefined;
  const got = !!rangesRead && Object.keys(rangesRead).length > 0;
  const ranges = got ? rangesRead : prev?.ranges;
  // the candles of the same run, kept the same way
  const candlesRead = tabs.candles ? candlesFromRows(tabs.candles) : undefined;
  const candles = candlesRead && Object.keys(candlesRead).length ? candlesRead : prev?.candles;
  const times = (tabs.accounts ?? []).map((a) => a.asOf).concat((tabs.positions ?? []).map((p) => p.asOf), prev ? [prev.builtAt] : []).filter(Boolean);
  const builtAt = times.reduce((m, x) => (x > m ? x : m), '') || new Date().toISOString();
  return parseDataset(JSON.stringify({ version: DATASET_VERSION, builtAt, asOf: null, accounts, positions, warnings: [], history, betas, betasAt, performance, performanceAt: perfRead ? prev?.performanceAt ?? builtAt : prev?.performanceAt, taxSummary, taxSummaryAt: taxRead ? prev?.taxSummaryAt ?? builtAt : prev?.taxSummaryAt, ranges, rangesAt: got ? prev?.rangesAt ?? builtAt : prev?.rangesAt, candles }));
}

/** the transactions store from its two tabs, or null when the history was never written */
export const txnStoreFromTabs = (txns: Txn[], synced: TxnSyncedRow[]): TxnStore | null => (synced.length ? txnsFromRows(txns, synced) : null);
/** the same with rows whose marks are missing too (a write cut short between the two tabs); null when both are empty */
export function txnsFromRows(txns: Txn[], synced: TxnSyncedRow[]): TxnStore | null {
  if (!txns.length && !synced.length) return null;
  const rows: Txn[] = txns.map((t) => ({ account: t.account, date: t.date, mnemonic: t.mnemonic ?? '', cat: t.cat ?? '', sub: t.sub ?? '', dir: t.dir ?? '', symbol: t.symbol ?? '', qty: t.qty ?? 0, net: t.net ?? 0, desc: t.desc ?? '', cancelled: t.cancelled === true, ...(typeof t.price === 'number' && t.price > 0 ? { price: t.price } : {}), ...(t.cusip ? { cusip: t.cusip } : {}), ...(t.traded ? { traded: t.traded } : {}), ...(t.qualified === 'yes' || t.qualified === 'no' ? { qualified: t.qualified } : {}) }));
  const at = synced.reduce((m, s) => (s.at > m ? s.at : m), '');
  return { version: 1, at, synced: Object.fromEntries(synced.map((s) => [s.account, s.synced])), rows };
}

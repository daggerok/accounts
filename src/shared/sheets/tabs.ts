/// <reference lib="esnext" />
// The fidelity_* tabs of the owner's Google Sheet (pattern google-sheets-in-browser, code from mykplan-adp
// shared/sheets/tabs.ts). Row 1 is the header in snake_case, cells go out as RAW (numbers as numbers, ISO dates and
// account numbers as text), rows come back as UNFORMATTED_VALUE and text is parsed too (a hand-edited cell must not
// break a read)
import type { PerfRow } from '../performance';
import type { TaxSummaryRow } from '../tax-summary';
import type { Term } from '../realized';
import { snakeCase } from '../snake';
import { BETA_SOURCES, type BetaSource } from '../beta';
import { RANGE_WINDOWS, type RangeWindow } from '../price-ranges';
import type { Account, Position } from '../model';
import type { Txn } from '../transactions';
import type { AdpBalance, AdpTxn } from '../adp/mykplan';
import type { PayStatement, PayYear, W2, WorkforceDeductionRow } from '../adp/workforce';
export type Cell = string | number | boolean;

// text: as is; cents: integer (rounded); num: any finite number; bool: TRUE/FALSE; json: an array or object
export type Kind = 'text' | 'cents' | 'num' | 'bool' | 'json';

export interface Col<T> {
  key: Extract<keyof T, string>;
  // the column's name in the sheet when it is not the key in snake_case: one thing has one name in every tab (owner
  // 2026-11-27: "be consistent with columns names ... so we won't need to fix it later again"), and the names are
  // Fidelity's own fields made readable (shared/snake.ts fieldName): account_number, symbol_name, week_52_low, ...
  as?: string;
  kind: Kind;
  optional?: boolean;
  // allowed values of a text column (an unknown value reads as the first one, or as nothing when optional)
  values?: readonly string[];
  // json columns: the value an empty or broken cell reads as
  empty?: '[]' | '{}';
}

export interface TabSpec<T> {
  name: string;
  // header row: 'id' first only for tabs whose records carry a real id, then the snake_case column names
  columns: string[];
  lastCol: string;
  idOf: (r: T) => string;
  toRow: (r: T) => Cell[];
  fromRow: (row: unknown[]) => T | null;
  // rows are a list, not a set by id: records with the same id are all written (fidelity_transactions)
  repeats?: boolean;
  // headers this tab had before, the same columns in the same places under other names: a tab found with one of them
  // is ours and only its header row is rewritten (rows are read by place, so an old header reads the same)
  earlier?: string[][];
  // whole headers this tab had with more columns, removed since because nothing read them (owner 2026-12-09, Sheet audit
  // questions 6 b and 7 b): a tab found with one is ours, its rows are read by column name, and the next write lays the
  // tab out again in this version's columns, rows kept (client.ts relayout). Any other layout is still a 409
  previous?: string[][];
}

const CELL_LIMIT = 50000; // Google Sheets: characters per cell

/** 1 -> A, 26 -> Z, 27 -> AA */
export function columnLetter(n: number): string {
  let s = '';
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
}

function text(v: unknown): string {
  return v === undefined || v === null ? '' : String(v);
}

function number(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  const t = text(v).trim().replace(/,/g, '');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

function encode<T>(col: Col<T>, v: unknown): Cell {
  if (v === undefined || v === null) return '';
  switch (col.kind) {
    case 'cents': return typeof v === 'number' ? Math.round(v) : text(v);
    case 'num': return typeof v === 'number' ? v : text(v);
    case 'bool': return v === true;
    case 'json': return JSON.stringify(v).slice(0, CELL_LIMIT);
    default: return text(v).slice(0, CELL_LIMIT);
  }
}

// undefined = leave the field out
function decode<T>(col: Col<T>, v: unknown): unknown {
  const raw = text(v);
  switch (col.kind) {
    case 'cents': {
      const n = number(v);
      if (n === undefined) return col.optional ? undefined : 0;
      return Math.round(n);
    }
    case 'num': {
      const n = number(v);
      return n === undefined ? (col.optional ? undefined : 0) : n;
    }
    case 'bool':
      if (raw === '' && col.optional) return undefined;
      return v === true || raw.toUpperCase() === 'TRUE';
    case 'json': {
      const empty = col.empty || '[]';
      let parsed: unknown;
      try { parsed = JSON.parse(raw || empty); } catch { parsed = JSON.parse(empty); }
      const wantArray = empty === '[]';
      const ok = wantArray ? Array.isArray(parsed) : typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
      return ok ? parsed : JSON.parse(empty);
    }
    default: {
      if (col.values) {
        if (col.values.indexOf(raw) !== -1) return raw;
        return col.optional ? undefined : col.values[0];
      }
      if (raw === '' && col.optional) return undefined;
      return raw;
    }
  }
}

/**
 * A tab from its columns. With `idKey` the record carries its own id (column A holds it and fromRow puts it
 * back), otherwise `idOf` builds the key from fields and column A is only for upserts.
 */
export { snakeCase } from '../snake';

export function defineTab<T>(name: string, cols: Col<T>[], idOf: (r: T) => string, idKey?: Extract<keyof T, string>): TabSpec<T> {
  // an "id" column only where the record has a real id (transactions, scenarios). Other tabs are matched by their
  // own key columns (from|to|scope|key, date|fund, ...): a glued key in column A only repeated them (owner
  // 2026-11-22: "why we haven't split it into many columns")
  const hasId = !!idKey;
  const data = cols.map((c) => c.as ?? snakeCase(c.key));
  const columns = hasId ? ['id'].concat(data) : data;
  const offset = hasId ? 1 : 0;
  // the names before `as`: every key in snake_case
  const plain = (hasId ? ['id'] : []).concat(cols.map((c) => snakeCase(c.key)));
  return {
    name,
    columns,
    earlier: plain.join('|') === columns.join('|') ? [] : [plain],
    lastCol: columnLetter(columns.length),
    idOf,
    toRow: (r) => {
      const fields = r as unknown as Record<string, unknown>;
      const cells = cols.map((c) => encode(c, fields[c.key]));
      return hasId ? [idOf(r) as Cell].concat(cells) : cells;
    },
    fromRow: (row) => {
      if (hasId ? !text(row[0]).trim() : row.every((v) => text(v).trim() === '')) return null;
      const out: Record<string, unknown> = {};
      if (idKey) out[idKey] = text(row[0]).trim();
      cols.forEach((c, i) => {
        const v = decode(c, row[i + offset]);
        if (v !== undefined) out[c.key] = v;
      });
      return out as unknown as T;
    },
  };
}

const key = (...parts: (string | undefined)[]): string => parts.map((p) => p || '').join('|');

// the accounts as the site lists them, one row per account, rewritten on every read
export const ACCOUNTS = defineTab<Account>('fidelity_accounts', [
  { key: 'number', as: 'account_number', kind: 'text' },
  { key: 'name', as: 'account_name', kind: 'text' },
  { key: 'group', as: 'account_group', kind: 'text' },
  { key: 'type', as: 'account_type', kind: 'text', optional: true },
  { key: 'balance', kind: 'num', optional: true },
  { key: 'todayGl', kind: 'num', optional: true },
  { key: 'todayGlPct', kind: 'num', optional: true },
  { key: 'totalGl', kind: 'num', optional: true },
  { key: 'totalGlPct', kind: 'num', optional: true },
  { key: 'costBasis', kind: 'num', optional: true },
  { key: 'cash', kind: 'num', optional: true },
  { key: 'pending', kind: 'num', optional: true },
  { key: 'asOf', kind: 'text' },
], (r) => r.number);
// est_annual_income was read by nothing (2026-12-09)
ACCOUNTS.previous = [['account_number', 'account_name', 'account_group', 'account_type', 'balance', 'today_gl', 'today_gl_pct', 'total_gl', 'total_gl_pct', 'cost_basis', 'est_annual_income', 'cash', 'pending', 'as_of']];

// the positions now (a sold position leaves the tab): the common columns plus every field of the site in "fields"
export type PositionRow = Position & { asOf: string };
export const POSITIONS = defineTab<PositionRow>('fidelity_positions', [
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'kind', as: 'position_kind', kind: 'text', values: ['position', 'core', 'pending'] },
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'description', as: 'symbol_description', kind: 'text' },
  { key: 'cusip', as: 'symbol_cusip', kind: 'text', optional: true },
  { key: 'securityType', as: 'meta_security_type', kind: 'text', optional: true },
  { key: 'securitySubType', as: 'meta_security_sub_type', kind: 'text', optional: true },
  { key: 'quantity', kind: 'num', optional: true },
  { key: 'lastPrice', kind: 'num', optional: true },
  { key: 'lastPriceChange', kind: 'num', optional: true },
  { key: 'lastPriceChangePct', kind: 'num', optional: true },
  { key: 'currentValue', kind: 'num', optional: true },
  { key: 'todayGl', kind: 'num', optional: true },
  { key: 'todayGlPct', kind: 'num', optional: true },
  { key: 'totalGl', kind: 'num', optional: true },
  { key: 'totalGlPct', kind: 'num', optional: true },
  { key: 'costBasisTotal', kind: 'num', optional: true },
  { key: 'costBasisPerShare', kind: 'num', optional: true },
  { key: 'percentOfAccount', kind: 'num', optional: true },
  { key: 'distRate', as: 'distribution_yield', kind: 'num', optional: true },
  { key: 'secYield', kind: 'num', optional: true },
  { key: 'estAnnualIncome', kind: 'num', optional: true },
  { key: 'dividendAmount', kind: 'num', optional: true },
  { key: 'paymentFrequency', as: 'dividend_frequency', kind: 'text', optional: true },
  { key: 'exDate', kind: 'text', optional: true },
  { key: 'payDate', kind: 'text', optional: true },
  { key: 'marketCap', kind: 'num', optional: true },
  { key: 'marketCapText', kind: 'text', optional: true },
  { key: 'sector', kind: 'text', optional: true },
  { key: 'industry', kind: 'text', optional: true },
  { key: 'low52', as: 'week_52_low', kind: 'num', optional: true },
  { key: 'high52', as: 'week_52_high', kind: 'num', optional: true },
  { key: 'asOf', kind: 'text' },
  { key: 'fields', kind: 'json', empty: '{}' },
], (r) => key(r.account, r.kind, r.symbol));
// One symbol may stand twice in an account (cash and margin, two rows with an empty name): both are real and both are
// written, the tab is rewritten whole every time (review FT5, 2026-12-08: the second row was dropped as "the same id")
POSITIONS.repeats = true;

// one row per day and account: the balance history the site does not keep for us (key date|account)
export interface BalanceRow { date: string; account: string; name: string; balance?: number; todayGl?: number; totalGl?: number; costBasis?: number; cash?: number }
export const BALANCES = defineTab<BalanceRow>('fidelity_balances_daily', [
  { key: 'date', kind: 'text' },
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'name', as: 'account_name', kind: 'text' },
  { key: 'balance', kind: 'num', optional: true },
  { key: 'todayGl', kind: 'num', optional: true },
  { key: 'totalGl', kind: 'num', optional: true },
  { key: 'costBasis', kind: 'num', optional: true },
  { key: 'cash', kind: 'num', optional: true },
], (r) => key(r.date, r.account));

// the transactions history (shared/transactions), rewritten as a whole after each daily read of it
export const TRANSACTIONS = defineTab<Txn>('fidelity_transactions', [
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'date', kind: 'text' },
  { key: 'mnemonic', kind: 'text', optional: true },
  { key: 'cat', as: 'category', kind: 'text', optional: true },
  { key: 'sub', as: 'subcategory', kind: 'text', optional: true },
  { key: 'dir', as: 'direction', kind: 'text', optional: true },
  { key: 'symbol', as: 'symbol_name', kind: 'text', optional: true },
  { key: 'qty', as: 'quantity', kind: 'num', optional: true },
  { key: 'net', as: 'net_amount', kind: 'num', optional: true },
  { key: 'desc', as: 'description', kind: 'text', optional: true },
  { key: 'cancelled', kind: 'bool', optional: true },
  // added last (0.1.40), so the columns before it keep their places: a tab without it is ours and gets it on a write
  { key: 'price', kind: 'num', optional: true },
  // added last (0.1.42): the security's CUSIP, and yes or no for a dividend Fidelity's tax info lists as qualified or not
  { key: 'cusip', as: 'symbol_cusip', kind: 'text', optional: true },
  { key: 'qualified', kind: 'text', optional: true },
  // added last (0.1.85): the "as of" day of a payment that posted later (`date` is the day it posted)
  { key: 'traded', as: 'as_of_date', kind: 'text', optional: true },
], (r) => key(r.account, r.date, r.mnemonic, r.symbol, String(r.net)));
// Two transactions may be the same in every column (two buys for the same amount on one day): both are real and both
// are written. Seen live 2026-11-26: 18,372 transactions read, 16,833 rows in the tab, about 1,500 dropped as "the
// same id". The store holds no accidental doubles: its read windows never share a day (monthWindows, replaceWindow)
TRANSACTIONS.repeats = true;

// how far each account's transactions were read (TxnStore.synced) and when, one row per account
export interface TxnSyncedRow { account: string; synced: string; at: string }
export const TXN_SYNCED = defineTab<TxnSyncedRow>('fidelity_transactions_synced', [
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'synced', as: 'synced_through', kind: 'text' },
  { key: 'at', as: 'updated_at', kind: 'text' },
], (r) => r.account);

// the beta of each held symbol (shared/beta.ts) and where it came from, rewritten after the daily beta run
export interface BetaRow { symbol: string; beta: number; source: BetaSource; months?: number; asOf: string }
export const BETAS = defineTab<BetaRow>('fidelity_betas', [
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'beta', kind: 'num' },
  { key: 'source', kind: 'text', values: BETA_SOURCES },
  { key: 'months', kind: 'num', optional: true },
  { key: 'asOf', kind: 'text' },
], (r) => r.symbol);

// the price ranges 1W to 10Y of held funds from Fidelity's own price history (shared/price-ranges.ts,
// userscript/ranges-sync.ts), one row per symbol: the day and price of the last close, the day of the first one, then
// the lowest and highest daily close of each window (empty where the history is shorter than the window); public
// prices of symbols only, rewritten after the daily run
type RangeColumn = `${'low' | 'high'}_${Lowercase<RangeWindow>}`;
export type PriceRangeRow = { symbol: string; asOf: string; close: number; since: string } & Partial<Record<RangeColumn, number>>;
/** low_1w, high_1w, low_1m, ... high_10y: the columns of the windows, in the order of RANGE_WINDOWS */
export const RANGE_COLUMNS: Array<{ window: RangeWindow; low: RangeColumn; high: RangeColumn }> = RANGE_WINDOWS.map((w) => ({ window: w, low: `low_${w.toLowerCase()}` as RangeColumn, high: `high_${w.toLowerCase()}` as RangeColumn }));
export const PRICE_RANGES = defineTab<PriceRangeRow>('fidelity_price_ranges', ([
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'asOf', kind: 'text' },
  { key: 'close', kind: 'num' },
  { key: 'since', kind: 'text' },
] as Col<PriceRangeRow>[]).concat(RANGE_COLUMNS.reduce<Col<PriceRangeRow>[]>((all, c) => all.concat([{ key: c.low, kind: 'num', optional: true }, { key: c.high, kind: 'num', optional: true }]), [])), (r) => r.symbol);

// the candles D W M Q Y and the old ATH of the same funds and of the held stocks and ETFs no published feed has
// (shared/price-candles.ts candlesOf, userscript/ranges-sync.ts), one row per symbol in the format of the published
// candles.json: the day and price of the last close, the day of the first one, then each timeframe's three candles
// [start, low, high, close] oldest first and the ATH before the previous and the current month; rewritten with the ranges
export interface PriceCandleRow { symbol: string; asOf: string; close: number; since: string; d: unknown[]; w: unknown[]; m: unknown[]; q: unknown[]; y: unknown[]; ath: unknown[] }
export const PRICE_CANDLES = defineTab<PriceCandleRow>('fidelity_price_candles', [
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'asOf', kind: 'text' },
  { key: 'close', kind: 'num' },
  { key: 'since', kind: 'text' },
  { key: 'd', as: 'candles_d', kind: 'json' },
  { key: 'w', as: 'candles_w', kind: 'json' },
  { key: 'm', as: 'candles_m', kind: 'json' },
  { key: 'q', as: 'candles_q', kind: 'json' },
  { key: 'y', as: 'candles_y', kind: 'json' },
  { key: 'ath', kind: 'json' },
], (r) => r.symbol);


// the daily closes of every ticker of the transactions (shared/closes.ts, userscript/closes-sync.ts; plan
// personal-perf-columns PR 2), one row per symbol, rewritten after each run that changed them: the day of the first close,
// the day of the last one, then the closes as day offsets from the first day and the closes, both JSON (sync.ts closeRows
// keeps each cell under 45,000 characters, a cell holds 50,000)
export interface PriceCloseRow { symbol: string; from: string; asOf: string; days: number[]; closes: number[] }
export const PRICE_CLOSES = defineTab<PriceCloseRow>('fidelity_price_closes', [
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'from', as: 'first_date', kind: 'text' },
  { key: 'asOf', kind: 'text' },
  { key: 'days', as: 'day_offsets', kind: 'json', empty: '[]' },
  { key: 'closes', kind: 'json', empty: '[]' },
], (r) => r.symbol);
// the dividend history of every ticker held or paid (shared/dividend-history.ts, userscript/dividend-history-sync.ts),
// one row per symbol, rewritten after each run that changed it: the dividends as JSON, newest first, each
// [ex date, pay date, amount per share, type]
export interface DividendHistoryRow { symbol: string; dividends: unknown[] }
export const DIVIDEND_HISTORY = defineTab<DividendHistoryRow>('fidelity_dividend_history', [
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'dividends', kind: 'json', empty: '[]' },
], (r) => r.symbol);
// Fidelity's own investment results per account and standard period (shared/performance.ts), rewritten after each read:
// only the numbers the viewer reads (its P&L lines, Total return, dividends and interest)
export const PERFORMANCE = defineTab<PerfRow>('fidelity_performance', [
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'period', kind: 'text' },
  { key: 'begin', as: 'begin_balance', kind: 'num' },
  { key: 'deposits', kind: 'num' },
  { key: 'withdrawals', kind: 'num' },
  { key: 'dividends', kind: 'num' },
  { key: 'interest', kind: 'num' },
  { key: 'gain', as: 'gain_loss', kind: 'num' },
], (r) => key(r.account, r.period));
// start_date, end_date, end_balance, fees, market_change and as_of were read by nothing (2026-12-09)
PERFORMANCE.previous = [['account_number', 'period', 'start_date', 'end_date', 'begin_balance', 'end_balance', 'deposits', 'withdrawals', 'dividends', 'interest', 'fees', 'market_change', 'gain_loss', 'as_of']];

// Fidelity's Tax Info YTD summary (shared/tax-summary.ts): one row per account, tax year and 1099 box, the realized
// gains as form gain-loss, box short-term or long-term; rewritten after each read
export const TAX_SUMMARY = defineTab<TaxSummaryRow>('fidelity_tax_summary', [
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'form', as: 'form_type', kind: 'text' },
  { key: 'box', as: 'box_number', kind: 'text' },
  { key: 'amount', kind: 'num' },
  { key: 'asOf', as: 'as_of', kind: 'text' },
], (r) => key(r.account, r.year, r.form, r.box));

// Fidelity's closed positions of a tax year (shared/realized.ts): one row per closed position and one account_total row
// per account read (an account with nothing closed too), rewritten as a whole after each read. The gains are Fidelity's
// raw columns, protected accounts too; the disallowed (wash sale) losses only on account_total rows
export interface ClosedPositionRow { year: string; account: string; rowKind: 'position' | 'account_total'; symbol: string; description: string; cusip: string; cost: number | null; proceeds: number | null; shortTerm: number | null; longTerm: number | null; total: number | null; washShort: number | null; washLong: number | null; lotsEligible: boolean }
export const CLOSED_POSITIONS = defineTab<ClosedPositionRow>('fidelity_closed_positions', [
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'rowKind', as: 'row_kind', kind: 'text', values: ['position', 'account_total'] },
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'description', as: 'symbol_description', kind: 'text' },
  { key: 'cusip', as: 'symbol_cusip', kind: 'text' },
  { key: 'cost', as: 'cost_basis', kind: 'num', optional: true },
  { key: 'proceeds', kind: 'num', optional: true },
  { key: 'shortTerm', as: 'short_term_gain', kind: 'num', optional: true },
  { key: 'longTerm', as: 'long_term_gain', kind: 'num', optional: true },
  { key: 'total', as: 'total_gain', kind: 'num', optional: true },
  { key: 'washShort', as: 'short_term_disallowed_loss', kind: 'num', optional: true },
  { key: 'washLong', as: 'long_term_disallowed_loss', kind: 'num', optional: true },
  { key: 'lotsEligible', as: 'lots_eligible', kind: 'bool' },
], (r) => key(r.year, r.account, r.rowKind, r.cusip || r.symbol));

// the lots of the closed positions, one row per lot (two equal lots are two rows); per share values are not kept
export interface ClosedLotRow { year: string; account: string; cusip: string; symbol: string; acquired: string; sold: string; quantity: number; cost: number; proceeds: number; gain: number; term: Term }
export const CLOSED_LOTS = defineTab<ClosedLotRow>('fidelity_closed_lots', [
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'account', as: 'account_number', kind: 'text' },
  { key: 'cusip', as: 'symbol_cusip', kind: 'text' },
  { key: 'symbol', as: 'symbol_name', kind: 'text' },
  { key: 'acquired', as: 'acquired_date', kind: 'text' },
  { key: 'sold', as: 'sold_date', kind: 'text' },
  { key: 'quantity', kind: 'num' },
  { key: 'cost', as: 'cost_basis', kind: 'num' },
  { key: 'proceeds', kind: 'num' },
  { key: 'gain', kind: 'num' },
  { key: 'term', kind: 'text', values: ['short', 'long'] },
], (r) => key(r.year, r.account, r.cusip, r.acquired, r.sold));
CLOSED_LOTS.repeats = true;

// the ADP 401k history from mykplan (shared/adp/mykplan.ts), rewritten as a whole after each read; the tab names of
// another source start with it (owner 2026-11-30: "adp_mykplan_*"), the columns use the words of the other tabs
export const ADP_TRANSACTIONS = defineTab<AdpTxn>('adp_mykplan_transactions', [
  { key: 'date', kind: 'text' },
  { key: 'payDate', as: 'pay_date', kind: 'text', optional: true },
  { key: 'fund', as: 'fund_name', kind: 'text' },
  { key: 'type', as: 'transaction_type', kind: 'text' },
  { key: 'kind', as: 'category', kind: 'text' },
  { key: 'source', kind: 'text', optional: true },
  { key: 'quantity', kind: 'num', optional: true },
  { key: 'price', kind: 'num', optional: true },
  { key: 'net', as: 'net_amount', kind: 'num' },
], (r) => key(r.date, r.fund, r.type, String(r.net)));
// two paychecks of the same day and dollars are two rows
ADP_TRANSACTIONS.repeats = true;
// the 401k balances of each fund per day: the same columns in both tabs (one name per thing), key date|fund_name
const adpBalanceTab = (name: string): TabSpec<AdpBalance> => defineTab<AdpBalance>(name, [
  { key: 'date', kind: 'text' },
  { key: 'fund', as: 'fund_name', kind: 'text' },
  { key: 'quantity', kind: 'num', optional: true },
  { key: 'price', kind: 'num', optional: true },
  { key: 'value', as: 'balance', kind: 'num' },
], (r) => key(r.date, r.fund));
// the 401k balance of each fund at the end of every month read (the open month: its last price day)
export const ADP_BALANCES = adpBalanceTab('adp_mykplan_balances_monthly');
// the 401k balance of each fund on every trading day (owner 2026-12-07): one row per fund and day, no total row (the
// viewer sums a day's funds); rewritten as a whole with the set, so rows deleted by hand come back on the next write
export const ADP_DAILY = adpBalanceTab('adp_mykplan_balances_daily');

// ADP Workforce Now (shared/adp/workforce.ts): one row per calendar year, the YTD amounts of its newest pay statement,
// and one row per W-2 of the list; rewritten after each read on workforcenow.adp.com. Banking lines, ids and the
// employer are never written
export const WORKFORCE_PAY = defineTab<PayYear>('adp_workforce_pay', [
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'lastPayDate', as: 'last_pay_date', kind: 'text' },
  { key: 'payDates', as: 'pay_dates', kind: 'num' },
  { key: 'readPayDate', as: 'ytd_pay_date', kind: 'text' },
  { key: 'wages', as: 'gross_wages_ytd', kind: 'num' },
  { key: 'federalTax', as: 'federal_income_tax_ytd', kind: 'num' },
  { key: 'socialSecurityTax', as: 'social_security_tax_ytd', kind: 'num' },
  { key: 'medicareTax', as: 'medicare_tax_ytd', kind: 'num' },
  { key: 'stateTax', as: 'state_income_tax_ytd', kind: 'num' },
  { key: 'stateDisabilityTax', as: 'state_disability_tax_ytd', kind: 'num' },
  { key: 'familyLeaveTax', as: 'family_leave_tax_ytd', kind: 'num' },
  { key: 'stateUnemploymentTax', as: 'state_unemployment_tax_ytd', kind: 'num' },
  { key: 'otherTaxes', as: 'other_taxes_ytd', kind: 'num' },
  { key: 'pretax401k', as: 'pretax_401k_ytd', kind: 'num' },
  { key: 'roth401k', as: 'roth_401k_ytd', kind: 'num' },
  { key: 'otherPretax', as: 'other_pretax_ytd', kind: 'num' },
  { key: 'taxes', as: 'taxes_ytd', kind: 'json', empty: '{}' },
], (r) => r.year);
// as_of of both workforce tabs was read by nothing (2026-12-09)
WORKFORCE_PAY.previous = [WORKFORCE_PAY.columns.concat(['as_of'])];
export const WORKFORCE_W2 = defineTab<W2>('adp_workforce_w2', [
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'form', as: 'form_type', kind: 'text' },
  { key: 'jurisdiction', kind: 'text' },
  { key: 'amount', kind: 'num' },
  { key: 'label', as: 'amount_label', kind: 'text' },
], (r) => key(r.year, r.form, r.jurisdiction, r.label));
WORKFORCE_W2.repeats = true;
WORKFORCE_W2.previous = [WORKFORCE_W2.columns.concat(['as_of'])];
// one row per pay statement, also of those ADP no longer lists (owner 2026-12-26): the amounts of that paycheck. The two
// additional withholdings come from its PDF (shared/adp/pay-slip.ts); an empty cell: not read or not recognised, never 0
export const WORKFORCE_STATEMENTS = defineTab<PayStatement>('adp_workforce_statements', [
  { key: 'payDate', as: 'pay_date', kind: 'text' },
  { key: 'order', as: 'statement_order', kind: 'num' },
  { key: 'gross', as: 'gross_wages', kind: 'num' },
  { key: 'pretax401k', as: 'pretax_401k', kind: 'num' },
  { key: 'otherPretax', as: 'other_pretax', kind: 'num' },
  { key: 'taxes', kind: 'json', empty: '{}' },
  { key: 'federalExtra', as: 'federal_additional_withholding', kind: 'num', optional: true },
  { key: 'stateExtra', as: 'state_additional_withholding', kind: 'num', optional: true },
], (r) => key(r.payDate, String(r.order)));
// one row per deduction line of a year and of a paycheck, by ADP's own name (owner 2026-12-24); a tab of its own, so a
// viewer and a script of different versions keep reading the three above. pay_date of a year row: the statement read
export const WORKFORCE_DEDUCTIONS = defineTab<WorkforceDeductionRow>('adp_workforce_deductions', [
  { key: 'year', as: 'tax_year', kind: 'text' },
  { key: 'span', kind: 'text' },
  { key: 'payDate', as: 'pay_date', kind: 'text' },
  { key: 'order', as: 'statement_order', kind: 'num' },
  { key: 'category', kind: 'text' },
  { key: 'name', as: 'deduction_name', kind: 'text' },
  { key: 'pretax', as: 'pre_tax', kind: 'bool' },
  { key: 'amount', kind: 'num' },
], (r) => key(r.year, r.span, r.payDate, String(r.order), r.category, r.name, String(r.pretax)));

// when each data set was last written (one row per set: summary, positions, transactions, betas, ranges, performance, taxes, adp): the viewer watches this
// small tab and reads back only the sets that changed. checked_at (review FT3, 2026-12-08) was added at the end: when the
// script last found the set's content unchanged (a heartbeat at most once an hour per set, so "nothing new" and "script
// not running" read apart)
export interface UpdateRow { set: string; at: string; checkedAt?: string }
export const UPDATES = defineTab<UpdateRow>('fidelity_updates', [
  { key: 'set', as: 'data_set', kind: 'text' },
  { key: 'at', as: 'updated_at', kind: 'text' },
  { key: 'checkedAt', as: 'checked_at', kind: 'text', optional: true },
], (r) => r.set);
// rows and script_version (review FT3) were read by no code (2026-12-09)
UPDATES.previous = [UPDATES.columns.concat(['rows', 'script_version'])];

export const TAB_NAMES = [ACCOUNTS.name, POSITIONS.name, BALANCES.name, TRANSACTIONS.name, TXN_SYNCED.name, BETAS.name, PRICE_RANGES.name, PRICE_CANDLES.name, PERFORMANCE.name, TAX_SUMMARY.name, UPDATES.name, ADP_TRANSACTIONS.name, ADP_BALANCES.name, ADP_DAILY.name, WORKFORCE_PAY.name, WORKFORCE_W2.name, WORKFORCE_STATEMENTS.name, WORKFORCE_DEDUCTIONS.name, PRICE_CLOSES.name, CLOSED_POSITIONS.name, CLOSED_LOTS.name];

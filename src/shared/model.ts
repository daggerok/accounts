/// <reference lib="esnext" />
// The data the viewer shows and the sheet keeps. Built from two things the Fidelity positions page already has:
// the account list on the left (groups, names, balances) and the rows of its positions grid (ag-grid), whose raw
// objects carry about 100 fields each, mostly as { val, disp }. Nothing is computed by Fidelity for us twice:
// money stays in dollars as numbers (the site gives them so), dates as ISO text
import type { EtfBadges } from './etf-profile';
import type { QualityFacts } from './quality';
import { fieldNames } from './snake';
import { cleanBetas, type Betas } from './beta';
import { cleanPerf, type Performance } from './performance';
import { cleanTaxSummary, type TaxSummary } from './tax-summary';
import { mergeHistory, type History } from './history';
import { cleanEntry, type SymbolCandles } from './price-candles';
import { cleanRanges, type SymbolRanges } from './price-ranges';
import type { BuyEntry } from './criteria';
import type { CompounderEntry } from './compounders';
import type { AnnualRows } from './annual-rows';

export const DATASET_VERSION = 1;

export interface Account {
  number: string; // Z12345678, or the retirement account number
  name: string;
  group: string; // Investment, Retirement, ... as the site groups them
  type?: string; // Brokerage, ROTH IRA, ... (meta.acctType of the grid)
  balance?: number;
  todayGl?: number;
  todayGlPct?: number;
  totalGl?: number;
  totalGlPct?: number;
  costBasis?: number;
  estAnnualIncome?: number;
  cash?: number; // core position (money market)
  pending?: number; // pending activity
  asOf: string; // ISO time the numbers were read
}

// row kinds of the grid: a security, the cash core position, pending activity
export type PositionKind = 'position' | 'core' | 'pending';

/** one TR cell as the viewer puts it on a position (app/total-return.ts TrCell) */
export interface TrCellLike { dividends?: number; usd: number | null; pct: number | null; base: number | null; from: string | null; clamped: boolean; why: string; day?: string; parts?: Record<string, number>; merger?: { day: string; cusip: string; old: string; carried: boolean }; held?: { shares: number; close: number }; rates?: { money: Array<{ date: string; net: number }>; xirr: { pct: number; annual: boolean; days: number } | null; twr: number | null; twrWhy: string; twrDay?: string; days: number } }

export interface Position {
  account: string; // account number
  kind: PositionKind;
  symbol: string;
  description: string;
  cusip?: string;
  securityType?: string;
  securitySubType?: string;
  quantity?: number;
  lastPrice?: number;
  lastPriceChange?: number;
  lastPriceChangePct?: number;
  currentValue?: number;
  todayGl?: number;
  todayGlPct?: number;
  totalGl?: number;
  totalGlPct?: number;
  costBasisTotal?: number;
  costBasisPerShare?: number;
  percentOfAccount?: number;
  distRate?: number;
  secYield?: number;
  estAnnualIncome?: number;
  dividendAmount?: number;
  // the per share amount that repeats when dividendAmount is a special one (0: no regular one known), put on by the viewer
  // from the dividend history (app/payout-type.ts withRegular), never stored or written to the sheet
  nextRegular?: number;
  paymentFrequency?: string;
  exDate?: string;
  payDate?: string;
  marketCap?: number;
  marketCapText?: string;
  sector?: string;
  industry?: string;
  low52?: number;
  high52?: number;
  // the price ranges 1W to 10Y of the symbol (shared/price-ranges.ts): put on by the viewer from the published feeds
  // (app/price-ranges.ts withRanges), never stored or written to the sheet
  ranges?: SymbolRanges;
  // the day the newest range feed of the symbol ends when every feed is more than a workday late (review FIN5): the
  // ranges stay empty and the cell tooltip says where the feed ends; put on by the viewer, never stored
  rangesEnd?: string;
  // the candles D W M Q Y and the old ATH of the symbol by daily closes (shared/price-candles.ts): put on by the viewer
  // from the published feeds (app/price-candles.ts withCandles), never stored or written to the sheet
  candles?: SymbolCandles;
  // the buy criteria of the symbol (shared/criteria.ts, app/criteria-feed.ts withBuy): put on by the viewer from the published
  // files of Stocks and the ETFs hub, never stored or written to the sheet
  buy?: BuyEntry;
  // the ETF strategy badges of the symbol (shared/etf-profile.ts), put on the same way
  etf?: EtfBadges;
  // the compounder measures of the symbol (shared/compounders.ts, app/compounders-feed.ts withCompounders): put on by the
  // viewer from the data repo compounders-scores, never stored or written to the sheet
  compounder?: CompounderEntry;
  // the annual numbers of a held stock (shared/annual-rows.ts, app/annual-feed.ts withAnnual): put on by the viewer from the
  // ticker files of compounders-scores while a fundamentals rule is used, never stored or written to the sheet
  annual?: AnnualRows;
  // the dividends per share of each calendar year of a held stock (app/dps-feed.ts withDps): put on by the viewer from the
  // company files of the Stocks app while a DGR column is used, never stored or written to the sheet
  dps?: AnnualDps;
  // the quality facts of a held stock (shared/quality.ts, app/quality-feed.ts withQuality): put on by the viewer from the
  // published files while a quality rule or column is used, never stored or written to the sheet
  quality?: QualityFacts;
  // the beta of the symbol (Dataset.betas, app/beta-of.ts withBeta): put on by the viewer for the Low beta rule, never stored
  beta?: number;
  // the TR cells of the position by period (plan personal-perf-columns): put on by the viewer (app/total-return.ts
  // withTr), never stored or written to the sheet
  tr?: Partial<Record<string, TrCellLike>>;
  // the dollars the account of the position is off by in the TR check (app/tr-check.ts withTrOff): its TR cells show ≈;
  // put on by the viewer, never stored
  trOff?: number;
  // every field of the grid row, flattened (key -> value as shown, or the raw value): the "all columns" part
  fields: Record<string, string | number | boolean>;
  // ISO time this position was read (review FT4, 2026-12-08): positions of an account not on the page read (another
  // login, one account chosen on the site) keep their own time through mergeDatasets instead of the newest read's;
  // a copy from before has none and stands for the dataset's builtAt
  asOf?: string;
}

/** the dividends per share of a stock by calendar year ([year, dollars], newest first) and the last day of the data */
export interface AnnualDps { asOf: string; years: Array<[number, number]> }

export interface Dataset {
  version: number;
  builtAt: string; // ISO
  asOf: string | null; // the page's "As of Nov-23-2026 9:37 p.m. ET", as read
  accounts: Account[];
  positions: Position[];
  warnings: string[];
  // daily values per account from Fidelity's BalanceHistory (src/shared/history.ts), since each account opened
  history?: History;
  historyAt?: string; // ISO time of the last BalanceHistory read
  // beta per held symbol (src/shared/beta.ts), collected once a day by the userscript
  betas?: Betas;
  betasAt?: string; // ISO time of the last beta run
  // Fidelity's own investment results per account and standard period (src/shared/performance.ts), read once a day
  performance?: Performance;
  performanceAt?: string; // ISO time of the last read
  // Fidelity's Tax Info YTD summary per tax year and account (src/shared/tax-summary.ts), read along with the other reads
  taxSummary?: TaxSummary;
  taxSummaryAt?: string; // ISO time of the last read
  // the price ranges 1W to 10Y of held funds from Fidelity's own price history (shared/price-ranges.ts), read once a day
  // by the userscript (userscript/ranges-sync.ts): the viewer's third source after the Stocks and ETFs feeds
  ranges?: Record<string, SymbolRanges>;
  rangesAt?: string; // ISO time of the last run
  // the candles D W M Q Y and the old ATH (shared/price-candles.ts candlesOf) built by the same run from the same closes,
  // for the held securities no published feed has: the viewer's last source of the candle columns
  candles?: Record<string, SymbolCandles>;
  // the symbols that run asked for: a symbol added to the list later (bought, or a feed dropped it) is asked for soon
  rangesAsked?: string[];
  // the accounts the grid of this read listed with no row and no money (shared/parse.ts): mergeDatasets drops their old
  // positions; never stored
  emptied?: string[];
}

export const emptyDataset = (builtAt: string): Dataset => ({ version: DATASET_VERSION, builtAt, asOf: null, accounts: [], positions: [], warnings: [] });

// the readable field names (shared/snake.ts): a copy stored or written to the sheet before that naming (todGLPct,
// tod_gl_pct) reads like a new one, so nothing has to be read again from Fidelity for the columns to show
const snakeFields = (p: Position): Position => { const f = p && p.fields && typeof p.fields === 'object' ? fieldNames(p.fields) : p?.fields; return f === p?.fields ? p : { ...p, fields: f }; };

const POSITION_KINDS: readonly string[] = ['position', 'core', 'pending'];
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** one account of a stored copy: its number must be text, the words a missing one reads as empty; anything else is dropped */
export function cleanAccount(v: unknown): Account | null {
  if (!isObject(v) || typeof v.number !== 'string' || !v.number) return null;
  return { ...(v as unknown as Account), number: v.number, name: typeof v.name === 'string' ? v.name : '', group: typeof v.group === 'string' ? v.group : '', asOf: typeof v.asOf === 'string' ? v.asOf : '' };
}

/** one position of a stored copy: account, kind and symbol must be text (the kind one of the three), `fields` an object, else {} */
export function cleanPosition(v: unknown): Position | null {
  if (!isObject(v) || typeof v.account !== 'string' || typeof v.symbol !== 'string' || typeof v.kind !== 'string' || POSITION_KINDS.indexOf(v.kind) < 0) return null;
  return { ...(v as unknown as Position), description: typeof v.description === 'string' ? v.description : '', fields: isObject(v.fields) ? (v.fields as Position['fields']) : {} };
}

/** the userscript's own candles of a stored copy, each through the feed's checks (source fidelity); none = undefined */
function cleanCandles(v: unknown): Record<string, SymbolCandles> | undefined {
  if (!isObject(v)) return undefined;
  const out: Record<string, SymbolCandles> = {};
  Object.keys(v).forEach((k) => { const e = cleanEntry(v[k], 'fidelity'); if (e) out[k] = e; });
  return Object.keys(out).length ? out : undefined;
}

// a stored or received copy; anything else (older layout, junk) is refused
export function parseDataset(json: string): Dataset | null {
  try {
    const d = JSON.parse(json) as Partial<Dataset>;
    if (!d || d.version !== DATASET_VERSION || typeof d.builtAt !== 'string') return null;
    const history = d.history && typeof d.history === 'object' && !Array.isArray(d.history) ? d.history : undefined;
    return { version: d.version, builtAt: d.builtAt, asOf: d.asOf ?? null, accounts: Array.isArray(d.accounts) ? d.accounts.map(cleanAccount).filter((a): a is Account => a !== null) : [], positions: Array.isArray(d.positions) ? d.positions.map(cleanPosition).filter((p): p is Position => p !== null).map(snakeFields) : [], warnings: Array.isArray(d.warnings) ? d.warnings : [], history, historyAt: typeof d.historyAt === 'string' ? d.historyAt : undefined, betas: cleanBetas(d.betas), betasAt: typeof d.betasAt === 'string' ? d.betasAt : undefined, performance: cleanPerf(d.performance), performanceAt: typeof d.performanceAt === 'string' ? d.performanceAt : undefined, taxSummary: cleanTaxSummary(d.taxSummary), taxSummaryAt: typeof d.taxSummaryAt === 'string' ? d.taxSummaryAt : undefined, ranges: cleanRanges(d.ranges), rangesAt: typeof d.rangesAt === 'string' ? d.rangesAt : undefined, candles: cleanCandles(d.candles), rangesAsked: Array.isArray(d.rangesAsked) ? d.rangesAsked.filter((x): x is string => typeof x === 'string') : undefined };
  } catch {
    return null;
  }
}

/**
 * Whether the copied Positions view had the columns of the sector and the dividends on any security row (owner
 * 2026-12-04: "what is wrong with dividends?", "why sector allocation is other only?": the view copied that day showed
 * only the overview columns, so the Dividends card went empty and every position fell into Other)
 */
export function hasViewColumns(ps: readonly Position[]): boolean {
  const rows = ps.filter((p) => p.kind === 'position');
  return !rows.length || rows.some((p) => 'sector' in p.fields || 'ex_date' in p.fields || 'distribution_yield' in p.fields);
}
// the values only such columns give: kept from the previous read of the same position while a view without them is copied
const VIEW_KEYS = ['sector', 'industry', 'marketCap', 'marketCapText', 'distRate', 'secYield', 'estAnnualIncome', 'dividendAmount', 'paymentFrequency', 'exDate', 'payDate'] as const;
/** the new positions with the view's values of their previous copy where the new view does not have them */
function keepViewValues(prev: readonly Position[], next: Position[]): Position[] {
  if (hasViewColumns(next)) return next;
  const old = new Map(prev.map((p) => [`${p.account}|${p.kind}|${p.symbol}`, p] as [string, Position]));
  return next.map((p) => {
    const o = old.get(`${p.account}|${p.kind}|${p.symbol}`);
    if (!o) return p;
    const add: Partial<Position> = {};
    VIEW_KEYS.forEach((k) => { if (p[k] === undefined && o[k] !== undefined) (add as Record<string, unknown>)[k] = o[k]; });
    return Object.keys(add).length ? { ...p, ...add } : p;
  });
}

/** below this a stored account counts as empty (shared/model.ts mergeDatasets) */
export const EMPTY_ACCOUNT_USD = 1;

// A read of one page may hold only some accounts (one account selected on the site): the accounts it holds replace
// theirs, the others are kept from the previous copy (the accounts of another login read in this browser among them).
// One exception: an account the read's list no longer shows and that was last seen with less than $1 is gone, with its
// positions. Fidelity stops listing an account once it is emptied (owner 2026-12-08: "Cash acc has no money at all, why
// we have 0.01$?": its last copy, $0.01 in the money market, stayed on for days after the site dropped it); an account
// with money is never dropped this way, and an empty one of another login comes back with that login's next read.
// An account the grid lists with no rows and no money is read too: its old positions and totals go. One the read knows only
// from the sidebar says nothing about its positions
export function mergeDatasets(prev: Dataset | null, next: Dataset): Dataset {
  if (!prev) return next;
  const listed = new Set(next.accounts.map((a) => a.number));
  const gone = new Set(listed.size ? prev.accounts.filter((a) => !listed.has(a.number) && Math.abs(a.balance ?? 0) < EMPTY_ACCOUNT_USD).map((a) => a.number) : []);
  const emptied = new Set(next.emptied ?? []);
  const fresh = new Set(next.positions.map((p) => p.account).concat(next.accounts.filter((a) => next.positions.some((p) => p.account === a.number)).map((a) => a.number), next.emptied ?? []));
  const accounts = new Map(prev.accounts.filter((a) => !gone.has(a.number)).map((a) => [a.number, a]));
  next.accounts.forEach((a) => accounts.set(a.number, emptied.has(a.number) ? a : { ...accounts.get(a.number), ...a }));
  const positions = prev.positions.filter((p) => !fresh.has(p.account) && !gone.has(p.account)).concat(keepViewValues(prev.positions, next.positions));
  const history = prev.history || next.history ? mergeHistory(prev.history, next.history) : undefined;
  const historyAt = [prev.historyAt, next.historyAt].filter(Boolean).sort().pop();
  // the betas and the price ranges come from their own daily runs, a read of the grid has none: the stored ones stay
  const { emptied: _emptied, ...read } = next;
  return { ...read, accounts: Array.from(accounts.values()), positions, history, historyAt, betas: next.betas ?? prev.betas, betasAt: next.betasAt ?? prev.betasAt, performance: next.performance ?? prev.performance, performanceAt: next.performanceAt ?? prev.performanceAt, taxSummary: next.taxSummary ?? prev.taxSummary, taxSummaryAt: next.taxSummaryAt ?? prev.taxSummaryAt, ranges: next.ranges ?? prev.ranges, rangesAt: next.rangesAt ?? prev.rangesAt, candles: next.candles ?? prev.candles, rangesAsked: next.rangesAsked ?? prev.rangesAsked };
}

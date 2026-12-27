/// <reference lib="esnext" />
// What every Positions column shows as text and the exact number behind it: the input of the type detection, the typed
// sort and the column filters (src/shared/typed-columns.ts). The table draws its cells itself (colours, the range bar);
// a column with no entry here reads its own field of the position, so a new column sorts and filters with no extra code
import { adjustedCost, dividendGrowth, fdYield, yieldOnCost } from './dividend-columns';
import type { Position } from '../../shared/model';
import { MARKET_CAP_RANGES } from '../../shared/named-ranges';
import { parseCellValue } from '../../shared/filter-engine';
import { columnTypes, sortRows, type ColumnType, type TypedColumn } from '../../shared/typed-columns';
import { DASH, bigNum, bigUsd, capMoney, pct, qty, signedPct, signedQty, signedUsd, signedUsdPct, siteDate, usd } from './format';
import { dripMin, dripMinAdj, dripMinAdjUsd, rowDrip, rowDripAdj, rowDripAdjUsd } from './drip';
import { rangePos, windowPct } from './ranges-view';
import { RANGE_WINDOWS, type RangeWindow } from '../../shared/price-ranges';
import { athPct, levelPct, sweepRank, sweeps, sweepText, type Timeframe } from '../../shared/price-candles';
import { candleToday } from './price-candles';
import type { MergeKind } from './merge';
import { badgeText, etfField, isEtfKey } from '../../shared/etf-profile';
import { buyField, isBuyKey, FLAGS_FIELD, STOPS_FIELD, TAGS_FIELD } from '../../shared/criteria-columns';
import { csField, isCsKey, measureOf } from '../../shared/compounders';
import { QUALITY_KEYS, isQualityKey, qualityColumn } from './quality-columns';
import { computedKind, computedValue } from '../../shared/compounder-score';
import { TR_PERIODS, type TrPeriod } from './total-return';
import { rateText, rateValue, type RateKind } from './rate-text';

type Cell = Omit<TypedColumn<Position>, 'key'>;

/**
 * Every other column of Fidelity's own positions view (owner 2026-11-24: "I see that we have not all columns as we have in
 * Fidelity, cant you add them all?"): the grid row already carries their values (Position.fields), so each is one field
 * shown in one format. They come hidden at first (NEW_COLUMN_KEYS), the columns window turns them on. Percents are in
 * percent units as Fidelity gives them; a flag shows as ✓ or nothing
 */
type FieldFormat = 'usd' | 'signedUsd' | 'pct' | 'signedPct' | 'num' | 'int' | 'big' | 'date' | 'text' | 'flag' | 'stars';
export type FieldGroup = 'acct' | 'quote' | 'div' | 'fund' | 'perf' | 'other';
// `since`: the columns list version that added it (prefs COLUMNS_V): a choice saved before that version gets it hidden once.
// `merge`: how the column joins a ticker's rows of several accounts (app/merge.ts): the quotes, fundamentals and returns
// are the security's own (static); the average cost is worked out again from the summed cost and shares; the account
// type has no meaning over several accounts (blank); the cost method and the holding type are the account's own settings,
// shown only when every account agrees; shares on loan show when they are on loan in any account (owner 2026-11-25:
// "loaned should show yes if loaned in any account")
interface FieldColumn { key: string; field: string; format: FieldFormat; group: FieldGroup; merge: MergeKind; sortBy?: string; since?: number; kept?: 'dividendAmount' }
export const FIELD_COLUMNS: FieldColumn[] = [
  { key: 'avgCost', field: 'cost_basis_per_share', format: 'usd', group: 'acct', merge: 'recomputed' },
  { key: 'acctType', field: 'meta_account_type', format: 'text', group: 'acct', merge: 'blank' },
  { key: 'costMethod', field: 'meta_cost_basis_type', format: 'text', group: 'acct', merge: 'agree' },
  { key: 'hardToBorrow', field: 'is_hard_to_borrow', format: 'flag', group: 'acct', merge: 'static' },
  { key: 'lastChange', field: 'last_price_change', format: 'signedUsd', group: 'quote', merge: 'static' },
  { key: 'lastChangePct', field: 'last_price_change_pct', format: 'signedPct', group: 'quote', merge: 'static' },
  { key: 'open', field: 'open_price', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'prevClose', field: 'last_price_previous_close', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'bid', field: 'bid_price', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'bidSize', field: 'bid_size', format: 'int', group: 'quote', merge: 'static' },
  { key: 'ask', field: 'ask_price', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'askSize', field: 'ask_size', format: 'int', group: 'quote', merge: 'static' },
  { key: 'volume', field: 'volume', format: 'int', group: 'quote', merge: 'static' },
  { key: 'avgVolume10', field: 'average_volume_10_day', format: 'big', group: 'quote', merge: 'static' },
  { key: 'avgVolume90', field: 'average_volume_90_day', format: 'big', group: 'quote', merge: 'static' },
  { key: 'high52Price', field: 'week_52_high', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'low52Price', field: 'week_52_low', format: 'usd', group: 'quote', merge: 'static' },
  { key: 'high52Date', field: 'year_high_date', format: 'date', group: 'quote', merge: 'static' },
  { key: 'low52Date', field: 'year_low_date', format: 'date', group: 'quote', merge: 'static' },
  { key: 'volatility30', field: 'volatility_30_day', format: 'pct', group: 'quote', merge: 'static' },
  { key: 'volatility250', field: 'volatility_250_day', format: 'pct', group: 'quote', merge: 'static' },
  { key: 'dividendAmount', field: 'dividend_amount', format: 'usd', group: 'div', merge: 'static', kept: 'dividendAmount' },
  { key: 'peRatio', field: 'pe_ratio', format: 'num', group: 'fund', merge: 'static' },
  { key: 'shortPct', field: 'pct_float', format: 'pct', group: 'fund', merge: 'static' },
  { key: 'shortInterest', field: 'short_interest', format: 'big', group: 'fund', merge: 'static' },
  { key: 'shortRatio', field: 'short_interest_ratio', format: 'num', group: 'fund', merge: 'static' },
  { key: 'sharesOut', field: 'shares_outstanding', format: 'big', group: 'fund', merge: 'static' },
  { key: 'earningsDate', field: 'earnings_announcement_date', format: 'date', group: 'fund', merge: 'static' },
  { key: 'analystRating', field: 'equity_summary_rating', format: 'text', group: 'fund', sortBy: 'equity_summary_score', merge: 'static' },
  { key: 'industry', field: 'industry', format: 'text', group: 'fund', merge: 'static' },
  { key: 'subIndustry', field: 'sub_industry', format: 'text', group: 'fund', merge: 'static' },
  { key: 'morningstar', field: 'morningstar_rate', format: 'stars', group: 'fund', merge: 'static' },
  { key: 'morningstarCategory', field: 'morningstar_category', format: 'text', group: 'fund', merge: 'static' },
  { key: 'expenseGross', field: 'expense_ratio_gross', format: 'pct', group: 'fund', merge: 'static' },
  { key: 'expenseNet', field: 'expense_ratio_net', format: 'pct', group: 'fund', merge: 'static' },
  { key: 'returnYtd', field: 'ytd_daily', format: 'signedPct', group: 'perf', merge: 'static' },
  { key: 'return1y', field: 'one_year', format: 'signedPct', group: 'perf', merge: 'static' },
  { key: 'return3y', field: 'three_year', format: 'signedPct', group: 'perf', merge: 'static' },
  { key: 'return5y', field: 'five_year', format: 'signedPct', group: 'perf', merge: 'static' },
  { key: 'return10y', field: 'ten_year', format: 'signedPct', group: 'perf', merge: 'static' },
  { key: 'cusip', field: 'symbol_cusip', format: 'text', group: 'other', merge: 'static' },
  { key: 'securityType', field: 'meta_security_type', format: 'text', group: 'other', merge: 'static' },
  { key: 'optionable', field: 'is_optionable', format: 'flag', group: 'other', merge: 'static' },
  { key: 'currency', field: 'currency', format: 'text', group: 'other', merge: 'static' },
  // version 3 (owner 2026-11-25: "it also has some other stuff we can add")
  { key: 'distRateDate', field: 'distribution_yield_date', format: 'date', group: 'div', since: 3, merge: 'static' },
  { key: 'secYieldDate', field: 'sec_yield_date', format: 'date', group: 'div', since: 3, merge: 'static' },
  { key: 'volatility10', field: 'volatility_10_day', format: 'pct', group: 'quote', since: 3, merge: 'static' },
  { key: 'volatility60', field: 'volatility_60_day', format: 'pct', group: 'quote', since: 3, merge: 'static' },
  { key: 'volatility90', field: 'volatility_90_day', format: 'pct', group: 'quote', since: 3, merge: 'static' },
  { key: 'volatility120', field: 'volatility_120_day', format: 'pct', group: 'quote', since: 3, merge: 'static' },
  { key: 'prevShortInterest', field: 'previous_short_interest', format: 'big', group: 'fund', since: 3, merge: 'static' },
  { key: 'industryGroup', field: 'industry_group', format: 'text', group: 'fund', since: 3, merge: 'static' },
  { key: 'news', field: 'headline_time_text', format: 'text', group: 'other', sortBy: 'headline_time', since: 3, merge: 'static' },
  { key: 'holdingType', field: 'meta_holding_type', format: 'text', group: 'other', since: 3, merge: 'agree' },
  { key: 'loaned', field: 'is_loaned', format: 'flag', group: 'other', since: 3, merge: 'any' },
  // not Fidelity's grid: filled by the viewer from the marked dividend payments of the year (app/qualified.ts). Shown
  // from the start (owner 2026-11-28 asked to see it on Positions): `since` 8 keeps it out of the hidden lists below
  { key: 'qualifiedDiv', field: 'dividends_qualified', format: 'text', group: 'div', since: 8, merge: 'static' },
];

/** the columns added after the owner's own view, by the version that added them: hidden until turned on */
export const NEW_COLUMNS_BY_V: Record<number, string[]> = {
  2: ['todayGlBoth', 'totalGlBoth', 'dayRange'].concat(FIELD_COLUMNS.filter((c) => !c.since || c.since === 2).map((c) => c.key)),
  3: FIELD_COLUMNS.filter((c) => c.since === 3).map((c) => c.key),
  // owner 2026-11-25: "add two more columns disabled by default ... called Min. DRIP and Min. DRIP $"
  4: ['dripMin', 'dripMinUsd'],
  // owner 2026-11-25: "also add adjusted columns: Adj. DRIP $ and Adj. min. DRIP $"
  5: ['dripAdjUsd', 'dripMinAdjUsd'],
  // owner 2026-11-27: the shares of the adjusted order ("should we use Adj. DRIP?")
  6: ['dripAdj'],
  // owner 2026-11-27: the shares of the adjusted threshold
  7: ['dripMinAdj'],
  // owner 2026-12-07 (plan swing-low-screener): the candle levels PDL % ... PYH %, ATH % and Sweep, hidden until turned on
  15: ['pdlPct', 'pdhPct', 'pwlPct', 'pwhPct', 'pmlPct', 'pmhPct', 'pqlPct', 'pqhPct', 'pylPct', 'pyhPct', 'athPct', 'sweep'],
};
/**
 * The columns taken out of the table for good: a saved choice that still lists one loads without it (owner 2026-12-09:
 * "we want to remove F column in positions for fundamentals, and instead we want to have clickable tickers", ui/TickerButton.tsx)
 */
export const REMOVED_COLUMNS: readonly string[] = ['fundamentals'];
/** 52W range %: where the last price sits in our own 1Y range of daily closes, the 1Y window of the range columns */
export const RANGE52_PCT = 'range52Pct';
/**
 * The column of each price range window (app/price-ranges.ts), our own columns right after the DRIPs in ascending order
 * (owner 2026-12-07: "its position should be in agreed with other our custom ranges and be in proper asc column locations
 * order"): the 1Y window is 52W range %, the same window, so there is no separate 1Y column (it was `range1y` until
 * columns version 14, REPLACED_COLUMNS_BY_V)
 */
export const RANGE_KEYS: Record<RangeWindow, string> = { '1W': 'range1w', '1M': 'range1m', '1Q': 'range1q', '6M': 'range6m', '1Y': RANGE52_PCT, '2Y': 'range2y', '3Y': 'range3y', '5Y': 'range5y', '10Y': 'range10y' };
const RANGE_KEY_LIST: string[] = RANGE_WINDOWS.map((w) => RANGE_KEYS[w]);
/** a price range column (52W range % among them): its data is read only while one is shown, sorted by or filtered (ui/useFeed.ts) */
export const isRangeKey = (key: string): boolean => RANGE_KEY_LIST.indexOf(key) >= 0;
/**
 * The candle level columns (owner 2026-12-07, plan swing-low-screener section 0): `P<tf>L %` and `P<tf>H %`, the last price
 * against the previous day's, week's, month's, quarter's and year's lowest and highest daily close, in that order
 */
type LevelTf = Timeframe;
export const LEVEL_COLUMNS: ReadonlyArray<{ key: string; tf: LevelTf; side: 'L' | 'H' }> = (['D', 'W', 'M', 'Q', 'Y'] as LevelTf[]).reduce<Array<{ key: string; tf: LevelTf; side: 'L' | 'H' }>>(
  (all, tf) => all.concat([{ key: `p${tf.toLowerCase()}lPct`, tf, side: 'L' }, { key: `p${tf.toLowerCase()}hPct`, tf, side: 'H' }]), []);
export const ATH_COL = 'athPct';
export const SWEEP_COL = 'sweep';
/**
 * The TR columns (plan personal-perf-columns section 7.3): for each period of TR_PERIODS in order its percent and its
 * dollars, `tr<P>Pct` and `tr<P>Usd`, <P> Summary's id of the period in lower case with a first letter in upper case
 * (trWtdPct, tr1wPct, tr6mtdPct, tr3qPct for 9M/3Q, trAllPct)
 */
export const TR_KEYS: ReadonlyArray<{ key: string; period: TrPeriod; unit: 'pct' | 'usd' }> = TR_PERIODS.reduce<Array<{ key: string; period: TrPeriod; unit: 'pct' | 'usd' }>>((all, period) => {
  const id = /^[A-Za-z]/.test(period) ? period.charAt(0).toUpperCase() + period.slice(1).toLowerCase() : period.toLowerCase();
  return all.concat([{ key: `tr${id}Pct`, period, unit: 'pct' }, { key: `tr${id}Usd`, period, unit: 'usd' }]);
}, []);
/** the period of a TR column, null for any other key; Adjusted CB takes its dividends from All */
export const trPeriodOf = (key: string): TrPeriod | null => TR_KEYS.find((c) => c.key === key)?.period ?? ratePeriodOf(key) ?? (key === 'adjCost' ? 'All' : null);
/** the periods of the XIRR and TWR columns: a year and longer. In a shorter one a yearly rate says nothing, and the money's own return of the span is what `<period> TR %` shows */
export const RATE_PERIODS: readonly TrPeriod[] = ['1Y', '2Y', '3Y', '5Y', '10Y', 'All'];
/** the XIRR and TWR columns, `xirr<P>` and `twr<P>`: xirr1y, twr1y, ... xirrAll, twrAll */
export const RATE_KEYS: ReadonlyArray<{ key: string; period: TrPeriod; kind: RateKind }> = RATE_PERIODS.reduce<Array<{ key: string; period: TrPeriod; kind: RateKind }>>(
  (all, period) => all.concat((['xirr', 'twr'] as RateKind[]).map((kind) => ({ key: `${kind}${period === 'All' ? period : period.toLowerCase()}`, period, kind }))), []);
/** the period of an XIRR or TWR column, null for any other key */
export const ratePeriodOf = (key: string): TrPeriod | null => RATE_KEYS.find((c) => c.key === key)?.period ?? null;
/** the TR columns of every period but All (plan personal-perf-columns section 9, PR 3): they need the daily closes */
const TR_PERIOD_KEYS: string[] = TR_KEYS.filter((c) => c.period !== 'All').map((c) => c.key);
// version 18 (owner 2026-12-14, plan personal-perf-columns PR 3): the 32 columns of the other 16 periods, hidden until
// turned on, like All TR since version 17 ("I will enable them only manually, not by default")
NEW_COLUMNS_BY_V[18] = TR_PERIOD_KEYS;
// version 19 (owner 2026-12-22: "i also want to have xirr column in portfolio, if we can lets also add twr column"): the XIRR
// and TWR columns, hidden until turned on like every TR column
NEW_COLUMNS_BY_V[19] = RATE_KEYS.map((c) => c.key);
// versions 20 and 21 (owner 2026-12-22: "do we have AVG cost basis, Adjusted CB, FD Yield, YoC, AVG DGR, Min DGR columns?"):
// the dividend columns the app works out (app/dividend-columns.ts), hidden until turned on; two versions, as they stand in two places
const DGR_KEYS = ['avgDgr5y', 'minDgr5y'];
const YIELD_KEYS = ['fdYield', 'yoc'].concat(DGR_KEYS);
/** a column of the dividend growth: the yearly dividends are read only while one is used */
export const isDgrKey = (key: string): boolean => DGR_KEYS.indexOf(key) >= 0;
export const ADJ_COST = 'adjCost';
NEW_COLUMNS_BY_V[20] = YIELD_KEYS;
NEW_COLUMNS_BY_V[21] = [ADJ_COST];
NEW_COLUMNS_BY_V[22] = QUALITY_KEYS.slice();
const CANDLE_KEY_LIST: string[] = LEVEL_COLUMNS.map((c) => c.key).concat(ATH_COL, SWEEP_COL);
/** a candle column (the levels, ATH %, Sweep): its data is read only while one is shown, sorted by or filtered (ui/useFeed.ts) */
export const isCandleKey = (key: string): boolean => CANDLE_KEY_LIST.indexOf(key) >= 0;
// the nine range columns as columns version 12 added them, 1Y as `range1y` (the lists below are history: never rebuilt
// from RANGE_KEYS, which has 52W range % in that place now)
const RANGES_V12 = ['range1w', 'range1m', 'range1q', 'range6m', 'range1y', 'range2y', 'range3y', 'range5y', 'range10y'];
/**
 * The columns that move right after another one in a view saved before that version, shown or hidden as they were (owner
 * 2026-12-06: "existing 52w $ must be also moved near to our columns", the new 52w % beside it, both after the DRIPs)
 */
export const MOVED_COLUMNS_BY_V: Record<number, { keys: string[]; after?: string; before?: string }> = {
  10: { keys: ['high52', 'high52Pct'], after: 'dripAdj' },
  // owner 2026-12-06, the same day: 52w % removed, the 52-week range back among Fidelity's columns after Market cap
  11: { keys: ['high52'], after: 'marketCap' },
  // owner 2026-12-06: the price ranges 1W to 10Y "right below" the DRIP columns, shown (plan price-ranges D5)
  12: { keys: RANGES_V12, after: 'dripAdj' },
  // owner 2026-12-07: "implement 52W range % and that must be enabled by default", where the 52W range stands, shown
  13: { keys: [RANGE52_PCT], before: 'high52' },
  // owner 2026-12-14 (plan personal-perf-columns): All TR % and All TR $ shown, right after Sweep
  16: { keys: ['trAllPct', 'trAllUsd'], after: 'sweep' },
  // owner 2026-12-14 (plan personal-perf-columns PR 3): the TR columns of the other periods right before All TR %, the
  // order of Summary's period chips (WTD ... 10Y, then All)
  18: { keys: TR_PERIOD_KEYS, before: 'trAllPct' },
  // owner 2026-12-22: XIRR and TWR right after the TR columns
  19: { keys: RATE_KEYS.map((c) => c.key), after: 'trAllUsd' },
  20: { keys: YIELD_KEYS, after: 'distRate' },
  21: { keys: [ADJ_COST], after: 'costBasisTotal' },
  // owner 2026-12-25: the quality columns, the last of our own ones, hidden until turned on
  22: { keys: QUALITY_KEYS.slice(), before: 'todayGlPct' },
};
/**
 * A column that takes the place of another one in a view saved before that version (owner 2026-12-07): 52W range % goes
 * where 1Y range stood among our ranges and 1Y range is gone. Without 1Y range in the saved order it goes after the
 * nearest shorter window there, else before the nearest longer one. A view that showed 1Y range shows 52W range %; a
 * hidden 1Y range hides nothing. A sort, filter or type of 1Y range moves to 52W range % (the same numbers)
 */
export interface ReplacedColumn { from: string; to: string; after: string[]; before: string[] }
export const REPLACED_COLUMNS_BY_V: Record<number, ReplacedColumn[]> = {
  14: [{ from: 'range1y', to: RANGE52_PCT, after: ['range6m', 'range1q', 'range1m', 'range1w'], before: ['range2y', 'range3y', 'range5y', 'range10y'] }],
};
/**
 * The columns hidden once in a view saved before that version; a later choice of the owner is kept (owner 2026-12-07:
 * "disable 52W range we currently have on fidelity from our positions view", "all other interval ranges should not be
 * enabled by default"): Fidelity's 52W range and the nine range columns 1W to 10Y of that day, still in the columns window
 */
export const HIDDEN_COLUMNS_BY_V: Record<number, string[]> = {
  13: ['high52'].concat(RANGES_V12),
  // owner 2026-12-14: "Скрыть столбцы All TR in general, I will enable them only manually, not by default"
  17: ['trAllPct', 'trAllUsd'],
};
const GONE_KEYS: string[] = Object.keys(REPLACED_COLUMNS_BY_V).reduce<string[]>((all, v) => all.concat(REPLACED_COLUMNS_BY_V[Number(v)]!.map((r) => r.from)), []);
const HIDDEN_ONCE_KEYS: string[] = Object.keys(HIDDEN_COLUMNS_BY_V).map(Number).sort((a, b) => a - b).reduce<string[]>((all, v) => all.concat(HIDDEN_COLUMNS_BY_V[v]!), []).filter((k) => GONE_KEYS.indexOf(k) < 0);
export const NEW_COLUMN_KEYS: string[] = Object.keys(NEW_COLUMNS_BY_V).map(Number).sort((a, b) => a - b).reduce<string[]>((all, v) => all.concat(NEW_COLUMNS_BY_V[v]!), []);
/**
 * What a new browser hides (owner 2026-11-27: "Adj will be used for regular columns ... Non-adj ... which we won't be
 * adding by default"; owner 2026-12-12: "by default DRIP should not be enabled"): every later column, the adjusted DRIP
 * pair included, and the two plain DRIP calculations; and the columns hidden since a version (HIDDEN_COLUMNS_BY_V: Fidelity's 52W range, the
 * range columns but 52W range %)
 */
export const DEFAULT_HIDDEN: string[] = NEW_COLUMN_KEYS.concat(['drip', 'dripUsd'], HIDDEN_ONCE_KEYS);

const num0 = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** the raw value of a field column; `kept`: the number the position keeps when the read's view had no such field */
const rawField = (p: Position, c: FieldColumn, field: string): unknown => p.fields[field] ?? (c.kept ? p[c.kept] : undefined);
/** the number behind a field column (its own field, or the one it sorts by) */
export const fieldValue = (p: Position, c: FieldColumn): number | undefined => num0(rawField(p, c, c.sortBy ?? c.field));
/** a field column's cell as shown */
export function fieldText(p: Position, c: FieldColumn): string {
  const v = rawField(p, c, c.field);
  if (v === undefined || v === null || v === '') return '';
  const n = num0(v);
  switch (c.format) {
    case 'usd': return n === undefined ? '' : usd(n);
    case 'signedUsd': return n === undefined ? '' : signedUsd(n);
    case 'pct': return n === undefined ? '' : pct(n);
    case 'signedPct': return n === undefined ? '' : signedPct(n);
    case 'num': return n === undefined ? '' : n.toFixed(2);
    case 'int': return n === undefined ? '' : Math.round(n).toLocaleString('en-US');
    case 'big': return n === undefined ? '' : bigNum(n);
    case 'date': return siteDate(String(v)) === DASH ? String(v) : siteDate(String(v));
    case 'flag': return v === true ? '✓' : '';
    case 'stars': return n === undefined ? '' : '★'.repeat(Math.max(0, Math.min(5, Math.round(n))));
    default: return String(v);
  }
}

/** a number shown through one of the formats ($, %, shares) */
const num = (f: (p: Position) => number | undefined, text: (n: number | undefined) => string): Cell => ({ text: (p) => text(f(p)), value: f });

/** a dividend number where nothing means none: "--" shows as "--" but sorts and filters as 0, among the zeroes (owner
 * 2026-12-05 on Dist. rate: "all zeroes and -- have same meaning"); the ascending order starts with them */
const none0 = (f: (p: Position) => number | undefined, text: (n: number | undefined) => string): Cell => ({ text: (p) => text(f(p)), value: (p) => f(p) ?? 0 });

const inRange = (p: Position): number | undefined => { const r = rangePos(p); return r === null ? undefined : r * 100; };
const inWindow = (w: RangeWindow) => (p: Position): number | undefined => windowPct(p, w) ?? undefined;

// Word columns (the text, flag and stars fields, Type, Sector, Industry, Frequency, ...) are text whatever the cells look like: a number, percent, money or
// date type, saved earlier or picked with the badge, is ignored, so the pick list of their few values stays (ui/TypedHead).
// `news` holds Fidelity's time words ("3h ago"), which may read as dates: it keeps the detection
const WORD_TYPES: readonly ColumnType[] = ['string'];
const FREQUENCY_TYPES: readonly ColumnType[] = ['string', 'frequency'];
const DATED_WORDS = ['news'];
const CELLS: Record<string, Cell> = {
  // the ticker first, so the order is by ticker; the name is in it for the search (owner 2026-11-24: symbol or name)
  symbol: { text: (p) => `${p.symbol} ${p.description}`.trim() },
  drip: num((p) => rowDrip(p)?.shares, signedQty),
  dripUsd: num((p) => rowDrip(p)?.usd, signedUsd),
  dripMin: num((p) => dripMin(p)?.shares, qty),
  dripMinUsd: num((p) => dripMin(p)?.usd, usd),
  dripAdj: num((p) => rowDripAdj(p)?.shares, signedQty),
  dripAdjUsd: num((p) => rowDripAdjUsd(p) ?? undefined, signedUsd),
  dripMinAdj: num((p) => dripMinAdj(p)?.shares, qty),
  dripMinAdjUsd: num((p) => dripMinAdjUsd(p) ?? undefined, usd),
  todayGlPct: num((p) => p.todayGlPct, signedPct),
  todayGl: num((p) => p.todayGl, signedUsd),
  totalGlPct: num((p) => p.totalGlPct, signedPct),
  totalGl: num((p) => p.totalGl, signedUsd),
  costBasisTotal: num((p) => p.costBasisTotal, usd),
  adjCost: { ...num(adjustedCost, usd), type: 'currency' },
  currentValue: num((p) => p.currentValue, usd),
  quantity: num((p) => p.quantity, qty),
  lastPrice: num((p) => p.lastPrice, usd),
  percentOfAccount: num((p) => p.percentOfAccount, pct),
  distRate: none0((p) => p.distRate, pct),
  fdYield: { ...none0(fdYield, pct), type: 'percent' },
  yoc: { ...none0(yieldOnCost, pct), type: 'percent' },
  // an own type: until the yearly dividends are read every cell is empty and would read as text
  avgDgr5y: { ...num((p) => dividendGrowth(p.dps)?.avg, signedPct), type: 'percent' },
  minDgr5y: { ...num((p) => dividendGrowth(p.dps)?.min, signedPct), type: 'percent' },
  secYield: none0((p) => p.secYield, pct),
  estAnnualIncome: none0((p) => p.estAnnualIncome, usd),
  paymentFrequency: { text: (p) => p.paymentFrequency ?? '', allowed: FREQUENCY_TYPES },
  // money, also when Fidelity gave only its words ("Large cap ($234.93B)"): the number in them counts
  marketCap: { text: (p) => (p.marketCap !== undefined ? bigUsd(p.marketCap) : capMoney(p.marketCapText)), value: (p) => p.marketCap ?? parseCellValue(capMoney(p.marketCapText), 'currency'), namedRanges: MARKET_CAP_RANGES },
  // the 52-week range is where the last price sits in it, 0% = at the low, 100% = at the high
  high52: num(inRange, pct),
  exDate: { text: (p) => siteDate(p.exDate) },
  payDate: { text: (p) => siteDate(p.payDate) },
  sector: { text: (p) => p.sector ?? '', allowed: WORD_TYPES },
  // the ($ and %) pairs of Fidelity, sorted by the dollars
  todayGlBoth: { text: (p) => (p.todayGl === undefined ? '' : signedUsdPct(p.todayGl, p.todayGlPct)), value: (p) => p.todayGl },
  totalGlBoth: { text: (p) => (p.totalGl === undefined ? '' : signedUsdPct(p.totalGl, p.totalGlPct)), value: (p) => p.totalGl },
  dayRange: { text: (p) => { const lo = num0(p.fields.day_range_low); const hi = num0(p.fields.day_range_high); return lo === undefined || hi === undefined ? '' : `${usd(lo)} - ${usd(hi)}`; }, value: (p) => num0(p.fields.day_range_low) },
};
// the price ranges (52W range % the 1Y one): where the last price sits in each window, 0..100%, "--" and empty cells last
RANGE_WINDOWS.forEach((w) => { CELLS[RANGE_KEYS[w]] = num(inWindow(w), pct); });
// the candle levels: the last price against the previous candle's lowest or highest close, minus = under it now; ATH %
// never above 0; "--" and empty cells last (shared/price-candles.ts)
LEVEL_COLUMNS.forEach((c) => { CELLS[c.key] = num((p) => levelPct(p.candles, c.tf, c.side, p.lastPrice, candleToday()).value ?? undefined, signedPct); });
CELLS[ATH_COL] = num((p) => athPct(p.candles, p.lastPrice, candleToday()).value ?? undefined, signedPct);
// the Sweep chips, the text exactly as the cell shows them (the widths are measured from it); A to Z = the strongest first
CELLS[SWEEP_COL] = { text: (p) => sweepText(sweeps(p.candles, candleToday())), rank: (p) => -sweepRank(sweeps(p.candles, candleToday())), type: 'string' };
// the TR columns: the cell of the period, put on by the viewer (app/total-return.ts withTr); "--" and empty cells last
TR_KEYS.forEach((c) => {
  CELLS[c.key] = c.unit === 'pct' ? num((p) => p.tr?.[c.period]?.pct ?? undefined, signedPct) : num((p) => p.tr?.[c.period]?.usd ?? undefined, signedUsd);
});
// the XIRR and TWR columns: a number under a year carries its days in the text, so the type is set, not read from it
RATE_KEYS.forEach((c) => {
  CELLS[c.key] = { text: (p) => rateText(p.tr?.[c.period]?.rates, c.kind), value: (p) => rateValue(p.tr?.[c.period]?.rates, c.kind) ?? undefined, type: 'percent' };
});
FIELD_COLUMNS.forEach((c) => { CELLS[c.key] = { text: (p) => fieldText(p, c), value: (p) => fieldValue(p, c), ...((c.format === 'text' || c.format === 'flag' || c.format === 'stars') && !DATED_WORDS.includes(c.key) ? { allowed: WORD_TYPES } : {}) }; });

const fieldOf = (p: Position, key: string): string | number | boolean | undefined => (p as unknown as Record<string, string | number | undefined>)[key] ?? p.fields[key];

/**
 * A buy criteria column (shared/criteria-columns.ts): the integer, group sum, rank or red flag count of the position's row in
 * the published file as a number, the stops, tags and red flags as the text the cell shows; an N/A or no row is an empty cell
 * (a filter fails it unless it ends with `,?`)
 */
function buyColumn(key: string): TypedColumn<Position> {
  const field = buyField(key);
  const asText = field === FLAGS_FIELD || field === STOPS_FIELD || field === TAGS_FIELD;
  if (asText) return { key, text: (p) => (field === FLAGS_FIELD ? p.buy?.flags : field === STOPS_FIELD ? p.buy?.stops : p.buy?.tags) ?? '', type: 'string' };
  const value = (p: Position): number | undefined => { const v = p.buy?.fields[field]; return typeof v === 'number' && Number.isFinite(v) ? v : undefined; };
  return { key, text: (p) => { const v = value(p); return v === undefined ? '' : String(v); }, value, type: 'number' };
}

/** An ETF strategy column (shared/etf-profile.ts): the badge ids as words, an unchecked one with `?`; no badges is empty */
function etfColumn(key: string): TypedColumn<Position> {
  const field = etfField(key);
  return { key, text: (p) => (field && p.etf ? badgeText(p.etf[field]) : ''), type: 'string', allowed: WORD_TYPES };
}

/** A compounder column (shared/compounders.ts): the level or the value of the position's row as a number; no data or no row is an empty cell */
function compounderColumn(key: string, keepNa: boolean): TypedColumn<Position> {
  const kind = computedKind(key);
  if (kind) {
    // the computed columns (shared/compounder-score.ts): the mode is the N/A switch of this column's own filter
    const calc = (p: Position): number | undefined => computedValue(kind, p.compounder?.fields, (p.compounder?.levelIds ?? []).map((id) => ({ id })), keepNa);
    return { key, text: (p) => { const v = calc(p); return v === undefined ? '' : String(Math.round(v * 100) / 100); }, value: calc, type: 'number' };
  }
  const field = csField(key);
  const value = (p: Position): number | undefined => measureOf(p.compounder?.fields, field);
  return { key, text: (p) => { const v = value(p); return v === undefined ? '' : String(v); }, value, type: 'number' };
}

/** the typed column of a Positions key */
export function positionColumn(key: string, keepNa = false): TypedColumn<Position> {
  if (isBuyKey(key)) return buyColumn(key);
  if (isEtfKey(key)) return etfColumn(key);
  if (isQualityKey(key)) return qualityColumn(key);
  if (isCsKey(key)) return compounderColumn(key, keepNa);
  const cell = CELLS[key];
  if (cell) return { key, ...cell };
  return { key, text: (p) => { const v = fieldOf(p, key); return v === undefined || v === DASH ? '' : String(v); }, value: (p) => { const v = fieldOf(p, key); return typeof v === 'number' ? v : undefined; } };
}

/** the positions in the order of one column, by its detected type unless `type` says otherwise; empty cells last */
export function sortPositions(ps: Position[], key: string, dir: 1 | -1, type?: ColumnType, keepNa = false): Position[] {
  const col = positionColumn(key, keepNa);
  return sortRows(ps, col, type ?? columnTypes([col], ps).types[key]!, dir);
}

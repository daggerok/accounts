/// <reference lib="esnext" />
// Top dividend stocks by rating (owner 2026-12-21): every stock of the Stocks universe is judged by the criteria of the
// owner's screens. Pure rules, no DOM; ui/DividendRating.tsx draws them.
// - a criterion is a field, a direction and a border: the owner's threshold, or "our variant" (the median of the stocks that
//   have the field: the better half passes) where the screens gave none
// - only dividend payers are on the page (owner 2026-12-24): `payersOf` drops every other stock before anything is counted, so
//   the medians, the dark-green cuts, the counter, the search and the sector list are about payers only
// - four colours per cell: red fails, yellow almost (within `yellow` of the border on the failing side), light green meets,
//   dark green beats (in the better `dark` share of all stocks); no data = no colour. Only light and dark green pass
// - rating = 100 * passed / counted criteria; a criterion with no data for the stock counts as not passed; a criterion no
//   stock has data for is left out of the count altogether (automatic)
import { parseCriteria } from '../../shared/criteria';

export type Dir = 'above' | 'below';
export type Cell = 'red' | 'yellow' | 'light' | 'dark';
/** where a field is read: the Stocks `criteria.json`, the `values` part of compounders-scores, or its `rating` part (the ten criteria computed from the stock files) */
export type Source = 'criteria' | 'compounders' | 'rating' | 'derived';

/** `border`: the owner's threshold, null for "our variant" (the median of the universe) */
export interface RatingSpec { id: string; name: string; field: string; source: Source; dir: Dir; border: number | null; unit: '%' | 'x' | ''; /** a Yes/No criterion (value 1 or 0): passes on Yes, has no border box */ yesNo?: boolean }

// the criteria of the plan table that have a ready field readable from the browser; a number in `border` is the owner's (screens and the "Metric / Goal" minimal goals, 2026-12-21), null is our variant
export const RATING_SPECS: readonly RatingSpec[] = [
  { id: 'debtToEquity', name: 'Debt to Equity', field: 'debtToEquity', source: 'criteria', dir: 'below', border: 2, unit: 'x' },
  { id: 'payoutRatio', name: 'Dividend Payout Ratio', field: 'payoutRatio', source: 'criteria', dir: 'below', border: 60, unit: '%' },
  { id: 'epsGrowthNextYear', name: 'EPS Growth next year', field: 'epsGrowthNextYearEst', source: 'criteria', dir: 'above', border: 7, unit: '%' },
  { id: 'revenueGrowth', name: 'Revenue Growth TTM', field: 'revenueGrowth', source: 'criteria', dir: 'above', border: 5, unit: '%' },
  { id: 'epsGrowth5y', name: 'EPS Growth past 5 years', field: 'epsGrowth5y', source: 'criteria', dir: 'above', border: 7, unit: '%' },
  { id: 'grossMargin', name: 'Gross Margin TTM', field: 'grossMargin', source: 'criteria', dir: 'above', border: 40, unit: '%' },
  { id: 'fcfMargin', name: 'Free Cash Flow Margin TTM', field: 'fcfMargin', source: 'criteria', dir: 'above', border: 10, unit: '%' },
  { id: 'roce', name: 'Return on Capital TTM', field: 'roce', source: 'compounders', dir: 'above', border: 20, unit: '%' },
  { id: 'capexToRevenue5y', name: 'CAPEX / Sales 5 years', field: 'capexToRevenue5y', source: 'compounders', dir: 'below', border: 5, unit: '%' },
  { id: 'yieldVsAvg5y', name: 'Dividend Yield above its average', field: 'yieldVsAvg5y', source: 'criteria', dir: 'above', border: 1, unit: 'x' },
  { id: 'pePct5y', name: 'P/E below its average', field: 'pePct5y', source: 'criteria', dir: 'below', border: 50, unit: '%' },
  { id: 'pctFromAth', name: '% off the high', field: 'pctFromAth', source: 'criteria', dir: 'below', border: -15, unit: '%' },
  { id: 'roe', name: 'ROE', field: 'roe', source: 'criteria', dir: 'above', border: 20, unit: '%' },
  { id: 'roic', name: 'ROIC', field: 'roic', source: 'criteria', dir: 'above', border: 20, unit: '%' },
  { id: 'netDebtToEbitda', name: 'Net Debt to EBITDA', field: 'netDebtToEbitda', source: 'criteria', dir: 'below', border: 3, unit: 'x' },
  { id: 'dividendYield', name: 'Current Dividend', field: 'dividendYield', source: 'criteria', dir: 'above', border: null, unit: '%' },
  { id: 'dividendGrowth', name: 'Dividend Growth', field: 'dividendGrowth', source: 'criteria', dir: 'above', border: null, unit: '%' },
  { id: 'dividendStreak', name: '# of Years of Dividend Growth', field: 'dividendStreak', source: 'criteria', dir: 'above', border: null, unit: '' },
  { id: 'chowder5y', name: 'Chowder Rule', field: 'chowder5y', source: 'criteria', dir: 'above', border: null, unit: '' },
  { id: 'dividendGrowth5y', name: 'Average Dividend Growth', field: 'dividendGrowth5y', source: 'criteria', dir: 'above', border: null, unit: '%' },
  { id: 'pFcfPct5y', name: 'Price/FCF against its 5 years', field: 'pFcfPct5y', source: 'criteria', dir: 'below', border: null, unit: '%' },
  { id: 'peg', name: 'PEG', field: 'peg', source: 'criteria', dir: 'below', border: null, unit: 'x' },
  { id: 'pe', name: 'P/E', field: 'pe', source: 'criteria', dir: 'below', border: null, unit: 'x' },
  // owner screens 2026-12-21 (plan dividend-rating-criteria, criteria 47, 51, 53, 54, 55); all our variant
  { id: 'forwardPe', name: 'Forward P/E 1 year', field: 'forwardPe', source: 'criteria', dir: 'below', border: null, unit: 'x' },
  { id: 'pFcf', name: 'Price/FCF current', field: 'pFcf', source: 'criteria', dir: 'below', border: null, unit: 'x' },
  { id: 'fcfYield', name: 'FCF Yield', field: 'fcfYield', source: 'derived', dir: 'above', border: null, unit: '%' },
  { id: 'fcfAboveDividend', name: 'FCF Yield > Dividend Yield', field: 'fcfAboveDividend', source: 'derived', dir: 'above', border: 1, unit: '', yesNo: true },
  { id: 'cDivCover', name: 'Dividend cover score', field: 'cDivCover', source: 'criteria', dir: 'above', border: null, unit: '' },
  // criteria 7, 25, 9, 10, 12, 14, 17, 16, 27, 29 of the plan: the `rating` part of compounders-scores (percent, no data is null); 27 and 29 are our variant
  { id: 'epsGrowthTtm', name: 'EPS Growth TTM', field: 'epsGrowthTtm', source: 'rating', dir: 'above', border: 7, unit: '%' },
  { id: 'epsGrowthLy', name: 'EPS Growth LY', field: 'epsGrowthLy', source: 'rating', dir: 'above', border: 7, unit: '%' },
  { id: 'netMarginTtm', name: 'Net Profit Margin TTM', field: 'netMarginTtm', source: 'rating', dir: 'above', border: 10, unit: '%' },
  { id: 'netMargin5y', name: 'Net Profit Margin 5 years', field: 'netMargin5y', source: 'rating', dir: 'above', border: 10, unit: '%' },
  { id: 'grossMargin5y', name: 'Gross Margin 5 years', field: 'grossMargin5y', source: 'rating', dir: 'above', border: 40, unit: '%' },
  { id: 'fcfMargin5y', name: 'Free Cash Flow Margin 5 years', field: 'fcfMargin5y', source: 'rating', dir: 'above', border: 10, unit: '%' },
  { id: 'capexToRevenueTtm', name: 'CAPEX / Sales TTM', field: 'capexToRevenueTtm', source: 'rating', dir: 'below', border: 5, unit: '%' },
  { id: 'roce5y', name: 'Return on Capital 5 yrs', field: 'roce5y', source: 'rating', dir: 'above', border: 20, unit: '%' },
  { id: 'roe5y', name: '5 Year Average ROE', field: 'roe5y', source: 'rating', dir: 'above', border: null, unit: '%' },
  { id: 'roic5y', name: '5 Year Average ROIC', field: 'roic5y', source: 'rating', dir: 'above', border: null, unit: '%' },
];

/** fields where a value of exactly 0 is a gap of the feed, not a number (checked on criteria.json 2026-12-21 and, for P/E and PEG, 2026-12-24: no negatives) */
const ZERO_IS_NO_DATA = new Set(['forwardPe', 'pFcf', 'pe', 'peg']);
/** the derived values of one stock from its read fields: FCF yield in percent (only for pFcf above 0), and Yes (1) / No (0) for FCF yield above dividend yield (only for a payer with pFcf above 0) */
export function derivedOf(v: Record<string, number | null>): { fcfYield: number | null; fcfAboveDividend: number | null } {
  const p = v.pFcf;
  const fcfYield = typeof p === 'number' && Number.isFinite(p) && p > 0 ? 100 / p : null;
  const d = v.dividendYield;
  const payer = typeof d === 'number' && Number.isFinite(d) && d > 0;
  return { fcfYield, fcfAboveDividend: fcfYield !== null && payer ? (fcfYield > d ? 1 : 0) : null };
}

/** the fields the viewer reads from criteria.json and the values part */
export const CRITERIA_FIELDS = Array.from(new Set(RATING_SPECS.filter((s) => s.source === 'criteria').map((s) => s.field)));
export const COMPOUNDERS_FIELDS = Array.from(new Set(RATING_SPECS.filter((s) => s.source === 'compounders' || s.source === 'rating').map((s) => s.field)));

/** the tunable numbers: a border per criterion id (the owner's or the median is the default), the yellow width and the dark-green share
 *  (shares 0 to 1) and the three cuts of the rating badge colour (0 to 100: dark green from `toneDark`, light green from `toneLight`, yellow from `toneYellow`, red below) */
export interface RatingParams { borders: Record<string, number>; yellow: number; dark: number; toneDark: number; toneLight: number; toneYellow: number }
// every default lives here (owner 2026-12-21: "all that must be configurable ... later we can change defaults"): change a number once and the app, the Thresholds boxes and the tests follow
export const DEFAULT_YELLOW = 0.2;
export const DEFAULT_DARK = 0.25;
export const DEFAULT_TONE_DARK = 75;
export const DEFAULT_TONE_LIGHT = 50;
export const DEFAULT_TONE_YELLOW = 30;
export const DEFAULT_PARAMS: RatingParams = { borders: {}, yellow: DEFAULT_YELLOW, dark: DEFAULT_DARK, toneDark: DEFAULT_TONE_DARK, toneLight: DEFAULT_TONE_LIGHT, toneYellow: DEFAULT_TONE_YELLOW };
/** the share fields (kept as 0 to 1, shown and typed as percent) and the badge cuts (kept as typed) */
export type ShareKey = 'yellow' | 'dark';
export type ToneKey = 'toneDark' | 'toneLight' | 'toneYellow';

const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
/** the saved params as stored: only finite numbers survive, the shares stay inside 0 to 1 */
export function asRatingParams(v: unknown): RatingParams {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const b = o.borders && typeof o.borders === 'object' && !Array.isArray(o.borders) ? (o.borders as Record<string, unknown>) : {};
  const borders: Record<string, number> = {};
  Object.keys(b).forEach((k) => { if (RATING_SPECS.some((s) => s.id === k) && finite(b[k])) borders[k] = b[k] as number; });
  const share = (x: unknown, d: number): number => (finite(x) && x >= 0 && x <= 1 ? x : d);
  const cut = (x: unknown, d: number): number => (finite(x) && x >= 0 && x <= 100 ? x : d);
  let toneDark = cut(o.toneDark, DEFAULT_TONE_DARK);
  let toneLight = cut(o.toneLight, DEFAULT_TONE_LIGHT);
  let toneYellow = cut(o.toneYellow, DEFAULT_TONE_YELLOW);
  // an old save has none of the cuts, and cuts out of order (dark above light above yellow) read as the defaults
  if (!(toneDark >= toneLight && toneLight >= toneYellow)) { toneDark = DEFAULT_TONE_DARK; toneLight = DEFAULT_TONE_LIGHT; toneYellow = DEFAULT_TONE_YELLOW; }
  return { borders, yellow: share(o.yellow, DEFAULT_YELLOW), dark: share(o.dark, DEFAULT_DARK), toneDark, toneLight, toneYellow };
}

/** the params with one border set (null: back to the default of the criterion) */
export function withBorder(p: RatingParams, id: string, n: number | null): RatingParams {
  const borders = { ...p.borders };
  if (n === null) delete borders[id]; else borders[id] = n;
  return { ...p, borders };
}
/** the params with a share set from a typed percent (null: back to the default; anything is kept inside 0 to 100 percent) */
export const withShare = (p: RatingParams, key: ShareKey, percent: number | null): RatingParams => ({ ...p, [key]: percent === null ? DEFAULT_PARAMS[key] : Math.min(1, Math.max(0, percent / 100)) });
/** the params with a badge cut set (null: back to the default; kept inside 0 to 100) */
export const withTone = (p: RatingParams, key: ToneKey, n: number | null): RatingParams => ({ ...p, [key]: n === null ? DEFAULT_PARAMS[key] : Math.min(100, Math.max(0, n)) });

/** one stock of the universe with the fields the rating reads */
export interface RatingStock { ticker: string; name: string; sector: string; values: Record<string, number | null> }

/** the stocks out of a parsed criteria.json plus the compounders rows (by ticker; the values and rating parts joined in one table); a field a file lacks reads as no data */
export function stocksOf(criteriaJson: unknown, compounders: { fields: string[]; rows: unknown[][] } | null): RatingStock[] {
  const file = parseCriteria(criteriaJson);
  if (!file) return [];
  const at = (f: string): number => file.fields.indexOf(f);
  const t = at('ticker') >= 0 ? at('ticker') : at('symbol');
  const extra = new Map<string, unknown[]>();
  const cf = compounders ? compounders.fields.indexOf('ticker') : -1;
  if (compounders && cf >= 0) compounders.rows.forEach((r) => { if (typeof r[cf] === 'string') extra.set(r[cf] as string, r); });
  const cols = RATING_SPECS.map((s) => ({ s, i: s.source === 'derived' ? -1 : s.source === 'criteria' ? at(s.field) : compounders ? compounders.fields.indexOf(s.field) : -1 }));
  const str = (r: unknown[], f: string): string => { const i = at(f); const v = i >= 0 ? r[i] : null; return typeof v === 'string' ? v : ''; };
  const out: RatingStock[] = [];
  file.rows.forEach((r) => {
    const ticker = r[t];
    if (typeof ticker !== 'string' || !ticker) return;
    const x = extra.get(ticker);
    const values: Record<string, number | null> = {};
    cols.forEach(({ s, i }) => { const row = s.source === 'criteria' ? r : x; const v = i >= 0 && row ? row[i] : null; values[s.field] = finite(v) && !(v === 0 && ZERO_IS_NO_DATA.has(s.field)) ? v : null; });
    Object.assign(values, derivedOf(values));
    out.push({ ticker, name: str(r, 'name'), sector: str(r, 'sector'), values });
  });
  return out;
}

/** does the stock pay a dividend now: a current yield above 0. The Stocks feed writes 0 for no payments in the last 12 months (never paid, suspended
 *  or cut to zero) and null when it has no price to tell; neither is a candidate for a dividend list, a past streak or payout ratio does not make one */
export const paysDividend = (stock: RatingStock): boolean => { const y = stock.values.dividendYield; return finite(y) && y > 0; };
/** the universe of the page: the payers only */
export const payersOf = (stocks: readonly RatingStock[]): RatingStock[] => stocks.filter(paysDividend);

/** what the whole universe says about one criterion */
export interface Stat { spec: RatingSpec; /** stocks with data */ coverage: number; /** the border in use */ border: number | null; /** the value a stock must reach to beat the rest */ darkCut: number | null }

const sorted = (xs: number[]): number[] => xs.slice().sort((a, b) => a - b);
/** the value at share `p` (0 to 1) of an ascending list, between the neighbours */
export function quantile(asc: readonly number[], p: number): number | null {
  if (!asc.length) return null;
  const pos = Math.min(1, Math.max(0, p)) * (asc.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return asc[lo]! + (asc[hi]! - asc[lo]!) * (pos - lo);
}

/** the statistics of every criterion over `stocks` under `params` */
export function statsOf(stocks: readonly RatingStock[], params: RatingParams = DEFAULT_PARAMS): Stat[] {
  return RATING_SPECS.map((spec) => {
    const have = sorted(stocks.map((s) => s.values[spec.field]).filter(finite));
    const own = params.borders[spec.id];
    const border = spec.yesNo ? 1 : finite(own) ? own : spec.border !== null ? spec.border : quantile(have, 0.5);
    // the better quarter: the top share for "above", the bottom share for "below"
    const darkCut = quantile(have, spec.dir === 'above' ? 1 - params.dark : params.dark);
    return { spec, coverage: have.length, border, darkCut };
  });
}

/** the criteria that count: those with data for at least one stock */
export const counted = (stats: readonly Stat[]): Stat[] => stats.filter((s) => s.coverage > 0 && s.border !== null);

/** the colour of one value; null without data */
export function cellOf(value: number | null | undefined, stat: Stat, params: RatingParams = DEFAULT_PARAMS): Cell | null {
  if (!finite(value) || stat.border === null) return null;
  if (stat.spec.yesNo) return value >= 1 ? 'light' : 'red';
  const above = stat.spec.dir === 'above';
  const meets = above ? value >= stat.border : value <= stat.border;
  if (meets) {
    const beats = stat.darkCut !== null && (above ? value >= stat.darkCut : value <= stat.darkCut);
    return beats ? 'dark' : 'light';
  }
  const slack = params.yellow * Math.abs(stat.border);
  const near = above ? value >= stat.border - slack : value <= stat.border + slack;
  return near ? 'yellow' : 'red';
}

export interface Judged { spec: RatingSpec; value: number | null; border: number | null; cell: Cell | null }
export interface RatedStock extends RatingStock { rating: number; /** criteria with data */ checked: number; /** criteria counted */ of: number; passed: number; judged: Judged[] }

/** a stock judged by every counted criterion; missing data is not passed */
export function rate(stock: RatingStock, stats: readonly Stat[], params: RatingParams = DEFAULT_PARAMS): RatedStock {
  const used = counted(stats);
  const judged: Judged[] = used.map((st) => { const value = stock.values[st.spec.field] ?? null; return { spec: st.spec, value, border: st.border, cell: cellOf(value, st, params) }; });
  const passed = judged.filter((j) => j.cell === 'light' || j.cell === 'dark').length;
  const checked = judged.filter((j) => j.cell !== null).length;
  const rating = used.length ? Math.round((100 * passed) / used.length) : 0;
  return { ...stock, rating, checked, of: used.length, passed, judged };
}

export const rateAll = (stocks: readonly RatingStock[], params: RatingParams = DEFAULT_PARAMS): RatedStock[] => { const stats = statsOf(stocks, params); return stocks.map((s) => rate(s, stats, params)); };

/** the table's own order, the best rating first; ties by ticker. Any other order is the table's (ui/useTypedTable.ts) */
export const byRating = (rows: readonly RatedStock[]): RatedStock[] => rows.slice().sort((a, b) => b.rating - a.rating || a.ticker.localeCompare(b.ticker));

/** the rows left by the search (ticker or name) and the Sector choice ('' = all; a missing one is '-') */
export function filterRated(rows: readonly RatedStock[], f: { search: string; sector: string }): RatedStock[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter((r) => (!q || r.ticker.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)) && (!f.sector || (r.sector || '-') === f.sector));
}

/** the distinct sectors, '-' for a missing one, sorted */
export const distinctSectors = (rows: readonly RatedStock[]): string[] => Array.from(new Set(rows.map((r) => r.sector || '-'))).sort((a, b) => a.localeCompare(b));

/** the colour of the rating badge: the same four steps, cut by the params (defaults 75, 50 and 30) */
export const ratingTone = (r: number, params: RatingParams = DEFAULT_PARAMS): Cell => (r >= params.toneDark ? 'dark' : r >= params.toneLight ? 'light' : r >= params.toneYellow ? 'yellow' : 'red');

/** a number for a cell or a box: two decimals at most, with the unit sign of % and x, `--` without a value */
export const ratingNum = (x: number | null | undefined, unit = ''): string => (typeof x === 'number' && Number.isFinite(x) ? `${(Math.round(x * 100) / 100).toLocaleString('en-US')}${unit === '%' ? '%' : unit === 'x' ? 'x' : ''}` : '--');

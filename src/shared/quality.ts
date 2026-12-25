/// <reference lib="esnext" />
// The quality screener in the style of Buffett and Munger (owner 2026-12-25): the facts of a company out of the published
// files (criteria.json of Stocks and the part `quality` of compounders-scores), the one table of criteria and the score.
// Pure, no DOM, no texts. The rules of the filters, the columns of Positions, the page /quality, its breakdown and the guide
// are all built from QUALITY_CRITERIA, so a border or a kill switch is written once, here
import { isK1 } from './k1';

/** the fields read from criteria.json */
export const QUALITY_CRITERIA_FIELDS = ['name', 'sector', 'businessType', 'dividendYield', 'fcfMargin', 'fcfToNi', 'revenueGrowth5y', 'grossMargin', 'roic', 'netDebtToEbitda', 'debtToEquity', 'interestCoverage', 'dividendsSum', 'dividendsJudged'] as const;
/** the fields read from the part `quality` of compounders-scores */
export const QUALITY_PART_FIELDS = ['industry', 'fcfNegativeYears5y', 'fcfPayout', 'operatingMargin', 'revenueWorstYear5y', 'grossMarginDrop5y', 'sharesChange1y', 'sharesChange5y', 'dividendCut5y'] as const;
export type QualityField = (typeof QUALITY_CRITERIA_FIELDS)[number] | (typeof QUALITY_PART_FIELDS)[number];
/** the published values of one company, a field with no value null */
export type QualityRaw = Partial<Record<QualityField, number | string | boolean | null>>;

export type ExcludedKind = 'biotech' | 'airlines' | 'metals' | 'crypto';
export type ClearSector = 'staples' | 'healthcare' | 'industrials' | 'utilities';
export const EXCLUDED_KINDS: readonly ExcludedKind[] = ['biotech', 'airlines', 'metals', 'crypto'];
export const CLEAR_SECTORS: readonly ClearSector[] = ['staples', 'healthcare', 'industrials', 'utilities'];

/** what the criteria read. null = no data (N/A), never a guess */
export interface QualityFacts {
  symbol: string; name: string; sector: string | null; industry: string | null;
  /** free cash flow above 0 in every one of the last 5 fiscal years */
  fcfPositive5Y: boolean | null;
  fcfMargin: number | null; fcfConversion: number | null;
  /** the worst change of revenue in one of the last 5 years, % (0 and more: it never fell) */
  revenueWorstYear5Y: number | null; revenueCagr5Y: number | null;
  grossMargin: number | null;
  /** points the gross margin stands below its best of the last 5 years */
  grossMarginDrop5Y: number | null;
  operatingMargin: number | null; roic: number | null; shareCountChange1Y: number | null; shareCountChange5Y: number | null;
  netDebtToEbitda: number | null; debtToEquity: number | null; interestCoverage: number | null;
  /** dividends paid over free cash flow, %: 0 with no dividend, Infinity when a payer has no free cash flow */
  fcfPayoutRatio: number | null;
  dpsStable5Y: boolean | null;
  dividendsScore: number | null;
  dividendYield: number | null;
  form: '1099' | 'k1'; isReit: boolean; isBdc: boolean; isTrust: boolean; isFinancial: boolean;
  /** no debt at all: interest cannot be a problem */
  noDebt: boolean;
  /** the excluded kind of business; null = none of them; undefined = the industry is not known */
  excludedBy: ExcludedKind | null | undefined;
  /** the clear sector; null = another sector; undefined = the sector is not known */
  clearSector: ClearSector | null | undefined;
}

const numOf = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const textOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const boolOf = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);

/** the crypto miners and coin treasuries: the published industries have no such kind (they stand under Capital Markets and Software) */
export const CRYPTO_TICKERS: readonly string[] = ['ABTC', 'ARBK', 'BGIN', 'BTBT', 'BTDR', 'CIFR', 'CLSK', 'CORZ', 'HIVE', 'HUT', 'IREN', 'MARA', 'MSTR', 'RIOT', 'WULF'];
const METALS = /^(Aluminum|Copper|Gold|Silver|Steel|Coking Coal|.*\bMining)$/i;

function excludedOf(symbol: string, industry: string | null): ExcludedKind | null | undefined {
  if (CRYPTO_TICKERS.indexOf(symbol) >= 0) return 'crypto';
  if (industry === null) return undefined;
  if (industry === 'Biotechnology') return 'biotech';
  if (industry === 'Airlines') return 'airlines';
  return METALS.test(industry) ? 'metals' : null;
}

function clearOf(sector: string | null, industry: string | null): ClearSector | null | undefined {
  if (sector === null) return undefined;
  if (sector === 'Consumer Defensive') return 'staples';
  if (sector === 'Industrials') return 'industrials';
  if (sector === 'Utilities') return 'utilities';
  if (sector === 'Healthcare') return industry === null ? undefined : industry === 'Biotechnology' ? null : 'healthcare';
  return null;
}

/** fewer judged dividend criteria than this give no dividends score */
export const DIVIDENDS_MIN_JUDGED = 4;

/** the facts of a company; a field that is absent or of another type is no data */
export function qualityFacts(symbol: string, raw: QualityRaw): QualityFacts {
  const n = (f: QualityField): number | null => numOf(raw[f]);
  const name = textOf(raw.name) ?? symbol;
  const sector = textOf(raw.sector), industry = textOf(raw.industry), type = textOf(raw.businessType);
  const dividendYield = n('dividendYield'), fcfMargin = n('fcfMargin'), debtToEquity = n('debtToEquity');
  const negative = n('fcfNegativeYears5y'), cut = boolOf(raw.dividendCut5y), sum = n('dividendsSum'), judged = n('dividendsJudged');
  const pays = dividendYield === null ? null : dividendYield > 0;
  const isFinancial = type === 'bank' || type === 'insurer' || type === 'bdc';
  const payout = pays === false ? 0 : pays && fcfMargin !== null && fcfMargin <= 0 ? Infinity : n('fcfPayout');
  return {
    symbol, name, sector, industry,
    fcfPositive5Y: negative === null ? null : negative === 0,
    fcfMargin, fcfConversion: n('fcfToNi'), revenueWorstYear5Y: n('revenueWorstYear5y'), revenueCagr5Y: n('revenueGrowth5y'),
    grossMargin: n('grossMargin'), grossMarginDrop5Y: n('grossMarginDrop5y'), operatingMargin: n('operatingMargin'), roic: n('roic'),
    shareCountChange1Y: n('sharesChange1y'), shareCountChange5Y: n('sharesChange5y'),
    netDebtToEbitda: n('netDebtToEbitda'), debtToEquity, interestCoverage: n('interestCoverage'),
    fcfPayoutRatio: payout, dpsStable5Y: pays === false ? false : cut === null ? null : !cut,
    dividendsScore: sum === null || judged === null || judged < DIVIDENDS_MIN_JUDGED ? null : Math.round(sum / judged) + 0,
    dividendYield, form: isK1(symbol, [name]) ? 'k1' : '1099',
    isReit: type === 'reit', isBdc: type === 'bdc',
    // a company named after its bank or run as a corporation ("Northern Trust Corporation") is not a trust
    isTrust: /\btrust\b/i.test(name) && !isFinancial && !/\b(corp|corporation|inc|incorporated|company|bank)\b/i.test(name),
    isFinancial, noDebt: debtToEquity === 0, excludedBy: excludedOf(symbol, industry), clearSector: clearOf(sector, industry),
  };
}

export type QualityId = 'fcfPositive5Y' | 'fcfMargin' | 'fcfConversion' | 'revenueStability5Y' | 'grossMargin' | 'operatingMargin' | 'roic' | 'shareCountChange'
  | 'netDebtToEbitda' | 'debtToEquity' | 'interestCoverage' | 'fcfPayoutRatio' | 'dpsStable5Y';
export type QualityGroup = 'cash' | 'moat' | 'debt';
/** how a value meets its border: at or above it, at or below it, below it, or it is a yes */
export type QualityTest = '>=' | '<=' | '<' | 'yes';
/** the numbers a check may take besides the border: the window of the share count and the extra parts of two criteria */
export interface QualityOptions { border?: number; years?: 1 | 5; maxDropPct?: number; minCagrPct?: number; maxMarginDrop?: number }

export interface QualityCriterion {
  id: QualityId;
  /** the key of its filter rule after `quality_` */
  rule: string;
  group: QualityGroup; test: QualityTest; unit: '%' | 'x' | '';
  border: number | null; strict: number | null;
  /** the value that condemns the company by itself */
  kill?: { test: '<=' | '>=' | '<' | '>'; at: number; rule: string };
  value: (f: QualityFacts, o: QualityOptions) => number | boolean | null;
  /** the criterion says nothing about this company */
  skip?: (f: QualityFacts) => boolean;
  /** the company meets it even with no value */
  free?: (f: QualityFacts) => boolean;
}

/** revenue may fall by this much in its worst year, or must have grown this much a year over 5 years */
export const REVENUE_MAX_DROP = 5;
export const REVENUE_MIN_CAGR = 3;

/** revenue never fell by more than the drop in one year OR grew at least the rate a year; one true part is enough, one unknown part leaves it unknown */
function revenueStable(f: QualityFacts, drop: number, cagr: number): boolean | null {
  const a = f.revenueWorstYear5Y === null ? null : f.revenueWorstYear5Y >= -drop;
  const b = f.revenueCagr5Y === null ? null : f.revenueCagr5Y >= cagr;
  if (a === true || b === true) return true;
  return a === null || b === null ? null : false;
}

export const QUALITY_CRITERIA: readonly QualityCriterion[] = [
  { id: 'fcfPositive5Y', rule: 'fcf_positive_5y', group: 'cash', test: 'yes', unit: '', border: null, strict: null, value: (f) => f.fcfPositive5Y },
  { id: 'fcfMargin', rule: 'fcf_margin', group: 'cash', test: '>=', unit: '%', border: 10, strict: 15, kill: { test: '<=', at: 0, rule: 'kill_fcf' }, value: (f) => f.fcfMargin },
  { id: 'fcfConversion', rule: 'fcf_conversion', group: 'cash', test: '>=', unit: 'x', border: 0.8, strict: null, value: (f) => f.fcfConversion },
  { id: 'revenueStability5Y', rule: 'revenue_stability_5y', group: 'cash', test: 'yes', unit: '', border: null, strict: null, value: (f, o) => revenueStable(f, o.maxDropPct ?? REVENUE_MAX_DROP, o.minCagrPct ?? REVENUE_MIN_CAGR) },
  { id: 'grossMargin', rule: 'gross_margin', group: 'moat', test: '>=', unit: '%', border: 40, strict: null, value: (f) => f.grossMargin },
  { id: 'operatingMargin', rule: 'operating_margin', group: 'moat', test: '>=', unit: '%', border: 15, strict: null, value: (f) => f.operatingMargin },
  { id: 'roic', rule: 'roic', group: 'moat', test: '>=', unit: '%', border: 12, strict: 15, value: (f) => f.roic },
  { id: 'shareCountChange', rule: 'share_count_change', group: 'moat', test: '<=', unit: '%', border: 0, strict: -2, value: (f, o) => (o.years === 1 ? f.shareCountChange1Y : f.shareCountChange5Y) },
  { id: 'netDebtToEbitda', rule: 'net_debt_to_ebitda', group: 'debt', test: '<', unit: 'x', border: 3, strict: 2, kill: { test: '>=', at: 3, rule: 'kill_debt' }, value: (f) => f.netDebtToEbitda, skip: (f) => f.isFinancial },
  { id: 'debtToEquity', rule: 'debt_to_equity', group: 'debt', test: '<', unit: 'x', border: 1.5, strict: 1, value: (f) => f.debtToEquity },
  { id: 'interestCoverage', rule: 'interest_coverage', group: 'debt', test: '>=', unit: 'x', border: 4, strict: 6, kill: { test: '<', at: 4, rule: 'kill_coverage' }, value: (f) => f.interestCoverage, free: (f) => f.noDebt },
  { id: 'fcfPayoutRatio', rule: 'fcf_payout', group: 'debt', test: '<=', unit: '%', border: 75, strict: 60, kill: { test: '>', at: 80, rule: 'kill_payout' }, value: (f) => f.fcfPayoutRatio },
  { id: 'dpsStable5Y', rule: 'dps_stable_5y', group: 'debt', test: 'yes', unit: '', border: null, strict: null, value: (f) => f.dpsStable5Y },
];
export const criterionOf = (id: QualityId): QualityCriterion => QUALITY_CRITERIA.find((c) => c.id === id)!;

export type Verdict = 'pass' | 'fail' | 'unknown' | 'skip';

const compare = (v: number, test: '<=' | '>=' | '<' | '>', at: number): boolean => (test === '<=' ? v <= at : test === '>=' ? v >= at : test === '<' ? v < at : v > at);

/** one criterion against one company: `unknown` = no data, `skip` = it does not apply */
export function judge(c: QualityCriterion, f: QualityFacts, o: QualityOptions = {}): Verdict {
  if (c.skip?.(f)) return 'skip';
  const v = c.value(f, o);
  if (v === null) return c.free?.(f) ? 'pass' : 'unknown';
  if (typeof v === 'boolean') return v ? 'pass' : 'fail';
  if (!compare(v, c.test as '<=' | '>=' | '<', o.border ?? c.border ?? 0)) return 'fail';
  if (c.id !== 'grossMargin' || o.maxMarginDrop === undefined) return 'pass';
  return f.grossMarginDrop5Y === null ? 'unknown' : f.grossMarginDrop5Y <= o.maxMarginDrop ? 'pass' : 'fail';
}

/** the kill switch of a criterion: `pass` = it fired. Only a proven value fires it */
export function judgeKill(c: QualityCriterion, f: QualityFacts, at?: number): Verdict {
  if (!c.kill || c.skip?.(f)) return 'skip';
  const v = c.value(f, {});
  if (typeof v !== 'number') return c.free?.(f) ? 'fail' : 'unknown';
  return compare(v, c.kill.test, at ?? c.kill.at) ? 'pass' : 'fail';
}

/** the reasons that condemn a company by themselves: the criteria with a kill border, a K-1, an excluded kind of business */
export type KillId = QualityId | 'k1' | 'excluded';
export function killsOf(f: QualityFacts): KillId[] {
  const out: KillId[] = QUALITY_CRITERIA.filter((c) => judgeKill(c, f) === 'pass').map((c) => c.id);
  if (f.form === 'k1') out.push('k1');
  if (f.excludedBy) out.push('excluded');
  return out;
}

/** the six checks of Quality Core, the ones the score counts */
export const CORE_IDS: readonly QualityId[] = ['fcfPositive5Y', 'grossMargin', 'roic', 'netDebtToEbitda', 'interestCoverage', 'shareCountChange'];
/** fewer known core checks than this give no score */
export const SCORE_MIN_KNOWN = 4;

/**
 * The quality score, -3 to 3 as the dividends score. A fired kill switch makes it negative, one point each, at most -3.
 * With none fired the core checks that pass count: 6 = 3, 5 = 2, 4 = 1, fewer = 0. A check with no data does not pass, and
 * fewer than 4 known checks give null (N/A)
 */
export function qualityScore(f: QualityFacts): number | null {
  const kills = killsOf(f).length;
  if (kills) return -Math.min(3, kills);
  const verdicts = CORE_IDS.map((id) => judge(criterionOf(id), f));
  if (verdicts.filter((v) => v === 'pass' || v === 'fail').length < SCORE_MIN_KNOWN) return null;
  return Math.max(0, verdicts.filter((v) => v === 'pass').length - 3);
}

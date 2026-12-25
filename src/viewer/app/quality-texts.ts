/// <reference lib="esnext" />
// The words of the quality criteria (shared/quality.ts has none): the name, why it matters in one line, the red flag, and how a
// value and a border are written. One place for the filter rules, the columns of Positions, the breakdown and the guide
import { criterionOf, killsOf, qualityScore, CORE_IDS, judge, type ClearSector, type ExcludedKind, type KillId, type QualityCriterion, type QualityFacts, type QualityGroup, type QualityId, type QualityTest, type Verdict } from '../../shared/quality';
import { t } from './i18n';

export const qualityName = (id: QualityId): string => ({
  fcfPositive5Y: t('FCF above 0 every year 5Y'), fcfMargin: t('FCF margin'), fcfConversion: t('FCF / net income'), revenueStability5Y: t('Revenue stability 5Y'),
  grossMargin: t('Gross margin'), operatingMargin: t('Operating margin'), roic: t('ROIC'), shareCountChange: t('Share count change 5Y'),
  netDebtToEbitda: t('Net debt / EBITDA'), debtToEquity: t('Debt / equity'), interestCoverage: t('Interest coverage'), fcfPayoutRatio: t('FCF payout'), dpsStable5Y: t('Dividend not cut 5Y'),
})[id];

/** why the criterion is asked, one line */
export const qualityWhy = (id: QualityId): string => ({
  fcfPositive5Y: t('Free cash flow stayed above 0 in each of the last 5 fiscal years: the business pays for itself in good and bad years'),
  fcfMargin: t('Free cash flow over revenue: how much of each dollar sold stays as cash'),
  fcfConversion: t('Free cash flow over net income: shows that the reported profit is real cash'),
  revenueStability5Y: t('In none of the last 5 years revenue fell by more than 5%, or it grew at least 3% a year over 5 years: the demand is predictable'),
  grossMargin: t('What is left of revenue after the direct costs: a high share means pricing power over competitors'),
  operatingMargin: t('What is left of revenue after all operating costs: shows how efficient the business is'),
  roic: t('Return on invested capital: what the business earns on each dollar put into it, the best sign of a moat'),
  shareCountChange: t('Change of the diluted share count over 5 years: below 0 the company buys its shares back, above 0 it dilutes you'),
  netDebtToEbitda: t('Years of EBITDA that would repay the net debt; it does not apply to banks, insurers and BDCs'),
  debtToEquity: t('Debt against the money of the owners: an extra check of leverage'),
  interestCoverage: t('EBIT over the interest expense, in times: how easily the company pays its lenders. A company with no debt passes'),
  fcfPayoutRatio: t('Dividends paid over free cash flow: the share of cash that goes to the dividend'),
  dpsStable5Y: t('The dividend per share was not cut in the last 5 years (a fall of more than 10% that did not come back the next year); a company with no dividend has none to hold'),
})[id];

/** the value that is a red flag, in words */
export const qualityFlag = (id: QualityId): string => ({
  fcfPositive5Y: t('a year below 0'), fcfMargin: t('0% and less'), fcfConversion: t('below 0.5: the profit is on paper'), revenueStability5Y: t('a fall of more than 5% in one year with no growth over 5 years'),
  grossMargin: t('falling for years'), operatingMargin: t('below 0%'), roic: t('below 8%: about the price of the capital'), shareCountChange: t('growing by several % a year'),
  netDebtToEbitda: t('3x and more'), debtToEquity: t('2x and more'), interestCoverage: t('below 4x'), fcfPayoutRatio: t('above 80%'), dpsStable5Y: t('a cut'),
})[id];

export const qualityGroupName = (g: QualityGroup): string => ({ cash: t('Predictable cash flow'), moat: t('Moat'), debt: t('Debt and dividend') })[g];
export const excludedName = (k: ExcludedKind): string => ({ biotech: t('Biotech'), airlines: t('Airlines'), metals: t('Metals and mining'), crypto: t('Crypto mining') })[k];
export const clearName = (k: ClearSector): string => ({ staples: t('Consumer staples'), healthcare: t('Healthcare, no biotech'), industrials: t('Industrials'), utilities: t('Utilities') })[k];
export const verdictName = (v: Verdict): string => ({ pass: t('Meets'), fail: t('Does not meet'), unknown: t('no data'), skip: t('not applicable') })[v];

/** the payout of a payer without free cash flow: a number the filters and the sort can hold, far above every real one */
export const NO_FCF_PAYOUT = 1e6;

/** a value as the cells show it; empty for no data */
export function qualityValueText(c: QualityCriterion, v: number | boolean | null): string {
  if (v === null) return '';
  if (typeof v === 'boolean') return v ? t('Yes') : t('No');
  if (!Number.isFinite(v) || v === NO_FCF_PAYOUT) return t('no FCF');
  return `${Math.round(v * 100) / 100}${c.unit}`;
}
export const borderText = (test: QualityTest | '>', n: number, unit: string): string => `${test} ${n}${unit}`;
/** the norm of a criterion: `>= 10%, strict 15%`, or a yes */
export function normText(c: QualityCriterion): string {
  if (c.border === null || c.test === 'yes') return t('Yes');
  return c.strict === null ? borderText(c.test, c.border, c.unit) : `${borderText(c.test, c.border, c.unit)}, ${t('strict')} ${c.strict}${c.unit}`;
}

/** a fired kill switch with its number: `Net debt / EBITDA 5.1x` */
export function killText(k: KillId, f: QualityFacts): string {
  if (k === 'k1') return t('sends a Schedule K-1');
  if (k === 'excluded') return f.excludedBy ? excludedName(f.excludedBy) : '';
  const c = criterionOf(k);
  return `${qualityName(k)} ${qualityValueText(c, c.value(f, {}))}`;
}

/** why the score is what it is: the kill switches that fired, else the core checks that do not pass */
export function scoreWhy(f: QualityFacts): string {
  const kills = killsOf(f);
  if (kills.length) return t('Kill switches: {list}', { list: kills.map((k) => killText(k, f)).join('; ') });
  const verdicts = CORE_IDS.map((id) => ({ id, v: judge(criterionOf(id), f) }));
  const passed = verdicts.filter((x) => x.v === 'pass').length;
  const bad = verdicts.filter((x) => x.v !== 'pass').map((x) => `${qualityName(x.id)}: ${verdictName(x.v)}`);
  const head = qualityScore(f) === null ? t('Too few of the 6 core checks have data') : t('{n} of 6 core checks pass', { n: passed });
  return bad.length ? `${head}. ${bad.join('; ')}` : head;
}

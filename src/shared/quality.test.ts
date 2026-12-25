/// <reference types="bun" />
// The quality criteria on made-up companies (FAKE tickers, Demo names): the facts, every border from both sides, the kill
// switches, the score
import { expect, test } from 'bun:test';
import { CORE_IDS, QUALITY_CRITERIA, criterionOf, judge, judgeKill, killsOf, qualityFacts, qualityScore, type QualityId, type QualityRaw } from './quality';

/** a company that passes everything */
export const GOOD: QualityRaw = {
  name: 'Demo Foods Inc.', sector: 'Consumer Defensive', industry: 'Packaged Foods', businessType: 'regular', dividendYield: 2, fcfMargin: 18, fcfToNi: 1, revenueGrowth5y: 5, revenueWorstYear5y: -1,
  grossMargin: 50, grossMarginDrop5y: 1, operatingMargin: 20, roic: 20, netDebtToEbitda: 1, debtToEquity: 0.5, interestCoverage: 10, dividendsSum: 20, dividendsJudged: 10,
  fcfNegativeYears5y: 0, fcfPayout: 40, sharesChange1y: -1, sharesChange5y: -5, dividendCut5y: false,
};
const facts = (over: QualityRaw = {}, symbol = 'FAKE') => qualityFacts(symbol, { ...GOOD, ...over });
const verdict = (id: QualityId, over: QualityRaw, o = {}) => judge(criterionOf(id), facts(over), o);

test('every border from both sides: the border itself passes or fails as its sign says', () => {
  const table: Array<[QualityId, keyof QualityRaw, number, number]> = [
    ['fcfMargin', 'fcfMargin', 10, 9.99], ['fcfConversion', 'fcfToNi', 0.8, 0.79], ['grossMargin', 'grossMargin', 40, 39.99], ['operatingMargin', 'operatingMargin', 15, 14.99], ['roic', 'roic', 12, 11.99],
    ['shareCountChange', 'sharesChange5y', 0, 0.01], ['netDebtToEbitda', 'netDebtToEbitda', 2.99, 3], ['debtToEquity', 'debtToEquity', 1.49, 1.5], ['interestCoverage', 'interestCoverage', 4, 3.99], ['fcfPayoutRatio', 'fcfPayout', 75, 75.01],
  ];
  table.forEach(([id, field, good, bad]) => {
    expect([id, verdict(id, { [field]: good })]).toEqual([id, 'pass']);
    expect([id, verdict(id, { [field]: bad })]).toEqual([id, 'fail']);
    expect([id, verdict(id, { [field]: null })]).toEqual([id, 'unknown']);
  });
});

test('a yes criterion: one year of negative cash fails, no years known is no data', () => {
  expect(verdict('fcfPositive5Y', {})).toBe('pass');
  expect(verdict('fcfPositive5Y', { fcfNegativeYears5y: 1 })).toBe('fail');
  expect(verdict('fcfPositive5Y', { fcfNegativeYears5y: null })).toBe('unknown');
});

test('revenue stability: a small worst year OR the growth is enough; one unknown part leaves it unknown unless the other passes', () => {
  expect(verdict('revenueStability5Y', { revenueWorstYear5y: -5, revenueGrowth5y: 0 })).toBe('pass');
  expect(verdict('revenueStability5Y', { revenueWorstYear5y: -20, revenueGrowth5y: 3 })).toBe('pass');
  expect(verdict('revenueStability5Y', { revenueWorstYear5y: -5.1, revenueGrowth5y: 2.9 })).toBe('fail');
  expect(verdict('revenueStability5Y', { revenueWorstYear5y: null, revenueGrowth5y: 4 })).toBe('pass');
  expect(verdict('revenueStability5Y', { revenueWorstYear5y: null, revenueGrowth5y: 1 })).toBe('unknown');
});

test('the options: the window of the share count and the fall of the gross margin from its best', () => {
  expect(verdict('shareCountChange', { sharesChange1y: 3, sharesChange5y: -5 })).toBe('pass');
  expect(verdict('shareCountChange', { sharesChange1y: 3, sharesChange5y: -5 }, { years: 1 })).toBe('fail');
  expect(verdict('grossMargin', { grossMarginDrop5y: 8 })).toBe('pass');
  expect(verdict('grossMargin', { grossMarginDrop5y: 8 }, { maxMarginDrop: 5 })).toBe('fail');
  expect(verdict('grossMargin', { grossMarginDrop5y: null }, { maxMarginDrop: 5 })).toBe('unknown');
});

test('leverage: it does not apply to a bank; a company with no debt passes the interest coverage without a number', () => {
  expect(verdict('netDebtToEbitda', { businessType: 'bank', netDebtToEbitda: null })).toBe('skip');
  expect(verdict('netDebtToEbitda', { businessType: 'regular', netDebtToEbitda: null })).toBe('unknown');
  expect(verdict('interestCoverage', { interestCoverage: null, debtToEquity: 0 })).toBe('pass');
  expect(verdict('interestCoverage', { interestCoverage: null })).toBe('unknown');
});

test('the payout: none without a dividend, endless for a payer without free cash flow', () => {
  expect(facts({ dividendYield: 0, fcfPayout: null }).fcfPayoutRatio).toBe(0);
  expect(facts({ fcfMargin: -2, fcfPayout: null }).fcfPayoutRatio).toBe(Infinity);
  expect(killsOf(facts({ fcfMargin: -2, fcfPayout: null }))).toEqual(['fcfMargin', 'fcfPayoutRatio']);
  expect(facts({ dividendYield: null, fcfPayout: null }).fcfPayoutRatio).toBeNull();
  expect(facts({ dividendYield: 0, dividendCut5y: null }).dpsStable5Y).toBe(false);
  expect(facts({ dividendCut5y: null }).dpsStable5Y).toBeNull();
  expect(facts({ dividendCut5y: true }).dpsStable5Y).toBe(false);
});

test('a kill switch fires only on a proven value', () => {
  const kill = (id: QualityId, over: QualityRaw) => judgeKill(criterionOf(id), facts(over));
  expect([kill('fcfMargin', { fcfMargin: 0 }), kill('fcfMargin', { fcfMargin: 0.1 }), kill('fcfMargin', { fcfMargin: null })]).toEqual(['pass', 'fail', 'unknown']);
  expect([kill('netDebtToEbitda', { netDebtToEbitda: 3 }), kill('netDebtToEbitda', { netDebtToEbitda: 2.9 }), kill('netDebtToEbitda', { netDebtToEbitda: 9, businessType: 'insurer' })]).toEqual(['pass', 'fail', 'skip']);
  expect([kill('interestCoverage', { interestCoverage: 3.9 }), kill('interestCoverage', { interestCoverage: 4 })]).toEqual(['pass', 'fail']);
  expect([kill('fcfPayoutRatio', { fcfPayout: 80 }), kill('fcfPayoutRatio', { fcfPayout: 80.1 })]).toEqual(['fail', 'pass']);
  expect(killsOf(facts())).toEqual([]);
});

test('form and sectors: a partnership is a K-1, a REIT and a trust are marked, a corporation named Trust is not one', () => {
  expect(facts({ name: 'Demo Partners LP' }).form).toBe('k1');
  expect(facts().form).toBe('1099');
  expect(facts({ name: 'Demo Realty Trust', businessType: 'reit' })).toMatchObject({ isReit: true, isTrust: true });
  expect(facts({ name: 'Demo Trust Corporation' }).isTrust).toBe(false);
  const by = (industry: string | null, symbol = 'FAKE') => facts({ industry }, symbol).excludedBy;
  expect([by('Biotechnology'), by('Airlines'), by('Gold'), by('Other Industrial Metals & Mining'), by('Packaged Foods'), by(null), by(null, 'MARA')]).toEqual(['biotech', 'airlines', 'metals', 'metals', null, undefined, 'crypto']);
  const clear = (sector: string | null, industry: string | null = 'Demo') => facts({ sector, industry }).clearSector;
  expect([clear('Consumer Defensive'), clear('Healthcare'), clear('Healthcare', 'Biotechnology'), clear('Healthcare', null), clear('Industrials'), clear('Utilities'), clear('Technology'), clear(null)])
    .toEqual(['staples', 'healthcare', null, undefined, 'industrials', 'utilities', null, undefined]);
});

test('the dividends score is the rounded mean of at least 4 judged criteria', () => {
  expect(facts().dividendsScore).toBe(2);
  expect(facts({ dividendsSum: -1, dividendsJudged: 10 }).dividendsScore).toBe(0);
  expect(facts({ dividendsSum: 9, dividendsJudged: 3 }).dividendsScore).toBeNull();
});

test('the score: 3 for all six, down with each miss, negative by the kill switches, null with too little data', () => {
  expect(CORE_IDS.length).toBe(6);
  expect(qualityScore(facts())).toBe(3);
  expect(qualityScore(facts({ roic: 5 }))).toBe(2);
  expect(qualityScore(facts({ roic: 5, grossMargin: 5 }))).toBe(1);
  expect(qualityScore(facts({ roic: 5, grossMargin: 5, sharesChange5y: 9 }))).toBe(0);
  expect(qualityScore(facts({ roic: null, grossMargin: null }))).toBe(1);
  expect(qualityScore(facts({ roic: null, grossMargin: null, sharesChange5y: null }))).toBeNull();
  expect(qualityScore(facts({ interestCoverage: 1 }))).toBe(-1);
  expect(qualityScore(facts({ interestCoverage: 1, netDebtToEbitda: 5, fcfPayout: 90, name: 'Demo LP' }))).toBe(-3);
  expect(qualityScore(facts({ industry: 'Airlines' }))).toBe(-1);
  expect(qualityScore(qualityFacts('FAKE', {}))).toBeNull();
});

test('the table: one rule key a criterion, a strict border is never looser than the normal one', () => {
  const keys = QUALITY_CRITERIA.flatMap((c) => [c.rule].concat(c.kill ? [c.kill.rule] : []));
  expect(new Set(keys).size).toBe(keys.length);
  QUALITY_CRITERIA.forEach((c) => { if (c.strict !== null) expect(c.test === '>=' ? c.strict > c.border! : c.strict < c.border!).toBe(true); });
});

/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { RATING_SPECS, derivedOf, asRatingParams, cellOf, counted, DEFAULT_PARAMS, DEFAULT_TONE_DARK, DEFAULT_TONE_LIGHT, DEFAULT_TONE_YELLOW, distinctSectors, filterRated, quantile, ratingTone, ratingNum, paysDividend, payersOf, withBorder, withShare, withTone, rate, rateAll, byRating, statsOf, stocksOf, type RatingStock } from './dividend-rating';

// made-up stocks (Demo names, FAKE tickers): only the fields the test needs, the rest is no data
const stock = (ticker: string, values: Record<string, number | null>, extra: Partial<RatingStock> = {}): RatingStock => ({ ticker, name: `Demo ${ticker}`, sector: 'Demo sector', values, ...extra });
const spec = (id: string) => RATING_SPECS.find((s) => s.id === id)!;
const stat = (id: string, border: number | null = spec(id).border, darkCut: number | null = null) => ({ spec: spec(id), coverage: 5, border, darkCut });

test('quantile is taken between neighbours', () => {
  expect(quantile([], 0.5)).toBeNull();
  expect(quantile([1, 2, 3, 4, 5], 0.5)).toBe(3);
  expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
  expect(quantile([1, 2, 3, 4, 5], 0.75)).toBe(4);
});

test('four colours: fail, almost, meet, beat; no data has none', () => {
  const s = stat('debtToEquity', 2, 0.5); // below 2, beats at 0.5 or less
  expect(cellOf(3, s)).toBe('red');
  expect(cellOf(2.3, s)).toBe('yellow'); // within 20% of 2 on the failing side
  expect(cellOf(2.4, s)).toBe('yellow');
  expect(cellOf(2.5, s)).toBe('red');
  expect(cellOf(1.5, s)).toBe('light');
  expect(cellOf(0.4, s)).toBe('dark');
  expect(cellOf(null, s)).toBeNull();
  const up = stat('grossMargin', 40, 70);
  expect(cellOf(35, up)).toBe('yellow');
  expect(cellOf(30, up)).toBe('red');
  expect(cellOf(50, up)).toBe('light');
  expect(cellOf(80, up)).toBe('dark');
});

test('the yellow width is a parameter', () => {
  const s = stat('grossMargin', 40, 70);
  expect(cellOf(35, s, { ...DEFAULT_PARAMS, yellow: 0.05 })).toBe('red');
  expect(cellOf(35, s, { ...DEFAULT_PARAMS, yellow: 0.5 })).toBe('yellow');
});

test('an own variant criterion uses the median of the stocks with data as its border', () => {
  const stocks = [1, 2, 3, 4, 5].map((n) => stock(`FAKE${n}`, { chowder5y: n }));
  const st = statsOf(stocks).find((x) => x.spec.id === 'chowder5y')!;
  expect(st.border).toBe(3);
  expect(st.darkCut).toBe(4);
  expect(cellOf(3, st)).toBe('light');
  expect(cellOf(5, st)).toBe('dark');
  expect(cellOf(2.5, st)).toBe('yellow');
  expect(cellOf(1, st)).toBe('red');
});

test('a criterion no stock has data for is left out of the count', () => {
  const stocks = [stock('FAKE1', { debtToEquity: 1 }), stock('FAKE2', { debtToEquity: 3 })];
  const used = counted(statsOf(stocks));
  expect(used.map((s) => s.spec.id)).toEqual(['debtToEquity']);
  expect(rate(stocks[0]!, statsOf(stocks)).of).toBe(1);
});

test('rating is passed over counted, missing data is not passed, checked N of M', () => {
  const stocks = [
    stock('FAKE1', { debtToEquity: 1, payoutRatio: 30 }), // both pass
    stock('FAKE2', { debtToEquity: 1, payoutRatio: null }), // one passes, one missing
    stock('FAKE3', { debtToEquity: 5, payoutRatio: 90 }), // both fail
    stock('FAKE4', { debtToEquity: null, payoutRatio: 61 }),
  ];
  const [a, b, c, d] = rateAll(stocks);
  expect([a!.rating, a!.checked, a!.of]).toEqual([100, 2, 2]);
  expect([b!.rating, b!.checked, b!.of]).toEqual([50, 1, 2]);
  expect([c!.rating, c!.checked, c!.of]).toEqual([0, 2, 2]);
  expect([d!.rating, d!.checked, d!.of]).toEqual([0, 1, 2]); // yellow does not pass
  expect(d!.judged.find((j) => j.spec.id === 'payoutRatio')!.cell).toBe('yellow');
});

test('changing a threshold changes the result', () => {
  const stocks = [stock('FAKE1', { debtToEquity: 3 }), stock('FAKE2', { debtToEquity: 1 })];
  expect(rateAll(stocks)[0]!.rating).toBe(0);
  expect(rateAll(stocks, { ...DEFAULT_PARAMS, borders: { debtToEquity: 4 } })[0]!.rating).toBe(100);
});

test('asRatingParams keeps only known finite borders and shares in range', () => {
  expect(asRatingParams(null)).toEqual(DEFAULT_PARAMS);
  expect(asRatingParams({ borders: { pe: 20, nope: 1, peg: 'x' }, yellow: 2, dark: 0.5 })).toEqual({ ...DEFAULT_PARAMS, borders: { pe: 20 }, dark: 0.5 });
});

test('an old save without the badge cuts gets the defaults; cuts out of order or out of range too', () => {
  const old = { borders: { pe: 20 }, yellow: 0.3, dark: 0.1 }; // saved before the cuts existed
  expect(asRatingParams(old)).toEqual({ borders: { pe: 20 }, yellow: 0.3, dark: 0.1, toneDark: DEFAULT_TONE_DARK, toneLight: DEFAULT_TONE_LIGHT, toneYellow: DEFAULT_TONE_YELLOW });
  expect(asRatingParams({ ...old, toneDark: 90, toneLight: 60, toneYellow: 20 })).toMatchObject({ toneDark: 90, toneLight: 60, toneYellow: 20 });
  expect(asRatingParams({ ...old, toneDark: 40, toneLight: 60, toneYellow: 20 })).toMatchObject({ toneDark: DEFAULT_TONE_DARK, toneLight: DEFAULT_TONE_LIGHT, toneYellow: DEFAULT_TONE_YELLOW });
  expect(asRatingParams({ ...old, toneDark: 150 })).toMatchObject({ toneDark: DEFAULT_TONE_DARK });
});

test('the badge colour follows the cuts of the params, the defaults are 75, 50 and 30', () => {
  expect([75, 74, 50, 49, 30, 29].map((r) => ratingTone(r))).toEqual(['dark', 'light', 'light', 'yellow', 'yellow', 'red']);
  const own = withTone(withTone(withTone(DEFAULT_PARAMS, 'toneDark', 90), 'toneLight', 70), 'toneYellow', 10);
  expect([90, 89, 70, 69, 10, 9].map((r) => ratingTone(r, own))).toEqual(['dark', 'light', 'light', 'yellow', 'yellow', 'red']);
});

test('the setters change one number, null brings the default back, shares and cuts stay in range', () => {
  const b = withBorder(DEFAULT_PARAMS, 'pe', 20);
  expect(b.borders).toEqual({ pe: 20 });
  expect(withBorder(b, 'pe', null)).toEqual(DEFAULT_PARAMS);
  expect(DEFAULT_PARAMS.borders).toEqual({}); // the default object is not touched
  expect(withShare(DEFAULT_PARAMS, 'yellow', 30).yellow).toBeCloseTo(0.3);
  expect(withShare(DEFAULT_PARAMS, 'dark', 250).dark).toBe(1);
  expect(withShare(withShare(DEFAULT_PARAMS, 'dark', 10), 'dark', null).dark).toBe(DEFAULT_PARAMS.dark);
  expect(withTone(DEFAULT_PARAMS, 'toneDark', -5).toneDark).toBe(0);
  expect(withTone(withTone(DEFAULT_PARAMS, 'toneYellow', 5), 'toneYellow', null).toneYellow).toBe(DEFAULT_TONE_YELLOW);
});

test('ratingNum rounds to two decimals and adds the unit sign', () => {
  expect([ratingNum(1.2345, '%'), ratingNum(3, 'x'), ratingNum(7), ratingNum(null, '%')]).toEqual(['1.23%', '3x', '7', '--']);
});

test('sorting by rating, numbers with missing last, text, and ties by ticker', () => {
  const rows = rateAll([stock('FAKE2', { debtToEquity: 1, dividendYield: 2 }), stock('FAKE1', { debtToEquity: 1, dividendYield: null }), stock('FAKE3', { debtToEquity: 9, dividendYield: null })]);
  expect(byRating(rows).map((r) => r.ticker)).toEqual(['FAKE2', 'FAKE1', 'FAKE3']);
});

test('search and sector filters; a missing one is a dash', () => {
  const rows = rateAll([stock('FAKE1', {}, { sector: 'Tech' }), stock('FAKE2', {}, { sector: '' }), stock('FAKE3', {}, { sector: 'Tech', name: 'Another Demo' })]);
  expect(filterRated(rows, { search: '', sector: '' })).toHaveLength(3);
  expect(filterRated(rows, { search: 'another', sector: '' }).map((r) => r.ticker)).toEqual(['FAKE3']);
  expect(filterRated(rows, { search: '', sector: '-' }).map((r) => r.ticker)).toEqual(['FAKE2']);
  expect(filterRated(rows, { search: '', sector: 'Tech' }).map((r) => r.ticker)).toEqual(['FAKE1', 'FAKE3']);
  expect(distinctSectors(rows)).toEqual(['-', 'Tech']);
});

test('stocksOf reads criteria.json rows and joins the compounders values by ticker', () => {
  const json = { schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector', 'debtToEquity'], rows: [['FAKE1', 'Demo One', 'Tech', 1.5], ['FAKE2', 'Demo Two', null, null]] };
  const out = stocksOf(json, { fields: ['ticker', 'roce'], rows: [['FAKE1', 25]] });
  expect(out.map((s) => s.ticker)).toEqual(['FAKE1', 'FAKE2']);
  expect(out[0]!.values.debtToEquity).toBe(1.5);
  expect(out[0]!.values.roce).toBe(25);
  expect(out[1]!.values.roce).toBeNull();
  expect(out[1]!.sector).toBe('');
  expect(stocksOf({ nope: 1 }, null)).toEqual([]);
});

test('the minimal goals of the owner screen are the default borders, not the median', () => {
  const border = (id: string) => `${spec(id).dir} ${spec(id).border}`;
  expect(border('roe')).toBe('above 20');
  expect(border('roic')).toBe('above 20');
  expect(border('epsGrowthNextYear')).toBe('above 7');
  expect(border('grossMargin')).toBe('above 40');
  expect(border('fcfMargin')).toBe('above 10');
  expect(border('capexToRevenue5y')).toBe('below 5');
  expect(border('revenueGrowth')).toBe('above 5');
  expect(border('epsGrowth5y')).toBe('above 7');
  expect(border('debtToEquity')).toBe('below 2');
  expect(border('netDebtToEbitda')).toBe('below 3');
  // the stocks' own median does not move them
  const stocks = [1, 2, 3].map((n) => stock(`FAKE${n}`, { roe: n, netDebtToEbitda: n * 10 }));
  const st = statsOf(stocks);
  expect(st.find((x) => x.spec.id === 'roe')!.border).toBe(20);
  expect(st.find((x) => x.spec.id === 'netDebtToEbitda')!.border).toBe(3);
  // and the border stays tunable
  expect(statsOf(stocks, { ...DEFAULT_PARAMS, borders: { roe: 2 } }).find((x) => x.spec.id === 'roe')!.border).toBe(2);
});

test('derived FCF yield is 100 / pFcf, only for pFcf above 0', () => {
  expect(derivedOf({ pFcf: 20, dividendYield: 2 })).toEqual({ fcfYield: 5, fcfAboveDividend: 1 });
  expect(derivedOf({ pFcf: 100, dividendYield: 2 })).toEqual({ fcfYield: 1, fcfAboveDividend: 0 });
  expect(derivedOf({ pFcf: 0, dividendYield: 2 })).toEqual({ fcfYield: null, fcfAboveDividend: null });
  expect(derivedOf({ pFcf: null, dividendYield: 2 })).toEqual({ fcfYield: null, fcfAboveDividend: null });
  expect(derivedOf({ pFcf: -5, dividendYield: 2 })).toEqual({ fcfYield: null, fcfAboveDividend: null });
});

test('a non-payer (dividend yield 0) has no data for FCF yield above dividend yield', () => {
  expect(derivedOf({ pFcf: 20, dividendYield: 0 })).toEqual({ fcfYield: 5, fcfAboveDividend: null });
  expect(derivedOf({ pFcf: 20, dividendYield: null })).toEqual({ fcfYield: 5, fcfAboveDividend: null });
});

test('stocksOf reads the new fields, 0 of forwardPe and pFcf is no data, derived values follow', () => {
  const rows = [['FAKE1', 12, 20, 2, 3], ['FAKE2', 0, 0, 2, -1], ['FAKE3', 15, 50, 0, 1]];
  const out = stocksOf({ schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'forwardPe', 'pFcf', 'dividendYield', 'cDivCover'], rows }, null);
  expect(out[0]!.values).toMatchObject({ forwardPe: 12, pFcf: 20, fcfYield: 5, fcfAboveDividend: 1, cDivCover: 3 });
  expect(out[1]!.values).toMatchObject({ forwardPe: null, pFcf: null, fcfYield: null, fcfAboveDividend: null, cDivCover: -1 });
  expect(out[2]!.values).toMatchObject({ fcfYield: 2, fcfAboveDividend: null });
});

test('the Yes/No criterion: green on Yes, red on No, empty without data, no border box needed', () => {
  const st = statsOf([stock('FAKE1', { fcfAboveDividend: 1 })]).find((x) => x.spec.id === 'fcfAboveDividend')!;
  expect(st.spec.yesNo).toBe(true);
  expect(st.border).toBe(1);
  expect(cellOf(1, st)).toBe('light');
  expect(cellOf(0, st)).toBe('red');
  expect(cellOf(null, st)).toBeNull();
});

test('new criteria use the median as border, are left out without data and grow the denominator', () => {
  const none = [stock('FAKE1', { debtToEquity: 1 })];
  expect(counted(statsOf(none)).some((s) => ['forwardPe', 'pFcf', 'fcfYield', 'fcfAboveDividend', 'cDivCover'].includes(s.spec.id))).toBe(false);
  const stocks = [1, 2, 3].map((n) => stock(`FAKE${n}`, { debtToEquity: 1, forwardPe: n * 10, cDivCover: n, ...derivedOf({ pFcf: n * 10, dividendYield: 1 }) }));
  const stats = statsOf(stocks);
  expect(stats.find((s) => s.spec.id === 'forwardPe')!.border).toBe(20);
  expect(stats.find((s) => s.spec.id === 'cDivCover')!.border).toBe(2);
  expect(stats.find((s) => s.spec.id === 'fcfYield')!.border).toBe(5);
  const r = rate(stocks[0]!, stats);
  expect(r.of).toBe(5); // debtToEquity, forwardPe, fcfYield, fcfAboveDividend, cDivCover
});

test('the ten criteria of the rating part are read from the joined compounders table, a gap is no data and fails', () => {
  const ids = ['epsGrowthTtm', 'epsGrowthLy', 'netMarginTtm', 'netMargin5y', 'grossMargin5y', 'fcfMargin5y', 'capexToRevenueTtm', 'roce5y', 'roe5y', 'roic5y'];
  expect(ids.every((id) => RATING_SPECS.find((s) => s.id === id)?.source === 'rating')).toBe(true);
  expect(RATING_SPECS.find((s) => s.id === 'capexToRevenueTtm')!.dir).toBe('below');
  expect(RATING_SPECS.find((s) => s.id === 'roe5y')!.border).toBeNull();
  const json = { schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector'], rows: [['FAKE1', 'Demo One', 'Tech'], ['FAKE2', 'Demo Two', 'Tech']] };
  const out = stocksOf(json, { fields: ['ticker', 'roce', ...ids], rows: [['FAKE1', 25, 9, 8, 11, 12, 45, 11, 3, 22, 15, 18]] });
  expect(out[0]!.values.epsGrowthTtm).toBe(9);
  expect(out[0]!.values.roic5y).toBe(18);
  expect(out[1]!.values.epsGrowthTtm).toBeNull();
  const stats = statsOf(out);
  const eps = stats.find((s) => s.spec.id === 'epsGrowthTtm')!;
  expect(eps.border).toBe(7);
  expect(cellOf(out[0]!.values.epsGrowthTtm, eps)).not.toBeNull();
  expect(rate(out[1]!, stats).judged.find((j) => j.spec.id === 'epsGrowthTtm')!.cell).toBeNull();
  expect(rate(out[0]!, stats).checked).toBeGreaterThanOrEqual(11);
  expect(rate(out[1]!, stats).checked).toBe(0);
  expect(asRatingParams({ borders: { roe5y: 12, nope: 3 } }).borders).toEqual({ roe5y: 12 });
});

test('a P/E or PEG of 0 is no data: no colour, not in the median', () => {
  const rows = [0, 10, 20, 30].map((x, i) => [`FAKE${i}`, `Demo ${i}`, 'Demo sector', x, x / 10]);
  const out = stocksOf({ schemaVersion: 1, criteriaVersion: 1, generatedAt: 't', asOf: { feed: 't', price: null }, defs: [], stops: [], fields: ['ticker', 'name', 'sector', 'pe', 'peg'], rows }, null);
  expect(out.map((s) => s.values.pe)).toEqual([null, 10, 20, 30]);
  expect(out.map((s) => s.values.peg)).toEqual([null, 1, 2, 3]);
  const stats = statsOf(out);
  const pe = stats.find((s) => s.spec.id === 'pe')!;
  expect([pe.coverage, pe.border]).toEqual([3, 20]);
  expect(rateAll(out).map((s) => s.rating)).toEqual([0, 100, 100, 0]);
});

test('only a current payer is a candidate: no yield, a zero yield and a suspended dividend with a past streak are out', () => {
  const stocks = [
    stock('FAKE1', { dividendYield: 3 }),
    stock('FAKE2', { dividendYield: 0, roe: 90 }), // never paid, however good the rest is
    stock('FAKE3', { dividendYield: 0, dividendStreak: 4, payoutRatio: 30 }), // suspended or cut to zero
    stock('FAKE4', { dividendYield: null }), // the feed cannot tell
    stock('FAKE5', {}),
  ];
  expect(stocks.map(paysDividend)).toEqual([true, false, false, false, false]);
  expect(payersOf(stocks).map((s) => s.ticker)).toEqual(['FAKE1']);
});

test('the medians are taken over the payers, not over the zeros of the others', () => {
  const stocks = [0, 0, 0, 2, 4].map((y, i) => stock(`FAKE${i}`, { dividendYield: y }));
  expect(statsOf(payersOf(stocks)).find((x) => x.spec.id === 'dividendYield')!.border).toBe(3);
});

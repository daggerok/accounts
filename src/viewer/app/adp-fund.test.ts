/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { adpSlices, fundInfo } from './adp-fund';

test('the fund of the plan is known by the name mykplan prints', () => {
  expect(fundInfo('State Street S&P 500 Index Securities Lending - Class X')?.isin).toBe('US8569177376');
  expect(fundInfo('State Street Equity 500 Index Fund - Class K')).toBeNull();
  expect(fundInfo('State Street S&P 500 Index Securities Lending - Class X')!.docs.every((d) => /^https:\/\//.test(d.url))).toBe(true);
});

test('the funds as allocation slices: official name when known, the largest first, shares of the whole', () => {
  const s = adpSlices([{ fund: 'DEMO SMALL', value: 25 }, { fund: 'DEMO BIG', value: 75 }]);
  expect(s.map((x) => [x.name, x.pct])).toEqual([['DEMO BIG', 75], ['DEMO SMALL', 25]]);
  expect(adpSlices([])).toEqual([]);
});

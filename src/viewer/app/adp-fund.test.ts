/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { fundInfo } from './adp-fund';

test('the fund of the plan is known by the name mykplan prints', () => {
  expect(fundInfo('State Street S&P 500 Index Securities Lending - Class X')?.isin).toBe('US8569177376');
  expect(fundInfo('State Street Equity 500 Index Fund - Class K')).toBeNull();
  expect(fundInfo('State Street S&P 500 Index Securities Lending - Class X')!.docs.every((d) => /^https:\/\//.test(d.url))).toBe(true);
});

/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { CHART_URL, chartAllowed, chartUrl, parseChart, parseJsonp } from './chart';

test('the price history URL encodes like the site; JSONP is unwrapped', () => {
  const u = chartUrl(['AAA', 'SPY'], new Date(2023, 10, 1), new Date(2026, 10, 25), 'MONTHLY');
  expect(u).toBe('https://fastquote.fidelity.com/service/marketdata/historical/chart/json?corpActions=Y&timestamp=start&symbols=AAA%2CSPY&startDate=2023%2F11%2F01-00%3A00%3A00&endDate=2026%2F11%2F25-23%3A59%3A59&barWidth=MONTHLY&extendedHours=N&productid=researchexperience&callback=cb');
  expect(parseJsonp('\n cb({"a":1});')).toEqual({ a: 1 });
  expect(() => parseJsonp('<html>login</html>')).toThrow('not JSONP');
});

test('only a GET of the chart address with a query is allowed', () => {
  expect(chartAllowed('GET', chartUrl(['AAAAX'], new Date(2016, 0, 1), new Date(2026, 0, 1), 'DAILY'))).toBe(true);
  expect(chartAllowed('POST', `${CHART_URL}?a=1`)).toBe(false);
  expect(chartAllowed('GET', CHART_URL)).toBe(false);
  expect(chartAllowed('GET', `${CHART_URL}?a=1#x`)).toBe(false);
  expect(chartAllowed('GET', 'https://fastquote.fidelity.com/service/other?a=1')).toBe(false);
  expect(chartAllowed('GET', `https://example.com/?u=${CHART_URL}?a=1`)).toBe(false);
});

test('price history: bars by day oldest first, a bad close dropped, cash dividends by ex-date (not splits)', () => {
  const exDate = String(Date.UTC(2024, 0, 15) / 1000);
  const answer = {
    Symbol: [{
      Identifier: 'AAA',
      RequestedSymbol: 'aaa',
      BarList: { BarRecord: [{ lt: '2024/01/28-00:00:00', cl: '11.5' }, { lt: '2023/11/28-00:00:00', cl: '10' }, { lt: '2023/12/28-00:00:00', cl: '10.25' }, { lt: '2023/12/29-00:00:00', cl: '0' }, { lt: 'x', cl: '9' }] },
      CorporateActions: { CorporateActionsList: [{ actionType: 'CD.R', rate: '1', exDate }, { actionType: 'SP', rate: '2', exDate }] },
    }],
  };
  const s = parseChart(answer);
  expect(s.AAA!.bars).toEqual([{ date: '2023-11-28', close: 10 }, { date: '2023-12-28', close: 10.25 }, { date: '2024-01-28', close: 11.5 }]);
  expect(s.AAA!.dividends).toEqual({ '2024-01-15': 1 });
  expect(() => parseChart({})).toThrow('no Symbol');
});

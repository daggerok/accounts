/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Each Summary page keeps its own Line | Candles pick inside accounts.prefs (plan accounts-candles-plan, 2026-12-07)
import { expect, test } from 'bun:test';
import { PICK_DEFAULTS, asBalanceCharts, asChartPick, pickOf, withPick } from './chart-pick';
import { DEFAULT_PREFS, loadPrefs } from './prefs';

test('defaults: Line, Return and W on every page', () => {
  expect(PICK_DEFAULTS.period).toEqual({ view: 'line', interval: 'W', mode: 'return' });
  expect(PICK_DEFAULTS.adpPeriod).toEqual({ view: 'line', interval: 'W', mode: 'return' });
  expect(PICK_DEFAULTS.mixPeriod).toEqual({ view: 'line', interval: 'W', mode: 'return' });
  expect(pickOf({}, 'adpPeriod')).toEqual(PICK_DEFAULTS.adpPeriod);
  expect(DEFAULT_PREFS.balanceChart).toEqual({});
});

test('a saved pick is cleaned part by part: D, a broken view or mode take the page default', () => {
  expect(asChartPick({ view: 'candles', interval: 'M', mode: 'balance' }, 'period')).toEqual({ view: 'candles', interval: 'M', mode: 'balance' });
  expect(asChartPick({ view: 'bars', interval: 'D', mode: 'x' }, 'adpPeriod')).toEqual(PICK_DEFAULTS.adpPeriod);
  expect(asChartPick('candles', 'mixPeriod')).toEqual(PICK_DEFAULTS.mixPeriod);
  expect(asBalanceCharts({ period: { view: 'candles' }, other: { view: 'candles' } })).toEqual({ period: { view: 'candles', interval: 'W', mode: 'return' } });
  expect(asBalanceCharts([1])).toEqual({});
});

test('a change of one page keeps the view and mode of the others, the interval is shared', () => {
  const saved = withPick({ adpPeriod: { view: 'candles', interval: 'Y', mode: 'balance' } }, 'period', { view: 'candles' });
  expect(saved.adpPeriod).toEqual({ view: 'candles', interval: 'Y', mode: 'balance' });
  expect(saved.period).toEqual({ view: 'candles', interval: 'Y', mode: 'return' });
  const m = withPick(saved, 'mixPeriod', { interval: 'M' });
  expect(m.period).toEqual({ view: 'candles', interval: 'M', mode: 'return' });
  expect(m.adpPeriod).toEqual({ view: 'candles', interval: 'M', mode: 'balance' });
  expect(m.mixPeriod).toEqual({ view: 'line', interval: 'M', mode: 'return' });
  expect(pickOf(m, 'period').interval).toBe('M');
  expect(pickOf({}, 'mixPeriod').interval).toBe('W');
});

test('loadPrefs reads balanceChart through the cleaner', () => {
  const p = loadPrefs({ getItem: () => JSON.stringify({ balanceChart: { mixPeriod: { view: 'candles', interval: 'Q', mode: 'balance' }, period: 5 } }) });
  expect(p.balanceChart).toEqual({ mixPeriod: { view: 'candles', interval: 'Q', mode: 'balance' }, period: PICK_DEFAULTS.period });
});

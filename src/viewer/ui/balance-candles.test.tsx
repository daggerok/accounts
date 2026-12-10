/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Line | Candles on a balance chart (plan accounts-candles-plan, 2026-12-07): the controls row always shown, Line by
// default, Candles in the chosen interval, every control clickable (in the Line view an interval switches to the candles,
// % | $ changes the line), only what cannot give two candles dimmed with the reason, each page its own pick. Made-up values only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { addDays } from '../../shared/dates';
import type { Point } from '../../shared/history';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

const TODAY = '2026-12-07';
function daily(from: string, to: string): Point[] {
  const out: Point[] = [];
  for (let d = from, v = 1000; d <= to; d = addDays(d, 1)) {
    const wd = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) { out.push({ date: d, value: v }); v += wd === 3 ? -4 : 3; }
  }
  return out;
}

test('Fidelity: Line first, a W click shows W candles, M, % | $; no D; the 401k page keeps its own pick and draws month ends with the hint', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { BalanceChart } = await import('./BalanceChart');
  const { prefs, setPrefs } = await import('../app/prefs');
  setPrefs({ period: '1Y', adpPeriod: '1Y', balanceChart: {} });
  const series = daily('2026-01-02', '2026-12-04');
  const k401 = [{ date: '2026-10-30', value: 500 }, { date: '2026-11-30', value: 510 }];
  document.body.innerHTML = '<div id="f"></div><div id="k"></div>';
  const f = createRoot(document.getElementById('f')!);
  const k = createRoot(document.getElementById('k')!);
  await act(async () => {
    f.render(<BalanceChart series={series} flows={[]} of="period" today={TODAY} />);
    k.render(<BalanceChart series={k401} flows={[]} of="adpPeriod" source="ADP 401k" today={TODAY} progress={{ source: 'ADP 401k', done: 40, total: 300 }} />);
  });
  const fid = document.getElementById('f')!;
  const adp = document.getElementById('k')!;
  const view = (box: HTMLElement) => box.querySelector<HTMLButtonElement>('[data-chart-controls] [role=switch][aria-label="Chart view"]')!;
  const pill = (box: HTMLElement, v: string) => Array.from(box.querySelectorAll<HTMLButtonElement>('[data-chart-controls] [role=radio]')).find((b) => b.textContent === v)!;
  const mode = (box: HTMLElement) => box.querySelector<HTMLButtonElement>('[data-chart-controls] [role=switch][aria-label="Return or balance"]')!;
  // Line by default: the line is drawn; the intervals are W M Q Y (no D: a day has one close) and they work
  expect(fid.querySelector('[data-candle-chart]')).toBeNull();
  expect(fid.querySelector('path[data-fill]')).not.toBeNull();
  expect(view(fid).getAttribute('data-toggle')).toBe('line');
  expect(Array.from(fid.querySelectorAll('[data-chart-controls] [role=radio]')).map((b) => b.textContent)).toEqual(['W', 'M', 'Q', 'Y']);
  expect(pill(fid, 'W').getAttribute('aria-disabled')).toBeNull();
  expect(mode(fid).getAttribute('aria-disabled')).toBeNull();
  // a W click in the Line view: the candles of the year (1Y) in W
  await act(async () => pill(fid, 'W').click());
  expect(prefs.get().balanceChart.period).toEqual({ view: 'candles', interval: 'W', mode: 'return' });
  // 49 weeks of the year do not fit the 200 px of a box the test cannot measure: the newest that fit at 4 px a candle,
  // the floor's hint names M (phase 4: zoom and pan)
  const candles = fid.querySelectorAll('[data-candle]');
  const fit = Number(fid.querySelector<HTMLElement>('[data-candle-chart]')!.dataset.fit);
  expect(fit).toBeGreaterThan(30);
  expect(candles.length).toBe(fit);
  expect(fid.querySelector('[data-fit-hint]')!.textContent).toBe('W does not fit: pan or pick M');
  expect(fid.querySelectorAll('[data-candle][data-live]').length).toBe(0);
  expect(fid.querySelector('[data-candle-note]')).toBeNull();
  expect(pill(fid, 'W').getAttribute('aria-checked')).toBe('true');
  // Y has one year of history only: off as too short; a click on it changes nothing
  expect(pill(fid, 'Y').getAttribute('title')).toBe('Not enough history for candles');
  await act(async () => pill(fid, 'Y').click());
  expect(prefs.get().balanceChart.period!.interval).toBe('W');
  // M: one candle a month of the year back to the start of 1Y
  await act(async () => pill(fid, 'M').click());
  expect(prefs.get().balanceChart.period!.interval).toBe('M');
  expect(fid.querySelectorAll('[data-candle]').length).toBe(12);
  // green when a candle closes at or over its open, red under it; the wick never crosses the body
  fid.querySelectorAll('[data-candle]').forEach((c) => {
    const body = c.querySelector('rect')!;
    expect(body.getAttribute('fill')).toBe(c.getAttribute('data-candle') === 'up' ? 'var(--gain)' : 'var(--loss)');
    const top = Number(body.getAttribute('y'));
    const bottom = top + Number(body.getAttribute('height'));
    c.querySelectorAll('line').forEach((l) => {
      const ys = [Number(l.getAttribute('y1')), Number(l.getAttribute('y2'))];
      expect(Math.max(...ys) <= top + 1e-9 || Math.min(...ys) >= bottom - 1e-9).toBe(true);
    });
  });
  // Return: values as a unit price; Balance: dollars on the value lines
  expect(Array.from(fid.querySelectorAll('[data-level]')).some((l) => l.textContent!.startsWith('$'))).toBe(false);
  await act(async () => mode(fid).click());
  expect(prefs.get().balanceChart.period!.mode).toBe('balance');
  expect(Array.from(fid.querySelectorAll('[data-level]')).every((l) => l.textContent!.startsWith('$'))).toBe(true);
  // back to the line: % | $ changes the line itself and the view stays Line (owner 2026-12-08, answer 1a)
  await act(async () => view(fid).click());
  expect(fid.querySelector('[data-candle-chart]')).toBeNull();
  const levels = () => Array.from(fid.querySelectorAll('[data-line-chart] [data-level]')).map((l) => l.textContent!);
  expect(levels().length).toBeGreaterThan(0);
  expect(levels().every((l) => l.startsWith('$'))).toBe(true);
  await act(async () => mode(fid).click());
  expect(prefs.get().balanceChart.period).toEqual({ view: 'line', interval: 'M', mode: 'return' });
  expect(fid.querySelector('[data-candle-chart]')).toBeNull();
  expect(levels().length).toBeGreaterThan(0);
  expect(levels().every((l) => l.endsWith('%'))).toBe(true);
  await act(async () => mode(fid).click());
  expect(prefs.get().balanceChart.period).toEqual({ view: 'line', interval: 'M', mode: 'balance' });
  expect(levels().every((l) => l.startsWith('$'))).toBe(true);
  // the 401k page: its own view and mode untouched, the interval is the shared M; two month ends give two M candles of one close each, drawn with the hint
  expect(prefs.get().balanceChart.adpPeriod).toEqual({ view: 'line', interval: 'M', mode: 'return' });
  expect(view(adp).getAttribute('aria-disabled')).toBeNull();
  await act(async () => view(adp).click());
  expect(prefs.get().balanceChart.adpPeriod!.view).toBe('candles');
  expect(adp.querySelectorAll('[data-candle]').length).toBe(2);
  expect(pill(adp, 'M').getAttribute('aria-checked')).toBe('true');
  expect(adp.querySelector('[data-candle-note]')!.textContent).toBe('401k daily balances: 40 of 300 days read');
  // Q and Y cannot give two candles: dimmed with the reason
  expect(pill(adp, 'Q').getAttribute('title')).toBe('Not enough history for candles');
  await act(async () => { f.unmount(); k.unmount(); });
  setPrefs({ balanceChart: {} });
});

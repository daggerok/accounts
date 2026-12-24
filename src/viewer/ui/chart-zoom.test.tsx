/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Zoom and pan of a balance chart (plan accounts-candles-plan, phase 4, owner 2026-12-07): on the card only Ctrl or Cmd
// + wheel zooms (a plain wheel is the page's), in ⤢ a plain wheel zooms too; ↺, a double click and a period pill bring
// the period back; Line -> Candles keeps the span. Made-up values only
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
const frame = () => new Promise((r) => setTimeout(r, 40));

test('card: a plain wheel scrolls the page, Ctrl + wheel zooms out, a period pill and ↺ and a double click reset; ⤢: a plain wheel zooms', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { BalanceChart } = await import('./BalanceChart');
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ period: '3M', balanceChart: {} });
  const series = daily('2025-01-02', '2026-12-04');
  document.body.innerHTML = '<div id="card"></div><div id="big"></div>';
  const card = createRoot(document.getElementById('card')!);
  const big = createRoot(document.getElementById('big')!);
  await act(async () => {
    card.render(<BalanceChart series={series} flows={[]} of="period" today={TODAY} />);
    big.render(<BalanceChart series={series} flows={[]} of="period" today={TODAY} big />);
  });
  const box = (id: string) => document.getElementById(id)!;
  const chart = (id: string) => box(id).querySelector<HTMLElement>('[data-line-chart]')!;
  const reset = (id: string) => box(id).querySelector<HTMLButtonElement>('[data-zoom-reset]')!;
  const wheel = async (id: string, init: WheelEventInit) => {
    const e = new WheelEvent('wheel', { clientX: 120, cancelable: true, bubbles: true, ...init });
    // happy-dom's WheelEvent drops the modifier keys and the pointer of its init: set them as a browser does
    Object.defineProperty(e, 'ctrlKey', { value: !!init.ctrlKey });
    Object.defineProperty(e, 'metaKey', { value: !!init.metaKey });
    Object.defineProperty(e, 'clientX', { value: 120 });
    await act(async () => { chart(id).dispatchEvent(e); await frame(); });
    return e;
  };
  const home = chart('card').dataset.window!;
  const [from, to] = home.split('-').map(Number);
  expect(to).toBe(series.length - 1);
  expect(reset('card').disabled).toBe(true);
  // a plain wheel on the card: not taken, the page scrolls
  const plain = await wheel('card', { deltaY: 100 });
  expect(plain.defaultPrevented).toBe(false);
  expect(chart('card').dataset.window).toBe(home);
  // Ctrl + wheel down: zoom out, more of the series, the reset turns on
  const ctrl = await wheel('card', { deltaY: 100, ctrlKey: true });
  expect(ctrl.defaultPrevented).toBe(true);
  const [from2, to2] = chart('card').dataset.window!.split('-').map(Number);
  expect(to2 - from2).toBeGreaterThan(to! - from!);
  expect(reset('card').disabled).toBe(false);
  // ↺: the period again
  await act(async () => reset('card').click());
  expect(chart('card').dataset.window).toBe(home);
  expect(reset('card').disabled).toBe(true);
  // Cmd + wheel up: zoom in; a double click: the period again
  await wheel('card', { deltaY: -100, metaKey: true });
  expect(chart('card').dataset.window).not.toBe(home);
  await act(async () => { chart('card').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  expect(chart('card').dataset.window).toBe(home);
  // zoomed, then Candles: the same span as W candles; a period pill brings the period back
  await wheel('card', { deltaY: 100, ctrlKey: true });
  const span = chart('card').dataset.window;
  await act(async () => box('card').querySelector<HTMLButtonElement>('[role=switch][aria-label="Chart view"]')!.click());
  expect(box('card').querySelector('[data-candle-chart]')).not.toBeNull();
  expect(reset('card').disabled).toBe(false);
  await act(async () => box('card').querySelector<HTMLButtonElement>('[role=switch][aria-label="Chart view"]')!.click());
  expect(chart('card').dataset.window).toBe(span);
  const pill = Array.from(box('card').querySelectorAll<HTMLButtonElement>('[data-pills] [role=radio]')).find((b) => b.textContent === '3M')!;
  await act(async () => pill.click());
  expect(chart('card').dataset.window).toBe(home);
  // ⤢: a plain wheel zooms; the card keeps its own window
  const bigHome = chart('big').dataset.window;
  const inBig = await wheel('big', { deltaY: 100 });
  expect(inBig.defaultPrevented).toBe(true);
  expect(chart('big').dataset.window).not.toBe(bigHome);
  expect(chart('card').dataset.window).toBe(home);
  await act(async () => { card.unmount(); big.unmount(); });
  setPrefs({ balanceChart: {} });
});

test('steps past the edge are not kept: the first steps back pan and zoom at once', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { BalanceChart } = await import('./BalanceChart');
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ period: '3M', balanceChart: {} });
  document.body.innerHTML = '<div id="edge"></div>';
  const root = createRoot(document.getElementById('edge')!);
  await act(async () => { root.render(<BalanceChart series={daily('2025-01-02', '2026-12-04')} flows={[]} of="period" today={TODAY} big />); });
  const chart = () => document.querySelector<HTMLElement>('#edge [data-line-chart]')!;
  const wheel = async (init: WheelEventInit) => {
    const e = new WheelEvent('wheel', { clientX: 120, cancelable: true, bubbles: true, ...init });
    Object.defineProperty(e, 'clientX', { value: 120 });
    await act(async () => { chart().dispatchEvent(e); await frame(); });
    return chart().dataset.window!;
  };
  const times = async (n: number, init: WheelEventInit) => { for (let i = 0; i < n; i++) await wheel(init); return chart().dataset.window!; };
  // the newest edge: 20 steps further change nothing, one step back moves
  const home = chart().dataset.window!;
  expect(await times(20, { deltaX: 100, deltaY: 0 })).toBe(home);
  expect(await wheel({ deltaX: -100, deltaY: 0 })).not.toBe(home);
  // zoomed out to the whole series and 20 steps further, one step in zooms
  await times(40, { deltaY: 100 });
  const whole = chart().dataset.window!;
  expect(await times(20, { deltaY: 100 })).toBe(whole);
  expect(await wheel({ deltaY: -100 })).not.toBe(whole);
  await act(async () => { root.unmount(); });
  setPrefs({ balanceChart: {} });
});

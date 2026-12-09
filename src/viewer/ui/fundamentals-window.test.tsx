/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The one Fundamentals window (owner 2026-12-09), built by the host only once a ticker asked for it (review PERF10): the
// tickers draw the button alone, the window of the last opened symbol stays (its charts keep their zoom), another symbol's
// lets it go; an ETF has the charts alone, cash is no button
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { quietFrameRefusals } from '../app/quiet-frames';

let loud: () => void = () => {};
let realFetch: typeof fetch;

beforeAll(() => {
  // no network: tv.js and the frames count as loaded, and no animation runs (Zoom then opens and closes at once)
  GlobalRegistrator.register({ url: 'http://localhost/', settings: { handleDisabledFileLoadingAsSuccess: true } });
  loud = quietFrameRefusals();
  // no network: the Stocks name of a ticker (app/company-name.ts) is not found, the head shows the frame's name
  realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
  (Element.prototype as { animate?: unknown }).animate = undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => {
  loud();
  globalThis.fetch = realFetch;
  return GlobalRegistrator.unregister();
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const pos = (symbol: string, over: Record<string, unknown> = {}) => ({ account: 'X00000001', kind: 'position' as const, symbol, description: 'Made up', securityType: 'Equity', fields: {}, ...over });

async function mount(children: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundamentalsHost } = await import('./Fundamentals');
  const { fundWindow } = await import('../app/fund-window');
  fundWindow.set({ p: null, open: false, origin: null });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<>{children}<FundamentalsHost /></>));
  return { act, root };
}
const windows = () => document.querySelectorAll('[data-head-looks]').length;
const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-ticker]'));

test('only the opened or kept symbol has a window; a never opened ticker draws the button alone', async () => {
  const { TickerButton } = await import('./TickerButton');
  const { act, root } = await mount(<>{['AAAA', 'BBBB', 'CCCC'].map((s) => <TickerButton key={s} symbol={s} p={pos(s)} />)}</>);
  expect(buttons()).toHaveLength(3);
  expect(windows()).toBe(0);
  await act(async () => buttons()[0]!.click());
  expect(windows()).toBe(1);
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('aria-label')).toContain('AAAA');
  // a stock: the charts first, the Chart | Fundamentals pill and the page under them
  expect(document.querySelector('[data-fund-scroll]')!.getAttribute('data-fund-scroll')).toBe('chart');
  expect(document.querySelector('[data-fund-rail]')).not.toBeNull();
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(500); });
  expect(windows()).toBe(1); // closed but kept, hidden
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('data-parked')).toBe('on');
  await act(async () => buttons()[1]!.click());
  await act(async () => { await wait(500); });
  expect(windows()).toBe(1); // AAAA let go, BBBB's is the one
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('aria-label')).toContain('BBBB');
  await act(async () => root.unmount());
});

test('an ETF opens the charts alone, no Chart | Fundamentals pill and no page rail; cash is plain text', async () => {
  const { TickerButton } = await import('./TickerButton');
  const { act, root } = await mount(<>
    <TickerButton symbol="VOOX" p={pos('VOOX', { securityType: 'Exchange Traded' })} />
    <TickerButton symbol="SPAXX**" p={pos('SPAXX**', { kind: 'core', securityType: 'Money Market' })} />
    <TickerButton symbol="FXAIX" p={pos('FXAIX', { securityType: 'Mutual Fund' })} />
  </>);
  expect(buttons().map((b) => b.getAttribute('data-ticker'))).toEqual(['VOOX', 'FXAIX']); // the cash has none
  expect(document.body.textContent).toContain('SPAXX**');
  await act(async () => buttons()[0]!.click());
  expect(windows()).toBe(1);
  expect(document.querySelector('[data-tv-charts]')).not.toBeNull();
  expect(document.querySelector('[data-fund-rail]')).toBeNull();
  expect(document.querySelector('[data-fundamentals-frame]')).toBeNull();
  expect(Array.from(document.querySelectorAll('[role=radio]')).map((r) => r.textContent)).not.toContain('Fundamentals');
  await act(async () => root.unmount());
});

test('a ticker with no row of its own finds its type among the held securities; an unknown one has the charts alone', async () => {
  const { TickerButton } = await import('./TickerButton');
  const { held, heldBySymbol } = await import('../app/fund-window');
  held.set(heldBySymbol([pos('HELDS'), pos('SPAXX**', { kind: 'core', securityType: 'Money Market' })]));
  const { act, root } = await mount(<><TickerButton symbol="HELDS" /><TickerButton symbol="SPAXX" /><TickerButton symbol="OTHR" /></>);
  expect(buttons().map((b) => b.getAttribute('data-ticker'))).toEqual(['HELDS', 'OTHR']); // the money market fund is cash
  await act(async () => buttons()[0]!.click());
  expect(document.querySelector('[data-fund-rail]')).not.toBeNull(); // a held stock: the page too
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(500); });
  await act(async () => buttons()[1]!.click());
  await act(async () => { await wait(500); });
  expect(document.querySelector('[data-fund-rail]')).toBeNull();
  await act(async () => root.unmount());
  held.set(new Map());
});

test('a window saved open before a reload opens again once the held securities are known, on the charts', async () => {
  const { held, heldBySymbol, reopenFundamentals, fundWindow } = await import('../app/fund-window');
  const { setPrefs } = await import('../app/prefs');
  fundWindow.set({ p: null, open: false, origin: null });
  setPrefs({ fundamentalsOpen: 'REOP' });
  reopenFundamentals(new Map()); // no dataset yet: nothing
  expect(fundWindow.get().open).toBe(false);
  held.set(heldBySymbol([pos('REOP')]));
  reopenFundamentals(held.get());
  expect(fundWindow.get().open).toBe(true);
  expect(fundWindow.get().p?.symbol).toBe('REOP');
  held.set(new Map());
  setPrefs({ fundamentalsOpen: '' });
});

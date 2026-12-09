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

const PAGES = 'https://daggerok.github.io';

test('a ticker clicked inside the Stocks page: the same window follows it, only from its own frame and the Stocks site', async () => {
  const { TickerButton } = await import('./TickerButton');
  const { held, heldBySymbol, fundWindow } = await import('../app/fund-window');
  held.set(heldBySymbol([pos('ARCZ')]));
  const { act, root } = await mount(<TickerButton symbol="ARCZ" p={pos('ARCZ')} />);
  await act(async () => buttons()[0]!.click());
  // the charts have drawn (their frames loaded), so the ticker page is mounted under them
  const { TV_ORIGIN } = await import("../app/tv-chart");
  await act(async () => { await wait(100); });
  for (const f of Array.from(document.querySelectorAll<HTMLIFrameElement>("[data-tv-chart] iframe"))) {
    const fake = { postMessage: () => undefined }; // happy-dom has no window for a frame that loads nothing
    Object.defineProperty(f, "contentWindow", { value: fake });
    await act(async () => { window.dispatchEvent(Object.assign(new Event("message"), { data: { provider: "TradingView", type: "on", name: "widgetReady", client_id: f.id }, origin: TV_ORIGIN, source: fake }));  });
  }
  await act(async () => { await wait(300); });
  const frame = () => document.querySelector<HTMLIFrameElement>('[data-fundamentals-frame]');
  expect(frame()).not.toBeNull();
  const stocksWin = { postMessage: () => undefined };
  Object.defineProperty(frame()!, "contentWindow", { value: stocksWin });
  const src = frame()!.getAttribute('src');
  expect(src).toContain('#ticker=ARCZ');
  const head = () => document.querySelector('[data-chart-zoom]')!.getAttribute('aria-label') ?? '';
  expect(head()).toContain('ARCZ');
  const send = (data: unknown, origin: string, source: unknown) => act(async () => { window.dispatchEvent(Object.assign(new Event('message'), { data, origin, source })); });
  const msg = { type: 'stocks:ticker', ticker: 'bxzz', name: 'Made Up Blackstone Inc.' };
  // another window, another origin, another shape: ignored
  await send(msg, PAGES, window);
  await send(msg, 'https://example.invalid', stocksWin);
  await send({ type: 'stocks:ticker', ticker: '<b>' }, PAGES, stocksWin);
  expect(head()).toContain('ARCZ');
  // the frame's own message: the head follows, the frame keeps its src (no reload), the Chart view charts the new ticker
  await send(msg, PAGES, stocksWin);
  expect(head()).toContain('BXZZ');
  expect(head()).not.toContain('ARCZ');
  expect(document.body.textContent).toContain('BXZZ ↗');
  expect(document.body.textContent).toContain('Made Up Blackstone Inc.');
  expect(frame()!.getAttribute('src')).toBe(src);
  expect(fundWindow.get().p?.symbol).toBe('BXZZ');
  expect(document.querySelector('[data-tv-charts]')).not.toBeNull();
  await act(async () => root.unmount());
  held.set(new Map());
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ fundamentalsOpen: '', fundamentalsStock: false });
});

test('a followed ticker that is not held comes back after a reload with its page; a window opened again starts a new frame', async () => {
  const { held, savedWindow, fundWindow, openFundamentals, followFundamentals } = await import('../app/fund-window');
  const { prefs, setPrefs } = await import('../app/prefs');
  held.set(new Map());
  fundWindow.set({ p: null, open: false, origin: null });
  openFundamentals({ symbol: 'AAAZ', securityType: 'Equity' }, null);
  const first = fundWindow.get().key;
  followFundamentals('BBBZ', 'B Inc.');
  expect(fundWindow.get().key).toBe(first);
  expect(fundWindow.get().p).toMatchObject({ symbol: 'BBBZ', securityType: 'Equity' });
  expect(fundWindow.get().name).toBe('B Inc.');
  expect(prefs.get()).toMatchObject({ fundamentalsOpen: 'BBBZ', fundamentalsStock: true });
  followFundamentals('bbbz'.toUpperCase(), 'B Inc. renamed'); // the same ticker: only the name
  expect(fundWindow.get().name).toBe('B Inc. renamed');
  expect(fundWindow.get().key).toBe(first);
  // a reload: the saved ticker is no held one, still a stock; a saved one of the old kind stays charts only
  expect(savedWindow(new Map(), 'BBBZ', true)).toMatchObject({ symbol: 'BBBZ', securityType: 'Equity' });
  expect(savedWindow(new Map(), 'BBBZ', false)).toEqual({ symbol: 'BBBZ' });
  expect(savedWindow(new Map([['BBBZ', { symbol: 'BBBZ', securityType: 'Exchange Traded' }]]), 'BBBZ', true)).toMatchObject({ securityType: 'Exchange Traded' });
  // opening a symbol from outside starts a new window (another frame), also the same symbol after another
  const now = fundWindow.get().key;
  openFundamentals({ symbol: 'CCCZ', securityType: 'Equity' }, null);
  expect(fundWindow.get().key).not.toBe(now);
  expect(prefs.get().fundamentalsStock).toBe(false);
  fundWindow.set({ p: null, open: false, origin: null });
  setPrefs({ fundamentalsOpen: '', fundamentalsStock: false });
});

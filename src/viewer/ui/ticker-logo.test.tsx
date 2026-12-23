/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The logo after a ticker (plan ticker-logos): made-up tickers, the index put into the store so nothing is asked
import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { ReactNode } from 'react';
import { quietFrameRefusals } from '../app/quiet-frames';

let loud: () => void = () => {};
let was: typeof fetch;
let asked = 0;

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost/', settings: { handleDisabledFileLoadingAsSuccess: true } });
  loud = quietFrameRefusals();
  (Element.prototype as { animate?: unknown }).animate = undefined;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => {
  loud();
  return GlobalRegistrator.unregister();
});

beforeEach(async () => {
  const { LOGOS } = await import('../app/ticker-logos');
  LOGOS.store.set({ loadedAt: Date.now(), generatedAt: 'x', logos: { DEMO: { file: 'DEMO.png', width: 120, height: 40 } } });
  was = globalThis.fetch;
  asked = 0;
  globalThis.fetch = (async () => { asked += 1; return new Response('', { status: 404 }); }) as unknown as typeof fetch;
});
let unmount: () => Promise<void> = async () => {};
afterEach(async () => {
  await unmount();
  globalThis.fetch = was;
});

const pos = (symbol: string) => ({ account: 'X00000001', kind: 'position' as const, symbol, description: 'MADE UP INC', securityType: 'Equity', fields: {} });

async function draw(node: ReactNode): Promise<void> {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(node));
  unmount = async () => { await act(async () => root.unmount()); };
}
const button = () => document.querySelector<HTMLButtonElement>('[data-ticker]')!;
const logos = () => document.querySelectorAll('[data-ticker-logo]');

async function drawTicker(symbol: string, logo?: boolean): Promise<void> {
  const { TickerButton } = await import('./TickerButton');
  await draw(<TickerButton symbol={symbol} p={pos(symbol)} logo={logo} />);
}

test('a ticker with a logo shows it after the text', async () => {
  await drawTicker('DEMO');
  const img = document.querySelector('img[data-ticker-logo="DEMO"]')!;
  expect(logos()).toHaveLength(1);
  expect(img.getAttribute('src')).toBe('https://daggerok.github.io/Stocks/api/stocks/logos/DEMO.png');
  expect(img.getAttribute('width')).toBe('48');
  expect(img.getAttribute('height')).toBe('16');
  expect(img.getAttribute('alt')).toBe('');
  expect(img.getAttribute('loading')).toBe('lazy');
  expect(button().textContent).toBe('DEMO');
  expect(asked).toBe(0);
});

test('a ticker without a logo looks as before', async () => {
  await drawTicker('NONE');
  expect(logos()).toHaveLength(0);
  expect(button().childElementCount).toBe(0);
  expect(button().textContent).toBe('NONE');
});

test('a failed image is removed', async () => {
  await drawTicker('DEMO');
  const { act } = await import('react');
  await act(async () => { logos()[0]!.dispatchEvent(new Event('error')); });
  expect(logos()).toHaveLength(0);
  expect(button().textContent).toBe('DEMO');
});

test('logo={false} draws none', async () => {
  await drawTicker('DEMO', false);
  expect(logos()).toHaveLength(0);
});

test('no index: nothing is drawn and nothing fails', async () => {
  const { LOGOS } = await import('../app/ticker-logos');
  LOGOS.store.set(null);
  await drawTicker('DEMO');
  expect(logos()).toHaveLength(0);
});

test('a bar row has a logo only when it names its ticker', async () => {
  const { BarRows } = await import('./BarRows');
  await draw(<BarRows name="t" rows={[{ key: 'DEMO', label: 'DEMO', symbol: 'DEMO', text: '1', pct: 50 }, { key: '2026', label: '2026', text: '2', pct: 50 }]} />);
  expect(logos()).toHaveLength(1);
});

const logoIn = (sel: string) => document.querySelector(`${sel} img[data-ticker-logo="DEMO"]`);

test('the rating table draws the logo after the ticker and a click on the row still opens the criteria', async () => {
  const { act } = await import('react');
  const { setPrefs, DEFAULT_PREFS } = await import('../app/prefs');
  const { RATING } = await import('../app/rating-feed');
  const { DividendRating } = await import('./DividendRating');
  setPrefs({ ratingParams: DEFAULT_PREFS.ratingParams, allocTab: {}, tables: {} });
  RATING.store.set({ loadedAt: Date.now(), stocks: [{ ticker: 'DEMO', name: 'Demo Inc', sector: 'Tech', values: { dividendYield: 3 } }] });
  await draw(<DividendRating />);
  expect(logoIn('[data-row-key="DEMO"]')).not.toBeNull();
  await act(async () => (logoIn('[data-row-key="DEMO"]') as HTMLElement).click());
  expect(document.querySelector('[data-rating-breakdown]')).not.toBeNull();
  expect(asked).toBe(0);
});

test('a donut legend names a security with its logo, another slice without', async () => {
  const { HoldingsDonut } = await import('./HoldingsDonut');
  await draw(<HoldingsDonut slices={[{ name: 'DEMO', symbol: 'DEMO', value: 2, pct: 67 }, { name: 'Cash', value: 1, pct: 33 }]} />);
  expect(logos()).toHaveLength(1);
  expect(logoIn('[data-donut] li')).not.toBeNull();
});

test('the list of holdings performance and the sold list draw the logo of a security', async () => {
  const { setPrefs } = await import('../app/prefs');
  const { HoldingsMap } = await import('./HoldingsMap');
  const { SoldHoldings } = await import('./SoldHoldings');
  setPrefs({ tables: {} });
  await draw(<>
    <HoldingsMap view="list" name="t-map" tiles={[{ key: 'DEMO', name: 'DEMO', description: 'MADE UP INC', value: 1, gain: null, pct: null, share: 100 }]} />
    <SoldHoldings read view={{ rows: [{ key: 'DEMO', name: 'DEMO', description: 'MADE UP INC', cost: 1, proceeds: 2, gain: 1, pct: 100, sold: '2026-01-02' }], years: [], pending: 0 }} />
  </>);
  expect(logoIn('[data-row-key="DEMO"]')).not.toBeNull();
  expect(logoIn('[data-sold]')).not.toBeNull();
  expect(logos()).toHaveLength(2);
});

test('the size follows the text and the logo is never squeezed or in the height of the line', async () => {
  await drawTicker('DEMO');
  const img = logos()[0] as HTMLImageElement;
  expect([img.style.width, img.style.height]).toEqual(['3.429em', '1.143em']);
  expect(img.className.split(' ')).toEqual(expect.arrayContaining(['max-w-none', '-my-1']));
});

test('a running line of tickers has no logos', async () => {
  const { Tickers } = await import('./Tickers');
  await draw(<Tickers ps={[pos('DEMO')]} tone="gain" title="t" />);
  expect(button().textContent).toBe('DEMO');
  expect(logos()).toHaveLength(0);
});

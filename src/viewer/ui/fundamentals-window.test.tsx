/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window is built only while it is open, kept or closing (review PERF10): rows never opened draw the
// button alone, the window of the last opened symbol stays (its charts keep their zoom), another symbol's lets it go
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

test('only the opened or kept symbol has a window; a never opened row draws the button alone', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundamentalsLink } = await import('./Fundamentals');
  const pos = (symbol: string) => ({ account: 'X00000001', kind: 'position' as const, symbol, description: 'Made up', securityType: 'Equity', fields: {} });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<>{['AAAA', 'BBBB', 'CCCC'].map((s) => <FundamentalsLink key={s} p={pos(s)} className="x">↗</FundamentalsLink>)}</>));
  const windows = () => document.querySelectorAll('[data-head-looks]').length;
  const buttons = () => Array.from(document.querySelectorAll<HTMLButtonElement>('[data-fundamentals]'));
  expect(buttons()).toHaveLength(3);
  expect(windows()).toBe(0);
  await act(async () => buttons()[0]!.click());
  expect(windows()).toBe(1);
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('aria-label')).toContain('AAAA');
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await wait(500); });
  expect(windows()).toBe(1); // closed but kept, hidden
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('data-parked')).toBe('on');
  await act(async () => buttons()[1]!.click());
  await act(async () => { await wait(500); });
  expect(windows()).toBe(1); // AAAA let go, BBBB's is the one
  expect(document.querySelector('[data-chart-zoom]')!.getAttribute('aria-label')).toContain('BBBB');
  await act(async () => root.unmount());
});

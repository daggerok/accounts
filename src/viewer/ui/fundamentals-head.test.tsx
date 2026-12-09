/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fundamentals window head (owner 2026-12-08): the ticker, the company name from the Stocks file (Fidelity's
// description when there is none), Chart | Fundamentals first among the tools, the switch "Click for TradingView"
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { quietFrameRefusals } from '../app/quiet-frames';

let loud: () => void = () => {};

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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pos = (symbol: string) => ({ account: 'X00000001', kind: 'position' as const, symbol, description: 'MADE UP INC', securityType: 'Equity', fields: {} });

async function openWindow(symbol: string, answer: () => Response): Promise<() => Promise<void>> {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundamentalsHost } = await import('./Fundamentals');
  const { TickerButton } = await import('./TickerButton');
  const { fundWindow } = await import('../app/fund-window');
  fundWindow.set({ p: null, open: false, origin: null });
  const was = globalThis.fetch;
  globalThis.fetch = (async () => answer()) as unknown as typeof fetch;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<><TickerButton symbol={symbol} p={pos(symbol)} /><FundamentalsHost /></>));
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-ticker]')!.click(); await wait(50); });
  return async () => {
    await act(async () => root.unmount());
    globalThis.fetch = was;
  };
}

test('the head: the Stocks name, on the Chart view the chart controls left of Chart | Fundamentals, the switch for TradingView, one more measured look', async () => {
  const { CHART_HEAD_STEPS } = await import('../app/head-fit');
  const done = await openWindow('ZZZQ', () => new Response('{"name":"Made Up, Inc."}'));
  try {
    expect(document.querySelector('[data-zoom-sub]')!.textContent).toBe('Made Up, Inc.');
    const tools = document.querySelector('[data-zoom-tools]')!;
    // owner 2026-12-09: "in between [the name] and [Chart | Fundamentals] when chart is selected we should see [↺, the
    // switch, the intervals]": the chart's controls first, then the view track
    const [rest, view] = [tools.children[0]!, tools.children[1]!];
    expect(rest.hasAttribute('data-head-rest')).toBe(true);
    expect(view.hasAttribute('data-head-view')).toBe(true);
    expect(Array.from(view.querySelectorAll('[role=radio]')).map((r) => r.textContent)).toEqual(['Chart', 'Fundamentals']);
    expect(rest.getAttribute('data-head-rest')).toBe('chart');
    expect(rest.querySelector('[data-tv-reset]')).not.toBeNull();
    expect(Array.from(rest.querySelectorAll('[role=switch]')).some((s) => s.textContent === 'Click for TradingView')).toBe(true);
    // the default is Daily alone
    expect(Array.from(rest.querySelectorAll('[data-multi="intervals"] button')).map((b) => b.getAttribute('data-joint'))).toEqual(['off', 'off', 'one']);
    expect(tools.querySelector('[data-strip]')).toBeNull();
    expect(document.querySelector('[data-head-looks]')!.children).toHaveLength(2 * CHART_HEAD_STEPS + 1);
  } finally {
    await done();
  }
});

test('no Stocks file: Fidelity\'s description', async () => {
  const done = await openWindow('ZZZR', () => new Response('nope', { status: 404 }));
  try {
    expect(document.querySelector('[data-zoom-sub]')!.textContent).toBe('MADE UP INC');
  } finally {
    await done();
  }
});

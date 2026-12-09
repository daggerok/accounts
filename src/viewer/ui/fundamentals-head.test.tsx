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

// the period and view switches of the SEC sections in the head before ✕ (app/embed-switches.ts, owner 2026-12-09). happy-dom
// lays nothing out: widths come from a fake clientWidth (the room 1182, the heading 77, the looks of the invisible copies)
const PAGES = 'https://daggerok.github.io';
const SW = {
  period: 'Y', view: 'C', hosted: true, busy: false,
  periods: [
    { id: 'Y', label: 'Annual', short: 'Y', name: 'Annual', off: null },
    { id: 'Q', label: 'Quarters', short: 'Q', name: 'Quarters', off: null },
    { id: 'TTM', label: 'TTM', short: 'TTM', name: 'TTM', off: null },
  ],
  views: [{ id: 'C', label: 'Charts', name: 'Show charts' }, { id: 'T', label: 'Table', name: 'Show the table' }],
  labels: { period: 'Period', view: 'Charts / table' },
};
const swMessage = (over: Record<string, unknown> = {}, ticker = 'AMGN'): Record<string, unknown> => ({ source: 'stocks-embed', ticker, switches: { ...SW, ...over } });

async function switchesWindow(room: number, view: 'page' | 'chart' = 'page') {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FundamentalsHost } = await import('./Fundamentals');
  const { TickerButton } = await import('./TickerButton');
  const { fundWindow } = await import('../app/fund-window');
  const { setPrefs } = await import('../app/prefs');
  const { CHART_HEAD_STEPS } = await import('../app/head-fit');
  const widths = [300, 300, 300, 300, 155, 155, 120, 58, 120, 313, 225, 225, 225];
  const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      const parent = this.parentElement;
      if (parent?.hasAttribute('data-head-looks')) return widths[Array.from(parent.children).indexOf(this)] ?? 0;
      if (this.classList.contains('inline-block')) return 77;
      if (this.hasAttribute('data-fund-scroll') || this.hasAttribute('data-fund-scroller')) return room;
      return 0;
    },
  });
  fundWindow.set({ p: null, open: false, origin: null });
  const was = globalThis.fetch;
  globalThis.fetch = (async () => new Response('{"name":"Amgen Inc."}')) as unknown as typeof fetch;
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const p = { account: 'X00000001', kind: 'position' as const, symbol: 'AMGN', description: 'MADE UP INC', securityType: 'Equity', fields: {} };
  await act(async () => root.render(<><TickerButton symbol="AMGN" p={p} /><FundamentalsHost /></>));
  await act(async () => { document.querySelector<HTMLButtonElement>('[data-ticker]')!.click(); await wait(80); });
  // opening a window shows the charts first (app/fund-window.ts); the ticker page is the view asked for here
  await act(async () => { setPrefs({ fundamentalsView: view }); await wait(80); });
  const frameEl = document.querySelector('[data-fundamentals-frame]') as HTMLIFrameElement | null;
  // happy-dom's own window of the frame is not the same object on every read: the frame gets a fake one that records what it is sent
  const sent: Array<[Record<string, unknown>, string]> = [];
  const win = { postMessage: (m: unknown, o: string) => { sent.push([m as Record<string, unknown>, o]); } };
  if (frameEl) Object.defineProperty(frameEl, 'contentWindow', { value: win, configurable: true });
  const say = async (data: unknown, origin = PAGES) => { await act(async () => { window.dispatchEvent(Object.assign(new Event('message'), { data, origin, source: win })); await wait(30); }); };
  const tabs = { source: 'stocks-embed', ticker: 'AMGN', name: 'Amgen Inc.', tabs: [{ id: 'income', label: 'Income Statement' }, { id: 'dcf', label: 'DCF' }], active: 'income', hosted: true };
  return {
    act, sent, say, tabs, steps: CHART_HEAD_STEPS,
    done: async () => { await act(async () => root.unmount()); globalThis.fetch = was; if (desc) Object.defineProperty(HTMLElement.prototype, 'clientWidth', desc); else delete (HTMLElement.prototype as { clientWidth?: unknown }).clientWidth; },
  };
}
const radios = (scope: string) => Array.from(document.querySelectorAll<HTMLElement>(`${scope} [role=radio]`));

test('the switches stand before ✕ once the page hid its row; the head claims them; a click is sent, not marked', async () => {
  const w = await switchesWindow(1182);
  try {
    await w.say(w.tabs);
    await w.say(swMessage());
    const end = document.querySelector('[data-zoom-end]')!;
    expect(end).not.toBeNull();
    expect(end.lastElementChild!.getAttribute('aria-label')).toBe('Close');
    expect(end.querySelectorAll('[data-head-switches] [role=radiogroup]')).toHaveLength(2);
    expect(radios('[data-zoom-end]').filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent)).toEqual(['Annual', 'Charts']);
    expect(w.sent.some(([m]) => m.head === 'tabs' && m.switches === 'host')).toBe(true);
    // a click on Table is sent to the Stocks site and nothing is marked before the page answers
    const before = w.sent.length;
    await w.act(async () => { radios('[data-zoom-end]').find((r) => r.textContent === 'Table')!.click(); });
    expect(w.sent.slice(before)).toEqual([[{ source: 'stocks-host', ticker: 'AMGN', set: { view: 'T' } }, PAGES]]);
    expect(radios('[data-zoom-end]').find((r) => r.textContent === 'Table')!.getAttribute('aria-checked')).toBe('false');
    await w.say(swMessage({ view: 'T' }));
    expect(radios('[data-zoom-end]').find((r) => r.textContent === 'Table')!.getAttribute('aria-checked')).toBe('true');
    // an option that is off: dimmed, its reason is the tip, a click sends nothing
    await w.say(swMessage({ view: 'T', periods: SW.periods.map((p) => (p.id === 'TTM' ? { ...p, off: 'x' } : p)) }));
    const ttm = radios('[data-zoom-end]').find((r) => r.textContent === 'TTM')!;
    expect(ttm.getAttribute('aria-disabled')).toBe('true');
    expect(ttm.getAttribute('title')).toBe('x');
    const count = w.sent.length;
    await w.act(async () => { ttm.click(); });
    expect(w.sent.length).toBe(count);
    // busy: every option dimmed
    await w.say(swMessage({ busy: true }));
    expect(radios('[data-zoom-end]')).toHaveLength(5);
    expect(radios('[data-zoom-end]').every((r) => r.getAttribute('aria-disabled') === 'true')).toBe(true);
    // not hosted: the page draws its own row, none here
    await w.say(swMessage({ hosted: false }));
    expect(document.querySelector('[data-head-switches]')).toBeNull();
    // none (a company without SEC data): gone too
    await w.say(swMessage());
    expect(document.querySelector('[data-head-switches]')).not.toBeNull();
    await w.say({ source: 'stocks-embed', ticker: 'AMGN', switches: null });
    expect(document.querySelector('[data-zoom-end]')).toBeNull();
  } finally {
    await w.done();
  }
});

test('too narrow for the group: no switches in the head and the head word does not claim them; the Chart view shows none', async () => {
  const narrow = await switchesWindow(500);
  try {
    await narrow.say({ ...narrow.tabs, hosted: false });
    await narrow.say(swMessage());
    expect(document.querySelector('[data-zoom-end]')).toBeNull();
    const heads = narrow.sent.filter(([m]) => m.head === 'tabs');
    expect(heads.length).toBeGreaterThan(0);
    expect(heads.at(-1)![0]).not.toHaveProperty('switches');
  } finally {
    await narrow.done();
  }
  const chart = await switchesWindow(1182, 'chart');
  try {
    await chart.say(chart.tabs);
    await chart.say(swMessage());
    expect(document.querySelector('[data-head-switches]')).toBeNull();
  } finally {
    await chart.done();
  }
});

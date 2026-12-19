/// <reference types="bun" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { brokenProblems, checkGridRows } from '../shared/contract';
import { fidelityChanged } from '../shared/notice-words';
import { PAGE_TAG, askGrid, contextWatcher, pageReader } from './inject';

beforeAll(() => { GlobalRegistrator.register({ url: 'https://digital.fidelity.com/ftgw/digital/portfolio/positions' }); });
afterAll(async () => { await GlobalRegistrator.unregister(); });

// a rendered ag-grid row as the page keeps it: the grid api hangs on an own __AG_* property of the row element
function gridRow(data: Array<Record<string, unknown>>): { forEachNode: (fn: (n: { data?: Record<string, unknown> }) => void) => void } {
  const api = { forEachNode: (fn: (n: { data?: Record<string, unknown> }) => void) => data.forEach((d) => fn({ data: d })) };
  const el = document.createElement('div');
  el.className = 'ag-row';
  Object.defineProperty(el, '__AG_1', { value: { renderedRow: { beans: { gridApi: api } } }, enumerable: false });
  document.body.appendChild(el);
  return api;
}

test('of several grids on the page the one whose rows say their kind is read, wherever it stands', async () => {
  gridRow([{ lot: 1 }, { lot: 2 }, { lot: 3 }]); // another grid first in the page
  gridRow([{ rowType: 'ACCOUNT', actNum: 'X1' }, { rowType: 'POSITION', actNum: 'X1' }]);
  const got = new Promise<string>((resolve) => window.addEventListener('message', (e) => { if (e.data && e.data.source === PAGE_TAG && e.data.type === 'grid') resolve(e.data.json as string); }));
  pageReader(PAGE_TAG);
  askGrid();
  expect((JSON.parse(await got) as Array<{ rowType?: string }>).map((r) => r.rowType)).toEqual(['ACCOUNT', 'POSITION']);
});

// what the page reader answers when it is asked: the kinds of the rows, or null when it stays silent. No clock: the
// readers hear the ask before this listener (they were added first) and post their answer at once; happy-dom delivers
// each postMessage by its own setTimeout 0, in order, so a fence posted when this listener hears the ask arrives after
// any answer. (A fixed 60 ms wait failed under load: a stalled event loop ran the 60 ms timer before the answer's)
const FENCE = `${PAGE_TAG}-test-fence`;
async function asked(): Promise<Array<string | undefined> | null> {
  let json: string | null = null;
  let done: () => void = () => {};
  const fenced = new Promise<void>((r) => { done = r; });
  const on = (e: MessageEvent) => {
    if (!e.data) return;
    if (e.data.source === PAGE_TAG && e.data.type === 'grid') json = e.data.json as string;
    else if (e.data.source === `${PAGE_TAG}-ask`) window.postMessage({ source: FENCE }, location.origin);
    else if (e.data.source === FENCE) done();
  };
  window.addEventListener('message', on);
  askGrid();
  await fenced;
  window.removeEventListener('message', on);
  return json === null ? null : (JSON.parse(json) as Array<{ rowType?: string }>).map((r) => r.rowType);
}

test('a table of another kind is never read as positions: an activity grid alone is left alone', async () => {
  document.body.innerHTML = '';
  gridRow([{ acctNum: 'X1', amtDetail: {}, brokerageDetail: {} }, { acctNum: 'X1', amtDetail: {}, brokerageDetail: {} }]);
  pageReader(PAGE_TAG);
  expect(await asked()).toBeNull();
  // rows that lost their kind but still look like positions go out, so the contract check can say what changed
  gridRow([{ actNum: 'X1', sym: 'AAA' }]);
  expect(await asked()).toEqual([undefined]);
});

test('nothing is read on another page: Fidelity changes pages without a reload', async () => {
  document.body.innerHTML = '';
  gridRow([{ rowType: 'POSITION', actNum: 'X1' }]);
  pageReader(PAGE_TAG);
  expect(await asked()).toEqual(['POSITION']);
  (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL('https://digital.fidelity.com/ftgw/digital/portfolio/activity');
  expect(await asked()).toBeNull();
  (window as unknown as { happyDOM: { setURL: (url: string) => void } }).happyDOM.setURL('https://digital.fidelity.com/ftgw/digital/portfolio/positions');
  expect(await asked()).toEqual(['POSITION']);
});

// owner 2026-12-18, a toast on Fidelity Positions with the Closed positions view: "Page read failed: TypeError: Converting
// circular structure to JSON --> starting at object with constructor 'Object' | property 'context' -> object with
// constructor 'zr' --- property 'beans' closes the circle". A row carried a piece of ag-grid itself: its beans (a plain
// object) whose context (a class) points back to the beans. Made-up row; the grid's own objects are not data
const agGridBeans = (): Record<string, unknown> => {
  class Zr { beans: unknown = null; }
  const context = new Zr();
  const beans: Record<string, unknown> = { context, gridOptions: { rowData: [{ sym: { name: 'DEMO' } }] } };
  context.beans = beans;
  return beans;
};

test('a row that holds a piece of ag-grid (beans <-> context, a circle) is still read, with its data and without the grid', async () => {
  document.body.innerHTML = '';
  const when = new Date(Date.UTC(2026, 11, 18));
  gridRow([
    { rowType: 'ACCOUNT', actNum: 'Z11111111', actNam: 'Demo', meta: { acctType: 'Brokerage' } },
    {
      rowType: 'POSITION', actNum: 'Z11111111', sym: { name: 'DEMO', desc: 'DEMO INC' }, curVal: { val: 100.5, disp: '$100.50' },
      meta: { distributionEvents: { dividend: { exDate: { val: 1, disp: 'Dec-18-2026' } } } },
      lots: [{ qty: { val: 2, disp: '2' }, when, params: agGridBeans() }],
      grid: agGridBeans(),
      onClick: () => 1,
    },
  ]);
  const got = new Promise<{ json?: string; left?: unknown; error?: string }>((resolve) => window.addEventListener('message', (e) => {
    if (!e.data || e.data.source !== PAGE_TAG) return;
    if (e.data.type === 'grid') resolve({ json: e.data.json as string, left: e.data.left });
    if (e.data.type === 'error') resolve({ error: String(e.data.message) });
  }));
  pageReader(PAGE_TAG);
  askGrid();
  const answer = await got;
  expect(answer.error).toBeUndefined();
  const rows = JSON.parse(answer.json!) as Array<Record<string, unknown>>;
  expect(rows[1]).toEqual({
    rowType: 'POSITION', actNum: 'Z11111111', sym: { name: 'DEMO', desc: 'DEMO INC' }, curVal: { val: 100.5, disp: '$100.50' },
    meta: { distributionEvents: { dividend: { exDate: { val: 1, disp: 'Dec-18-2026' } } } },
    lots: [{ qty: { val: 2, disp: '2' }, when: '2026-12-18T00:00:00.000Z' }],
  });
  // what was left out is said, never dropped unseen
  expect(answer.left).toEqual(['lots.params', 'grid']);
});

test('a field of a row that leads back to the row goes alone, the row and its other fields stay; too deep is said too', async () => {
  document.body.innerHTML = '';
  const row: Record<string, unknown> = { rowType: 'POSITION', actNum: 'Z11111111', curVal: { val: 1, disp: '$1.00' } };
  row.node = { data: row };
  row.after = 'kept';
  row.deep = { a: { b: { c: { d: { e: { f: { g: { h: 1 } } } } } } } };
  gridRow([row]);
  const got = new Promise<{ json: string; left: unknown }>((resolve) => window.addEventListener('message', (e) => {
    if (e.data && e.data.source === PAGE_TAG && e.data.type === 'grid') resolve({ json: e.data.json as string, left: e.data.left });
  }));
  pageReader(PAGE_TAG);
  askGrid();
  const answer = await got;
  const back = (JSON.parse(answer.json) as Array<Record<string, unknown>>)[0]!;
  expect(back.rowType).toBe('POSITION');
  expect(back.curVal).toEqual({ val: 1, disp: '$1.00' });
  expect('node' in back).toBe(false);
  expect(back.after).toBe('kept');
  expect(back.deep).toEqual({ a: { b: { c: { d: { e: { f: {} } } } } } });
  expect(answer.left).toEqual(['node', 'deep.a.b.c.d.e.f.g']);
});

// The Closed positions view of the same page (owner 2026-12-18: the toast "Fidelity changed something this script reads:
// no ACCOUNT rows; POSITION.qty is gone; POSITION.lstPrc is gone; POSITION.curVal is gone"). Its grid in the shape seen
// live that day (made-up accounts and amounts): an account group node without a row kind, rows of realized gains whose
// money cells are cstBasCloPos, proceedsAmt, stGL, ltGL, totGLCloPos, an empty one { val: '', disp: '--' }
const money = (val: number | '', disp: string) => ({ val, disp });
const closedGrid = (): Array<Record<string, unknown>> => [
  { actNum: 'Z11111111', actNam: 'Demo', eligible: true, stGL: money('', '--'), ltGL: money(1.5, '+$1.50'), totGLCloPos: money(1.5, '+$1.50'), meta: { acctType: 'Brokerage' } },
  {
    rowType: 'POSITION', actNum: 'Z11111111', actNam: 'Demo', sym: { name: 'DEMO', desc: 'DEMO INC', cusip: '000000000' },
    meta: { isEligibleForLots: true, acctType: 'Brokerage', isTradable: true, rowId: 'r1' },
    cstBasCloPos: money(10, '$10.00'), proceedsAmt: money(11.5, '$11.50'), stGL: money('', '--'), ltGL: money(1.5, '+$1.50'), totGLCloPos: money(1.5, '+$1.50'),
  },
  { rowType: 'ACCOUNT_TOTAL', actNum: 'Z11111111', actNam: 'Demo', cstBasCloPos: money(10, '$10.00'), proceedsAmt: money(11.5, '$11.50'), stGL: money('', '--'), ltGL: money(1.5, '+$1.50'), totGLCloPos: money(1.5, '+$1.50') },
  { rowType: 'NO_CLOSED_POSITIONS', actNum: 'Z22221111', actNam: 'Demo 2' },
  { rowType: 'SPACER' },
  { rowType: 'GRAND_TOTAL', stGL: money('', '--'), ltGL: money(1.5, '+$1.50'), totGLCloPos: money(1.5, '+$1.50') },
];
const positionsGrid = (): Array<Record<string, unknown>> => [
  { rowType: 'ACCOUNT', actNum: 'Z11111111', actNam: 'Demo', meta: { acctType: 'Brokerage' } },
  { rowType: 'POSITION', actNum: 'Z11111111', sym: { name: 'DEMO', desc: 'DEMO INC' }, qty: money(2, '2'), lstPrc: money(5, '$5.00'), curVal: money(10, '$10.00') },
];

test('the cause: rows of the Closed positions view, read as positions, make exactly the toast the owner saw', () => {
  const lines = fidelityChanged(brokenProblems(checkGridRows(closedGrid())));
  expect(lines.slice(1, -1).map((w) => w.params?.error)).toEqual(['no ACCOUNT rows', 'POSITION.qty is gone', 'POSITION.lstPrc is gone', 'POSITION.curVal is gone']);
});

// what the reader answers when asked: the row kinds of a grid it read, and the views it named instead
async function answer(): Promise<{ kinds: Array<string | undefined> | null; views: string[] }> {
  let json: string | null = null;
  const views: string[] = [];
  let done: () => void = () => {};
  const fenced = new Promise<void>((r) => { done = r; });
  const on = (e: MessageEvent) => {
    if (!e.data) return;
    if (e.data.source === PAGE_TAG && e.data.type === 'grid') json = e.data.json as string;
    else if (e.data.source === PAGE_TAG && e.data.type === 'view') views.push(String(e.data.view));
    else if (e.data.source === `${PAGE_TAG}-ask`) window.postMessage({ source: FENCE }, location.origin);
    else if (e.data.source === FENCE) done();
  };
  window.addEventListener('message', on);
  askGrid();
  await fenced;
  window.removeEventListener('message', on);
  // every reader started by the tests above listens too, so each view is named once per reader: kept once
  return { kinds: json === null ? null : (JSON.parse(json) as Array<{ rowType?: string }>).map((r) => r.rowType), views: Array.from(new Set(views)) };
}

test('the Closed positions grid alone is never read: no rows go out (no alarm, nothing written), only the view is named', async () => {
  document.body.innerHTML = '';
  gridRow(closedGrid());
  pageReader(PAGE_TAG);
  expect(await answer()).toEqual({ kinds: null, views: ['closed'] });
  // a view with no closed position at all is known by its NO_CLOSED_POSITIONS rows
  document.body.innerHTML = '';
  gridRow([{ rowType: 'NO_CLOSED_POSITIONS', actNum: 'Z11111111' }, { rowType: 'SPACER' }]);
  expect((await answer()).kinds).toBeNull();
});

test('next to the Closed positions grid the positions grid is the one read', async () => {
  document.body.innerHTML = '';
  gridRow(closedGrid());
  gridRow(positionsGrid());
  pageReader(PAGE_TAG);
  expect(await answer()).toEqual({ kinds: ['ACCOUNT', 'POSITION'], views: [] });
});

test('a real change of the positions grid still goes out and is still caught as "Fidelity changed"', async () => {
  document.body.innerHTML = '';
  const changed = positionsGrid();
  delete changed[1]!.qty; // Fidelity renames or drops a field we read
  gridRow(changed);
  pageReader(PAGE_TAG);
  expect((await answer()).kinds).toEqual(['ACCOUNT', 'POSITION']);
  const problems = brokenProblems(checkGridRows(changed));
  expect(problems).toContain('POSITION.qty is gone');
  expect(problems).not.toContain('no ACCOUNT rows');
});

// ---- the context watcher (plan closed-positions): made-up pico, customer id and token values only

const CLOSED = '/ftgw/digital/positions/poswebex/api/closedpositions';
const LOTS = '/ftgw/digital/positions/poswebex/api/closedlots';
type Seen = { source: string; type: string; pico: string; externalCustId: string; csrf: string };
// a page XMLHttpRequest that records what reaches it; a fresh class per test, so each test installs its own watcher
class PageXhr {
  calls: unknown[][] = [];
  open(...a: unknown[]): void { this.calls.push(['open', ...a]); }
  setRequestHeader(...a: unknown[]): void { this.calls.push(['header', ...a]); }
  send(...a: unknown[]): string { this.calls.push(['send', ...a]); return 'sent'; }
}
// the page's window as a bag of names (window exists only once happy-dom is registered)
const win = (): Record<string, unknown> => window as unknown as Record<string, unknown>;

// a fresh page (its own XMLHttpRequest class and fetch), the watcher installed `times` times, the messages heard in run
async function onPage(times: number, run: (page: { Xhr: typeof PageXhr; fetched: unknown[][] }) => unknown): Promise<Seen[]> {
  const realXhr = win().XMLHttpRequest;
  const realFetch = window.fetch;
  const Xhr = class extends PageXhr {};
  const fetched: unknown[][] = [];
  win().XMLHttpRequest = Xhr;
  window.fetch = ((...a: unknown[]) => { fetched.push(a); return Promise.resolve(new Response('ok')); }) as unknown as typeof fetch;
  const got: Seen[] = [];
  const fence = `${PAGE_TAG}-context-fence`;
  let done: () => void = () => {};
  const fenced = new Promise<void>((r) => { done = r; });
  const on = (e: MessageEvent) => {
    if (!e.data) return;
    if (e.data.source === PAGE_TAG && e.data.type === 'context') got.push(e.data as Seen);
    else if (e.data.source === fence) done();
  };
  window.addEventListener('message', on);
  try {
    for (let i = 0; i < times; i++) contextWatcher(PAGE_TAG);
    await run({ Xhr, fetched });
    window.postMessage({ source: fence }, location.origin);
    await fenced;
  } finally {
    window.removeEventListener('message', on);
    win().XMLHttpRequest = realXhr;
    window.fetch = realFetch;
    delete win().ap126216PWE;
  }
  return got;
}
const xhrPost = (Xhr: typeof PageXhr, url: string, body: unknown, token?: string): PageXhr => {
  const x = new (win().XMLHttpRequest as typeof PageXhr)();
  x.open('POST', url, true);
  if (token !== undefined) x.setRequestHeader('X-CSRF-Token', token);
  expect(x.send(body)).toBe('sent');
  expect(x instanceof Xhr).toBe(true);
  return x;
};
const ctx = (pico: string, externalCustId: string, csrf: string): Seen => ({ source: PAGE_TAG, type: 'context', pico, externalCustId, csrf });
const BODY_1 = '{"pico":"pico-demo-1","externalCustId":"cust-demo-1","accts":["X00001111"]}';

test('the watcher tells the pico, customer id and token of the page\'s own POST, which goes on unchanged', async () => {
  let sent: unknown[][] = [];
  const got = await onPage(1, ({ Xhr }) => { sent = xhrPost(Xhr, CLOSED, BODY_1, 'csrf-demo-1').calls; });
  expect(got).toEqual([ctx('pico-demo-1', 'cust-demo-1', 'csrf-demo-1')]);
  expect(sent).toEqual([['open', 'POST', CLOSED, true], ['header', 'X-CSRF-Token', 'csrf-demo-1'], ['send', BODY_1]]);
});

test('the same values are told once; a new pico or a new token is told again', async () => {
  const got = await onPage(1, ({ Xhr }) => {
    xhrPost(Xhr, CLOSED, BODY_1, 'csrf-demo-1');
    xhrPost(Xhr, CLOSED, BODY_1, 'csrf-demo-1');
    xhrPost(Xhr, CLOSED, BODY_1.replace('pico-demo-1', 'pico-demo-2'), 'csrf-demo-1');
    xhrPost(Xhr, CLOSED, BODY_1.replace('pico-demo-1', 'pico-demo-2'), 'csrf-demo-9');
  });
  expect(got).toEqual([ctx('pico-demo-1', 'cust-demo-1', 'csrf-demo-1'), ctx('pico-demo-2', 'cust-demo-1', 'csrf-demo-1'), ctx('pico-demo-2', 'cust-demo-1', 'csrf-demo-9')]);
});

test('a fetch of the page is watched too and the caller gets the page fetch\'s own promise', async () => {
  const got = await onPage(1, async ({ fetched }) => {
    const init = { method: 'POST', body: '{"pico":"pico-demo-3"}' };
    const answer = await window.fetch(LOTS, init);
    expect(await answer.text()).toBe('ok');
    expect(fetched).toEqual([[LOTS, init]]);
  });
  expect(got).toEqual([ctx('pico-demo-3', '', '')]);
});

test('other paths and bodies without a pico are let through untold, without an exception', async () => {
  const sent: unknown[][][] = [];
  const got = await onPage(1, ({ Xhr }) => {
    sent.push(xhrPost(Xhr, '/ftgw/digital/trade/api/order', '{"pico":"pico-demo-1"}').calls);
    ['{', '{"pico":""}', '{"pico":5}', new FormData()].forEach((b) => sent.push(xhrPost(Xhr, CLOSED, b).calls));
  });
  expect(got).toEqual([]);
  expect(sent.map((c) => c[c.length - 1]![0])).toEqual(['send', 'send', 'send', 'send', 'send']);
});

test('installed twice, the watcher wraps once', async () => {
  const got = await onPage(2, ({ Xhr }) => { xhrPost(Xhr, CLOSED, BODY_1, 'csrf-demo-1'); });
  expect(got.length).toBe(1);
});

test('without a token in the request, the page\'s own ctoken; without both, empty; a throwing page object breaks nothing', async () => {
  expect(await onPage(1, ({ Xhr }) => { win().ap126216PWE = { ctoken: 'csrf-demo-2' }; xhrPost(Xhr, CLOSED, BODY_1); })).toEqual([ctx('pico-demo-1', 'cust-demo-1', 'csrf-demo-2')]);
  expect(await onPage(1, ({ Xhr }) => { xhrPost(Xhr, CLOSED, BODY_1); })).toEqual([ctx('pico-demo-1', 'cust-demo-1', '')]);
  let sent: unknown[][] = [];
  const got = await onPage(1, ({ Xhr }) => {
    Object.defineProperty(window, 'ap126216PWE', { configurable: true, get: () => { throw new Error('page'); } });
    sent = xhrPost(Xhr, CLOSED, BODY_1).calls;
  });
  expect(got).toEqual([ctx('pico-demo-1', 'cust-demo-1', '')]);
  expect(sent[sent.length - 1]).toEqual(['send', BODY_1]);
});

test('the token of a fetch: Headers, a plain object in any case, a list of pairs', async () => {
  const headers: unknown[] = [new Headers({ 'x-csrf-token': 'csrf-demo-3' }), { 'X-CSRF-TOKEN': 'csrf-demo-3' }, [['x-csrf-token', 'csrf-demo-3']]];
  for (let i = 0; i < headers.length; i++) {
    const got = await onPage(1, async () => { await window.fetch(CLOSED, { method: 'POST', body: BODY_1, headers: headers[i] as HeadersInit }); });
    expect(got).toEqual([ctx('pico-demo-1', 'cust-demo-1', 'csrf-demo-3')]);
  }
});

/// <reference types="bun" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { brokenProblems, checkGridRows } from '../shared/contract';
import { fidelityChanged } from '../shared/notice-words';
import { PAGE_TAG, askGrid, pageReader } from './inject';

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

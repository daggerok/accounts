/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The columns window (owner 2026-12-12): the filter stays on top while the list under it scrolls, the name of a group finds
// its columns, both lists take the room of the full screen window. Made-up columns only
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';

// no animations here: the window opens and closes at once (Zoom's path for a browser without Element.animate), as in Zoom.test.tsx
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1245/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  (Element.prototype as unknown as { animate?: unknown }).animate = undefined;
});
afterAll(() => GlobalRegistrator.unregister());

// a wide window: 4 lists of groups and the Selected columns box (ui/useListCount.ts)
const wide = (w: number) => { (window as unknown as { innerWidth: number }).innerWidth = w; };

const cols = [
  { key: 'buy:sum', label: '🛒 Buy sum', group: 'Our Buy criteria', ours: true },
  { key: 'buy:tags', label: 'Tags', group: 'Our Buy criteria', ours: true },
  { key: 'cs:cDemoA', label: '🅰 Demo A', group: 'Our Compounder criteria', ours: true },
  { key: 'cs:demoRatio10y', label: 'Demo ratio 10Y', hint: 'made-up ratio over 10 years', group: 'Our Compounder measures', ours: true },
  { key: 'value', label: 'Value', group: 'Positions' },
];

test('columns window: the filter is fixed above the scrolling rows, a group name finds its columns, the lists fill the window', async () => {
  wide(1440);
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  const { ColumnPicker } = await import('./ColumnPicker');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(
    <Zoom open title="Columns" onClose={() => undefined}>
      <ColumnPicker cols={cols} order={[]} hidden={['buy:sum', 'buy:tags', 'cs:cDemoA', 'cs:demoRatio10y']} onChange={() => undefined} first={['buy:sum', 'buy:tags', 'cs:cDemoA', 'cs:demoRatio10y']} />
    </Zoom>,
  ));
  const filter = document.querySelector<HTMLInputElement>('[data-column-filter]')!;
  // the one filter sits above the four left lists, the groups in the part of each box that scrolls
  expect(filter.closest('[data-list-scroll]')).toBeNull();
  const box = document.querySelector('[data-list-box]')!;
  expect(box.querySelector('[data-list-scroll] [data-column-group]')).toBeTruthy();
  expect(box.querySelector('[data-list-scroll]')!.className.split(' ')).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-auto']));
  // both boxes, the halves and the picker take the room of the full screen window
  expect(document.querySelectorAll('[data-list-box]')).toHaveLength(5);
  // no section headers over the lists of groups: only the Symbol row of the right box has a head
  expect(document.querySelectorAll('[data-list-head]')).toHaveLength(1);
  expect(document.querySelector('[data-column-list] h3')).toBeNull();
  const picker = document.querySelector<HTMLElement>('[data-column-picker]')!;
  expect(picker.parentElement!.hasAttribute('data-zoom-body')).toBe(true);
  expect(picker.className.split(' ')).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'md:grid-rows-[2rem_minmax(0,1fr)]']));
  expect(document.querySelector<HTMLElement>('[data-chart-zoom] > .card')!.className.split(' ')).toEqual(expect.arrayContaining(['h-full', 'w-full', 'overflow-hidden']));
  // typing: the word of a group name lists every column of it
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, text);
    filter.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const listed = () => Array.from(document.querySelectorAll('[data-column-group]')).map((g) => g.querySelector('[data-column-group-toggle] span.flex-1')!.textContent);
  await type('compounder');
  expect(listed()).toEqual(['Our Compounder criteria', 'Our Compounder measures']);
  await type('buy');
  expect(listed()).toEqual(['Our Buy criteria']);
  await type('no such column');
  expect(document.body.textContent).toContain('Nothing found');
  expect(document.querySelectorAll('[data-column-list]')).toHaveLength(0);
  // lists without a match leave, the rest widen: `tags` is only in Buy criteria (ours, first list)
  await type('tags');
  expect(document.querySelectorAll('[data-column-list]')).toHaveLength(1);
  expect(document.querySelector<HTMLElement>('[data-column-picker]')!.style.getPropertyValue('--cols')).toBe('2');
  await type('');
  expect(document.querySelectorAll('[data-column-list]')).toHaveLength(4);
  expect(document.querySelector<HTMLElement>('[data-column-picker]')!.style.getPropertyValue('--cols')).toBe('5');
  await act(async () => root.unmount());
});

const lists = () => Array.from(document.querySelectorAll('[data-column-list]')).map((l) => Array.from(l.querySelectorAll('[data-column-group-toggle] span.flex-1')).map((x) => x.textContent));

test('four lists of whole groups in their order; a group folds without touching its checkbox, a filter opens it', async () => {
  wide(1440);
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ColumnPicker } = await import('./ColumnPicker');
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ columnGroupsClosed: [] });
  let hiddenNow = ['buy:sum', 'buy:tags', 'cs:cDemoA', 'cs:demoRatio10y'];
  const root = createRoot((document.body.innerHTML = '<div id="root"></div>', document.getElementById('root')!));
  const draw = () => act(async () => root.render(
    <ColumnPicker cols={cols} order={[]} hidden={hiddenNow} onChange={(p) => { if (p.hidden) hiddenNow = p.hidden; void draw(); }} first={['buy:sum', 'buy:tags', 'cs:cDemoA', 'cs:demoRatio10y']} />,
  ));
  await draw();
  // Fidelity's group (Positions) is the first list, our three groups (3, 3, 3 rows with heads) one list each (app/column-groups.ts splitGroups)
  expect(lists()).toEqual([['Positions'], ['Our Buy criteria'], ['Our Compounder criteria'], ['Our Compounder measures']]);
  // our Buy list: not the first one (Fidelity's Positions group is), and the only one left while a filter has a match there
  const buyList = () => Array.from(document.querySelectorAll('[data-column-list]')).find((l) => (l.textContent ?? '').includes('Buy criteria'))!;
  const rows = (_i: number) => buyList().querySelectorAll('input[type=checkbox]').length;
  expect(rows(0)).toBe(1 + 2);
  // the name folds the group: its columns go, the checkbox and the counter stay, the folded name is saved
  const toggle = buyList().querySelector<HTMLButtonElement>('[data-column-group-toggle]')!;
  await act(async () => toggle.click());
  expect(rows(0)).toBe(1);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(toggle.textContent).toContain('0/2');
  expect((await import('../app/prefs')).prefs.get().columnGroupsClosed).toEqual(['Our Buy criteria']);
  // the checkbox of a folded group still selects all its columns
  await act(async () => buyList().querySelector<HTMLInputElement>('[data-column-group-head] input')!.click());
  expect(hiddenNow).toEqual(['cs:cDemoA', 'cs:demoRatio10y']);
  expect(buyList().querySelector('[data-column-group-toggle]')!.textContent).toContain('2/2');
  // a filter with text opens the group and the saved choice stays
  const filter = document.querySelector<HTMLInputElement>('[data-column-filter]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, 'tags');
    filter.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(rows(0)).toBe(1 + 1);
  expect((await import('../app/prefs')).prefs.get().columnGroupsClosed).toEqual(['Our Buy criteria']);
  // a click during the search folds the group, a second opens it; the saved list stays; new text resets it
  const search = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, text);
    filter.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const head = () => buyList().querySelector<HTMLButtonElement>('[data-column-group-toggle]')!;
  await act(async () => head().click());
  expect(rows(0)).toBe(1);
  expect(head().getAttribute('aria-expanded')).toBe('false');
  await act(async () => head().click());
  expect(rows(0)).toBe(1 + 1);
  await act(async () => head().click());
  expect(rows(0)).toBe(1);
  await search('tag');
  expect(rows(0)).toBe(1 + 1);
  expect((await import('../app/prefs')).prefs.get().columnGroupsClosed).toEqual(['Our Buy criteria']);
  await act(async () => root.unmount());
});

test('a medium window draws three lists of groups, a narrow one two, whole groups in their order', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ColumnPicker } = await import('./ColumnPicker');
  const root = createRoot((document.body.innerHTML = '<div id="root"></div>', document.getElementById('root')!));
  const draw = () => act(async () => root.render(<ColumnPicker cols={cols} order={[]} hidden={[]} onChange={() => undefined} first={[]} />));
  wide(1100);
  await draw();
  expect(lists()).toEqual([['Positions'], ['Our Buy criteria'], ['Our Compounder criteria', 'Our Compounder measures']]);
  expect(document.querySelector<HTMLElement>('[data-column-picker]')!.style.getPropertyValue('--cols')).toBe('4');
  wide(800);
  await draw();
  expect(lists()).toEqual([['Positions'], ['Our Buy criteria', 'Our Compounder criteria', 'Our Compounder measures']]);
  await act(async () => root.unmount());
});

test('the layout of the groups leaves the selected order alone: same prefs, same Selected columns, nothing saved on draw', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { ColumnPicker } = await import('./ColumnPicker');
  const { shownKeys } = await import('../app/columns');
  wide(1440);
  const order = ['value', 'cs:cDemoA', 'buy:tags', 'cs:demoRatio10y', 'buy:sum'];
  const hidden = ['buy:tags'];
  let calls = 0;
  const root = createRoot((document.body.innerHTML = '<div id="root"></div>', document.getElementById('root')!));
  await act(async () => root.render(<ColumnPicker cols={cols} order={order} hidden={hidden} onChange={() => { calls++; }} first={[]} />));
  // the order the table and the prefs use, computed as before this change
  const expected = shownKeys(cols.map((c) => c.key), order, hidden);
  expect(expected).toEqual(['value', 'cs:cDemoA', 'cs:demoRatio10y', 'buy:sum']);
  const labels = new Map(cols.map((c) => [c.key, c.label]));
  const selected = Array.from(document.querySelectorAll('section')).pop()!;
  const names = expected.map((k) => labels.get(k)!);
  const text = selected.textContent ?? '';
  expect(names.map((n) => text.indexOf(n))).toEqual(names.map((n) => text.indexOf(n)).sort((a, b) => a - b));
  expect(names.every((n) => text.includes(n))).toBe(true);
  expect(text.includes('Tags')).toBe(false);
  expect(calls).toBe(0);
  await act(async () => root.unmount());
});

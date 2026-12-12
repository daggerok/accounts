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

const cols = [
  { key: 'value', label: 'Value', group: 'Positions' },
  { key: 'buy:sum', label: '🛒 Buy sum', group: 'Our columns: Buy criteria' },
  { key: 'buy:tags', label: 'Tags', group: 'Our columns: Buy criteria' },
  { key: 'cs:cDemoA', label: '🅰 Demo A', group: 'Our columns: Compounder criteria' },
  { key: 'cs:demoRatio10y', label: 'Demo ratio 10Y', hint: 'made-up ratio over 10 years', group: 'Our columns: Compounder measures' },
];

test('columns window: the filter is fixed above the scrolling rows, a group name finds its columns, the lists fill the window', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Zoom } = await import('./Zoom');
  const { ColumnPicker } = await import('./ColumnPicker');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(
    <Zoom open title="Columns" onClose={() => undefined}>
      <ColumnPicker cols={cols} order={[]} hidden={['buy:sum', 'buy:tags', 'cs:cDemoA', 'cs:demoRatio10y']} defaultHidden={[]} onChange={() => undefined} />
    </Zoom>,
  ));
  const filter = document.querySelector<HTMLInputElement>('[data-column-filter]')!;
  // the filter sits in the fixed head of its box, the groups in the part that scrolls
  expect(filter.closest('[data-list-head]')).toBeTruthy();
  expect(filter.closest('[data-list-scroll]')).toBeNull();
  const box = filter.closest('[data-list-box]')!;
  expect(box.querySelector('[data-list-scroll] [data-column-group]')).toBeTruthy();
  expect(box.querySelector('[data-list-scroll]')!.className.split(' ')).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'overflow-auto']));
  // both boxes, the halves and the picker take the room of the full screen window
  expect(document.querySelectorAll('[data-list-box]')).toHaveLength(2);
  const picker = document.querySelector<HTMLElement>('[data-column-picker]')!;
  expect(picker.parentElement!.hasAttribute('data-zoom-body')).toBe(true);
  expect(picker.className.split(' ')).toEqual(expect.arrayContaining(['min-h-0', 'flex-1', 'grid-rows-2', 'md:grid-cols-2', 'md:grid-rows-1']));
  expect(document.querySelector<HTMLElement>('[data-chart-zoom] > .card')!.className.split(' ')).toEqual(expect.arrayContaining(['h-full', 'w-full', 'overflow-hidden']));
  // typing: the word of a group name lists every column of it
  const type = async (text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(filter, text);
    filter.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const listed = () => Array.from(document.querySelectorAll('[data-column-group]')).map((g) => g.querySelector('span.flex-1')!.textContent);
  await type('compounder');
  expect(listed()).toEqual(['Our columns: Compounder criteria', 'Our columns: Compounder measures']);
  await type('buy');
  expect(listed()).toEqual(['Our columns: Buy criteria']);
  await type('no such column');
  expect(document.body.textContent).toContain('No column matches');
  await act(async () => root.unmount());
});

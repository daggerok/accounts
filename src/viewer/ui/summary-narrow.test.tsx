/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Summary cards on a narrow card (owner 2026-12-27): three periods leave no empty half, an account row keeps its four
// parts, the narrow sums have whole dollars, the big movers of a phone show today's change next to the ticker and the two lists stand side by side from 1024 px
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Position } from '../../shared/model';

const at = (width: number): void => (window as unknown as { happyDOM: { setViewport: (v: { width: number; height: number }) => void } }).happyDOM.setViewport({ width, height: 844 });
beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});
const draw = async (node: React.ReactNode): Promise<void> => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => { root.render(node); });
};
const q = (s: string): HTMLElement => document.querySelector<HTMLElement>(s)!;

test('period tiles: a third one takes the whole line only where the card holds two columns', async () => {
  const { PeriodTiles } = await import('./PeriodTiles');
  await draw(<PeriodTiles data-tiles=""><div /><div /><div /></PeriodTiles>);
  const grid = q('[data-tiles]');
  expect(grid.parentElement!.className).toContain('@container');
  // the third and last child only: two or one chosen periods keep their columns
  expect(grid.className).toContain('[&>:nth-child(3):last-child]:col-span-full');
  expect(grid.className).toContain('@min-[24.5rem]:[&>:nth-child(3):last-child]:col-auto');
});

test('account row: the details and the share take a full line each in a narrow card', async () => {
  const { MixAccountRow } = await import('./MixAccountRow');
  await draw(<MixAccountRow name="Demo" details="...1111" balance="$1.00" share="100%" />);
  expect([q('[data-mix-name]'), q('[data-mix-balance]'), q('[data-mix-details]'), q('[data-mix-share]')].map((e) => e.textContent)).toEqual(['Demo', '$1.00', '...1111', '100%']);
  for (const s of ['[data-mix-details]', '[data-mix-share]']) expect(q(s).className).toContain('col-span-2');
});

test('money of a narrow card: whole dollars under 384 px, the cents above', async () => {
  const { RoomMoney } = await import('./RoomMoney');
  await draw(<RoomMoney v={12000.4} />);
  expect(q('[data-money="whole"]').textContent).toBe('$12,000');
  expect(q('[data-money="cents"]').textContent).toBe('$12,000.40');
});

const mover = { symbol: 'AAAA', description: 'ALPHA DEMO', todayGl: 5, todayGlPct: 1, account: 'X00001111', kind: 'position', fields: {} } as unknown as Position;

test('big movers: today next to the ticker on a phone, the own order on a wider screen', async () => {
  const { MoversBig } = await import('./Movers');
  const cells = (): string[] => Array.from(document.querySelectorAll('tbody tr > td')).map((td) => td.textContent!.trim());
  at(390);
  await draw(<MoversBig list={[mover]} by="pct" />);
  expect(cells().slice(1)).toEqual(['+$5.00', '(+1.00%)', 'ALPHA DEMO']);
  at(1440);
  await draw(<MoversBig list={[mover]} by="usd" />);
  expect(cells().slice(1)).toEqual(['ALPHA DEMO', '(+1.00%)', '+$5.00']);
});

test('big movers on a phone: the change keeps the right padding of its head, 12 px before the name', async () => {
  const { MoversBig } = await import('./Movers');
  const cell = (i: number): string => document.querySelectorAll('tbody tr > td')[i]!.className;
  at(390);
  await draw(<MoversBig list={[mover]} by="pct" />);
  expect(cell(2)).toContain('pr-2');
  expect(cell(3)).toContain('pl-1');
  at(1440);
  await draw(<MoversBig list={[mover]} by="pct" />);
  expect(cell(3)).not.toContain('pr-2');
});

test('big movers lists: one under the other below 1024 px', async () => {
  const { MoversLists } = await import('./Movers');
  await draw(<MoversLists top={[mover]} bottom={[mover]} by="pct" />);
  const grid = q('[data-movers-lists]');
  expect(grid.className).toContain('lg:grid-cols-2');
  expect(grid.className).not.toContain('md:grid-cols-2');
});

test('turned span table: whole dollars for a narrow card, a missing value and an own cell stay as they are', async () => {
  const { SpanTable } = await import('./SpanTable');
  await draw(<SpanTable name="demo" turn whole spans={[{ k: 'a', name: 'MTD' }, { k: 'b', name: 'All' }]} rows={[{ k: 'r', name: 'Roth', values: [null, 12000.4] }, { k: 'c', name: 'Own', values: [1, 2], cell: (v) => `own ${v}` }]} />);
  const narrow = Array.from(document.querySelectorAll('[data-demo-narrow] tbody tr')).map((tr) => Array.from(tr.querySelectorAll('td')).slice(1).map((td) => td.textContent));
  expect(narrow).toEqual([['--', 'own 1'], ['$12,000$12,000.40', 'own 2']]);
  expect(q('[data-demo] tbody td:last-child').textContent).toBe('$12,000.40');
});

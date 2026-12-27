/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Summary cards on a narrow card (owner 2026-12-27): three periods leave no empty half, an account row keeps its four
// parts, the narrow sums have whole dollars, and the big movers of a phone show today's change next to the ticker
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

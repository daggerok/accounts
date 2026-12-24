/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Find the Dip page on made-up data (account Demo, tail 1111): bars, window pill, the hide switch, the table, no closes
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1240/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void; render: (el: import('react').ReactNode) => void }> = [];
afterAll(async () => {
  const { act } = await import('react');
  await act(async () => { roots.forEach((r) => r.unmount()); });
  GlobalRegistrator.unregister();
});

const demo: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const pos = (symbol: string, extra: Partial<Position>): Position => ({ account: demo.number, kind: 'position', symbol, description: `Demo ${symbol}`, fields: {}, ...extra });
const ds = { version: 1, builtAt: 't', asOf: null, accounts: [demo], positions: [
  pos('AAAA', { lastPrice: 90, currentValue: 900, securityType: 'Equity' }),
  pos('BBBB', { lastPrice: 120, currentValue: 1200, securityType: 'Equity' }),
  pos('CCCC', { lastPrice: 50, currentValue: 0, securityType: 'Equity' }),
] } as unknown as Dataset;
const flat = (n: number, count: number) => ({ from: '2026-01-01', asOf: '2026-01-10', days: Array.from({ length: count }, (_, i) => i), closes: Array.from({ length: count }, () => n) });
const q = (sel: string) => document.querySelector<HTMLElement>(sel);
const keys = () => Array.from(document.querySelectorAll('[data-bar-rows="dip-bars"] li')).map((l) => l.getAttribute('data-row-key'));

async function draw(withCloses: boolean) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { setPrefs } = await import('../app/prefs');
  const { closes } = await import('../app/data');
  const { FindTheDip } = await import('./FindTheDip');
  roots.splice(0).forEach((r) => r.unmount());
  await act(async () => { setPrefs({ allocTab: { 'dip-window': '10' } }); closes.set(withCloses ? { version: 1, at: 't', symbols: { AAAA: flat(100, 60), BBBB: flat(100, 60), CCCC: flat(100, 60) }, asked: {} } : null); });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(<FindTheDip ds={ds} accounts={[demo]} store={null} />));
}
const click = async (el: HTMLElement) => { const { act } = await import('react'); await act(async () => el.click()); };

test('bars: the lowest first, red below and green above, with a tooltip; the table lists every security', async () => {
  await draw(true);
  expect(keys()).toEqual(['CCCC', 'AAAA', 'BBBB']);
  expect(q('[data-row-key="AAAA"] [title^="Demo AAAA"]')!.getAttribute('title')).toContain('Current vs average: -10.00%');
  expect(Array.from(document.querySelectorAll('[data-dip-table] tbody tr')).map((r) => r.getAttribute('data-row-key'))).toEqual(['AAAA', 'BBBB', 'CCCC']);
  expect(q('[data-dip-table] [data-row-key="BBBB"]')!.textContent).toContain('+20.00%');
});

test('a window the closes do not cover has no bars and says what is needed', async () => {
  await draw(true);
  await click(Array.from(document.querySelectorAll<HTMLElement>('[data-card="dip-bars"] button')).find((b) => b.textContent === '100 days')!);
  expect(keys()).toEqual([]);
  expect(q('[data-empty="dip-bars"]')).not.toBeNull();
});

test('Hide no allocation drops the security with no value from the bars and the table', async () => {
  await draw(true);
  await click(document.querySelector<HTMLElement>('[role="switch"]')!);
  expect(keys()).toEqual(['AAAA', 'BBBB']);
  expect(q('[data-dip-table] [data-row-key="CCCC"]')).toBeNull();
});

test('with no stored closes the table still lists the securities with dashes and the bars say what is needed', async () => {
  await draw(false);
  expect(q('[data-empty="dip-bars"]')).not.toBeNull();
  expect(q('[data-dip-table] [data-row-key="AAAA"]')!.textContent).toContain('--');
});

test('old closes: dashes in the table that name the last stored day, no bar', async () => {
  const { act } = await import('react');
  const { FindTheDip } = await import('./FindTheDip');
  await draw(true);
  await act(async () => roots[0]!.render(<FindTheDip ds={{ ...ds, builtAt: '2026-12-07T15:00:00Z' }} accounts={[demo]} store={null} />));
  expect(keys()).toEqual([]);
  const cell = q('[data-dip-table] [data-row-key="AAAA"] td[title]')!;
  expect(cell.textContent).toBe('--');
  expect(cell.getAttribute('title')).toBe('The stored closes end on Mar-01-2026: too old for an average');
});

/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Realized gains card and its table draw the made-up store of shared/fixtures/realized-store.ts: three numbers for a
// taxable account, one for a Roth, the check against the tax summary, the empty states, the lots under a position
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account } from '../../shared/model';
import type { TaxSummary, TaxYtd } from '../../shared/tax-summary';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  // happy-dom has no `rows` on a table section; the rows motion of the ⤢ table (app/rows-motion-dom.ts) reads it
  if (!('rows' in HTMLTableSectionElement.prototype)) Object.defineProperty(HTMLTableSectionElement.prototype, 'rows', { get(this: HTMLElement) { return this.querySelectorAll('tr'); } });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
const roots: Array<{ unmount: () => void }> = [];
afterAll(async () => {
  // the cards listen to the stores: unmount them before the next test file sets a store without a window
  const { act } = await import('react');
  const { realized } = await import('../app/data');
  await act(async () => { roots.forEach((r) => r.unmount()); realized.set(null); });
  GlobalRegistrator.unregister();
});

const a1111: Account = { number: 'X00001111', name: 'Demo', group: 'Investment', type: 'Brokerage', asOf: '2026-12-01T00:00:00Z' };
const a2222: Account = { number: 'X00002222', name: 'Demo ROTH IRA', group: 'Retirement', type: 'ROTH IRA', asOf: '2026-12-01T00:00:00Z' };
const ytd = (shortTerm: number | null, longTerm: number | null): TaxYtd => ({ asOf: '2026-12-18', boxes: {}, shortTerm, longTerm });
const summary = (short: number): TaxSummary => ({ years: { '2026': { X00001111: ytd(short, 20), X00002222: ytd(12.25, null) } } });
const mark = () => ({ key: 'k', version: 'v', site: 'fidelity' as const });
const q = (sel: string) => document.querySelector<HTMLElement>(sel);

async function draw(node: React.ReactNode) {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  roots.push(root);
  await act(async () => root.render(node));
  return { act, root };
}

test('the card: three numbers for the taxable account, one for the Roth, the check quiet or amber', async () => {
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realized } = await import('../app/data');
  const { setPrefs } = await import('../app/prefs');
  const { RealizedCard } = await import('./RealizedGains');
  realized.set(REALIZED_STORE);
  setPrefs({ realizedPeriod: 'YTD' });
  const { act, root } = await draw(<RealizedCard accounts={[a1111, a2222]} year="2026" today="2026-12-18" summary={summary(5.5)} mark={mark} />);
  const tax = q('[data-realized-taxable]')!.textContent!;
  expect(tax).toContain('Demo');
  expect(tax).toContain('+$5.50');
  expect(tax).toContain('+$20.00');
  expect(tax).toContain('+$25.50');
  expect(q('[data-realized-taxable] .gain')).not.toBeNull();
  const free = q('[data-realized-free]')!.textContent!;
  expect(free).toContain('Demo ROTH IRA');
  expect(free).toContain('Tax-free');
  expect(free).toContain('+$12.25');
  expect(free).not.toContain('Short-term');
  expect(free).not.toContain('Long-term');
  expect(q('[data-realized-wash]')?.textContent).toContain('$2.00');
  expect(q('[data-realized-check]')?.dataset.realizedCheck).toBe('ok');
  expect(q('[data-realized-check]')?.textContent).toContain('$5.50');
  await act(async () => root.render(<RealizedCard accounts={[a1111, a2222]} year="2026" today="2026-12-18" summary={summary(6.5)} mark={mark} />));
  expect(q('[data-realized-check]')?.dataset.realizedCheck).toBe('off');
  expect(q('[data-realized-check]')?.textContent).toContain('$6.50');
  expect(q('[data-realized-check]')?.className).toContain('--warn');
  expect(q('[data-realized-range]')?.textContent).toBe('Jan-01-2026 to Dec-18-2026');
  // a period without sales says so and keeps its pills
  await act(async () => { Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]')).find((b) => b.textContent === '1W')!.click(); });
  expect(q('[data-card="tax-realized"] [data-realized-taxable]')).not.toBeNull(); // sales of 2026-12-18 are in the week
  await act(async () => root.render(<RealizedCard accounts={[a1111, a2222]} year="2026" today="2026-12-17" mark={mark} />));
  expect(q('[data-empty="tax-realized"]')?.textContent).toBe('Nothing sold from Dec-11-2026 to Dec-17-2026');
  expect(document.querySelectorAll('[role=radio]').length).toBe(16);
  expect(q('[data-expand]')).not.toBeNull();
  setPrefs({ realizedPeriod: 'YTD' });
});

test('no store: the update line, the pills stay', async () => {
  const { realized } = await import('../app/data');
  const { RealizedCard } = await import('./RealizedGains');
  realized.set(null);
  await draw(<RealizedCard accounts={[a1111]} year="2026" today="2026-12-18" mark={mark} />);
  expect(q('[data-empty="tax-realized"]')?.textContent).toContain('Update the script to 0.1.150');
  expect(document.querySelectorAll('[role=radio]').length).toBe(16);
  expect(q('[data-expand]')).not.toBeNull();
});

test('the table: totals of both kinds, dashes for the Roth, the lots open and close on a click', async () => {
  const { REALIZED_STORE } = await import('../../shared/fixtures/realized-store');
  const { realizedView } = await import('../app/realized-view');
  const { RealizedTable } = await import('./RealizedGains');
  const view = realizedView(REALIZED_STORE, [a1111, a2222], '2026', 'YTD', '2026-12-18');
  const { act } = await draw(<RealizedTable view={view} />);
  expect(document.querySelectorAll('[data-realized-table] thead th').length).toBeGreaterThanOrEqual(10);
  expect(document.querySelectorAll('[data-total-row]').length).toBe(2);
  expect(document.querySelectorAll('[data-realized-table] tbody[data-row-key]').length).toBe(3);
  const cccc = Array.from(document.querySelectorAll<HTMLElement>('[data-realized-row="CCCC"] td'));
  expect(cccc[7]!.textContent).toBe('--');
  expect(cccc[8]!.textContent).toBe('--');
  expect(cccc[9]!.textContent).toBe('+$12.25');
  const aaaa = q('[data-realized-row="AAAA"]')!;
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(0);
  await act(async () => aaaa.click());
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(2);
  expect(q('[data-realized-lot]')?.textContent).toContain('@ $40.00');
  await act(async () => aaaa.click());
  expect(document.querySelectorAll('[data-realized-lot]').length).toBe(0);
});

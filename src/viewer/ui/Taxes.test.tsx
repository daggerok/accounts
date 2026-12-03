/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fidelity Taxes page draws its three cards from made-up numbers, keeps them with their heads when the year has no
// summary, and Settings -> Taxes keeps a typed amount
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset } from '../../shared/model';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterAll(() => GlobalRegistrator.unregister());

// made-up accounts and amounts only
const acct = (number: string, type = 'Brokerage'): Account => ({ number, name: `Acct ${number.slice(-2)}`, group: 'Investment', type, asOf: '2026-12-01T00:00:00Z' });
const A = acct('X10000001');
const B = acct('X10000002');
const ds = (): Dataset => ({
  version: 1, builtAt: '2026-12-01T00:00:00Z', asOf: null, accounts: [A, B], positions: [], warnings: [],
  taxSummary: { years: {
    '2026': {
      X10000001: { asOf: '2026-11-29', boxes: { '1099-DIV 1A': 1_000, '1099-DIV 1B': 600, '1099-DIV 1C': 400, '1099-INT 1': 100 }, shortTerm: null, longTerm: null },
      X10000002: { asOf: '2026-11-30', boxes: {}, shortTerm: 500, longTerm: 200 },
    },
    '2025': { X10000002: { asOf: '2025-12-31', boxes: { '1099-DIV 1A': 10 }, shortTerm: null, longTerm: null } },
  } },
});

test('three cards with the tax, the room and the income; a year with no summary keeps the heads and says what to do', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Taxes } = await import('./Taxes');
  const { setPrefs } = await import('../app/prefs');
  const { saveHousehold } = await import('../app/tax-household');
  const { DEFAULT_HOUSEHOLD } = await import('../app/taxes');
  saveHousehold(DEFAULT_HOUSEHOLD, undefined);
  setPrefs({ taxYear: '' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const data = ds();
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} />));
  const q = (sel: string) => document.querySelector<HTMLElement>(sel);
  // the newest year first; the numbers of app/taxes-page.test.ts: 120 federal + 99.45 NJ
  expect(q('[data-taxes]')?.dataset.taxes).toBe('2026');
  expect(q('[data-balance-head="taxes"]')?.textContent).toContain('$219.45');
  expect(q('[data-tax-as-of]')?.textContent).toContain('Nov-29-2026');
  expect(q('[data-next-dollar]')?.textContent).toContain('17.525%');
  expect(document.querySelectorAll('[data-room]').length).toBe(3);
  expect(q('[data-room="ordinary22"]')?.textContent).toContain('$7,000 left');
  // every Income line, a zero one dimmed but kept
  expect(document.querySelectorAll('[data-income-line]').length).toBe(13);
  expect(q('[data-income-line="foreignTax"]')?.hasAttribute('data-zero')).toBe(true);
  expect(q('[data-income-line="qualified"]')?.textContent).toContain('$600.00');
  // two years: the year pills; 2025 has none of A's numbers and only B's ten dollars
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]'));
  expect(pills.map((p) => p.textContent)).toEqual(['2026', '2025']);
  await act(async () => root.render(<Taxes ds={data} accounts={[A]} />));
  await act(async () => pills[1]!.click());
  expect(q('[data-taxes]')?.dataset.taxes).toBe('2025');
  expect(document.querySelectorAll('[data-card]').length).toBe(3);
  expect(q('[data-empty="tax-added"]')?.textContent).toBe("Fidelity's tax summary of 2025 has none of the shown accounts yet: open Fidelity Positions once");
  expect(document.querySelectorAll('[role=radio]').length).toBe(2); // the controls stay
  await act(async () => root.unmount());
  setPrefs({ taxYear: '' });
});

test('Settings -> Taxes: a typed amount is kept, a word frames the box and keeps the last good one', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TaxSettings } = await import('./TaxSettings');
  const { household, saveHousehold } = await import('../app/tax-household');
  const { DEFAULT_HOUSEHOLD } = await import('../app/taxes');
  saveHousehold(DEFAULT_HOUSEHOLD, undefined);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<TaxSettings />));
  const box = () => document.querySelector<HTMLInputElement>('[data-amount-field="gross"] input')!;
  expect(box().value).toBe('125,000');
  // React listens for the input event and reads the value through the prototype's setter
  const type = async (el: HTMLInputElement, v: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await type(box(), '90,000');
  expect(household.get().grossWages).toBe(90_000);
  await type(box(), 'abc');
  expect(household.get().grossWages).toBe(90_000);
  expect(box().getAttribute('aria-invalid')).toBe('true');
  // the itemized box shows only with Itemized chosen
  expect(document.querySelector('[data-amount-field="itemized"]')).toBeNull();
  const itemized = Array.from(document.querySelectorAll<HTMLButtonElement>('[role=radio]')).find((b) => b.textContent === 'Itemized')!;
  await act(async () => itemized.click());
  expect(household.get().deduction).toEqual({ kind: 'itemized', amount: 32_200 });
  expect(document.querySelector('[data-amount-field="itemized"]')).not.toBeNull();
  await act(async () => root.unmount());
  saveHousehold(DEFAULT_HOUSEHOLD, undefined);
});

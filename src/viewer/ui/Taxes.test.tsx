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
  const { DEFAULT_SETTINGS, saveHousehold } = await import('../app/tax-household');
  saveHousehold(DEFAULT_SETTINGS, undefined);
  setPrefs({ taxYear: '' });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const data = ds();
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} today="2026-12-18" />));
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
  const pills = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-card="tax-added"] [role=radio]'));
  expect(pills.map((p) => p.textContent)).toEqual(['2026', '2025']);
  await act(async () => root.render(<Taxes ds={data} accounts={[A]} today="2026-12-18" />));
  await act(async () => pills[1]!.click());
  expect(q('[data-taxes]')?.dataset.taxes).toBe('2025');
  expect(document.querySelectorAll('[data-card]').length).toBe(4);
  expect(q('[data-empty="tax-added"]')?.textContent).toBe("Fidelity's tax summary of 2025 has none of the shown accounts yet: open Fidelity Positions once");
  expect(document.querySelectorAll('[role=radio]').length).toBe(5); // the controls stay: two years and the three periods of Realized gains
  await act(async () => root.unmount());
  setPrefs({ taxYear: '' });
});

test('Settings -> Taxes: a typed amount is kept, a word frames the box and keeps the last good one', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TaxSettings } = await import('./TaxSettings');
  const { DEFAULT_SETTINGS, household, saveHousehold } = await import('../app/tax-household');
  saveHousehold(DEFAULT_SETTINGS, undefined);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<TaxSettings />));
  const box = () => document.querySelector<HTMLInputElement>('[data-amount-field="gross"] input')!;
  expect(box().value).toBe('125,000');
  // the children of the child tax credit: the NJ dependents by default
  expect(document.querySelector<HTMLInputElement>('[data-amount-field="children"] input')!.value).toBe('2');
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
  saveHousehold(DEFAULT_SETTINGS, undefined);
});

test('Settings -> Taxes with ADP pay of the year: ADP fills the amounts, a typed one wins until Use ADP', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { TaxSettings } = await import('./TaxSettings');
  const { DEFAULT_SETTINGS, household, saveHousehold } = await import('../app/tax-household');
  const { workforce } = await import('../app/data');
  saveHousehold(DEFAULT_SETTINGS, undefined);
  // made-up pay (public repo)
  workforce.set({ version: 1, at: '2026-11-28T00:00:00.000Z', w2: [], years: [{ year: '2026', lastPayDate: '2026-11-27', payDates: 23, readPayDate: '2026-11-27', wages: 80_000, federalTax: 9_000, socialSecurityTax: 4_960, medicareTax: 1_160, stateTax: 2_500, stateDisabilityTax: 100, familyLeaveTax: 50, stateUnemploymentTax: 120, otherTaxes: 0, taxes: {}, pretax401k: 6_000, roth401k: 3_000, otherPretax: 2_400, asOf: '2026-11-28T00:00:00.000Z' }] });
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<TaxSettings />));
  const box = (name: string) => document.querySelector<HTMLInputElement>(`[data-amount-field="${name}"] input`)!;
  expect(box('gross').value).toBe('80,000');
  expect(box('401k').value).toBe('6,000');
  expect(box('other').value).toBe('2,400');
  expect(box('otherWages').value).toBe('0');
  expect(document.querySelectorAll('[data-amount-source="adp"]').length).toBe(3);
  expect(document.querySelector('[data-amount-source="adp"]')?.textContent).toBe('From ADP pay statements of 2026, YTD to Nov-27-2026');
  const type = async (el: HTMLInputElement, v: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await type(box('gross'), '85,000');
  expect(household.get().grossWages).toBe(85_000);
  expect(household.get().typed).toEqual(['grossWages']);
  expect(document.querySelector('[data-amount-source="typed"]')?.textContent).toContain('ADP pay statements of 2026 say $80,000');
  await type(box('otherWages'), '40,000');
  expect(household.get().otherWages).toBe(40_000);
  await act(async () => document.querySelector<HTMLButtonElement>('[data-use-adp="gross"]')!.click());
  expect(household.get().typed).toEqual([]);
  expect(box('gross').value).toBe('80,000');
  expect(document.querySelector('[data-use-adp]')).toBeNull();
  await act(async () => root.unmount());
  workforce.set(null);
  saveHousehold(DEFAULT_SETTINGS, undefined);
});

test('the Total Tax Summary under Work: first card, YTD and Full year, owed or refund as the math says, the check', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Taxes } = await import('./Taxes');
  const { setPrefs } = await import('../app/prefs');
  const { DEFAULT_SETTINGS, saveHousehold } = await import('../app/tax-household');
  const { workforce } = await import('../app/data');
  const { localToday } = await import('../../shared/dates');
  const { totalCard } = await import('../app/total-tax');
  const { taxPage } = await import('../app/taxes-page');
  const { RULES_2026 } = await import('../../shared/tax-rules-2026');
  const { usd } = await import('../app/format');
  const settings = { ...DEFAULT_SETTINGS, children: 2 };
  saveHousehold(settings, undefined);
  setPrefs({ taxYear: '' });
  // made-up pay (public repo): 24 pay dates every two weeks to Nov 27
  const store = { version: 1 as const, at: '2026-11-28T00:00:00.000Z', w2: [], years: [{ year: '2026', lastPayDate: '2026-11-27', payDates: 24, readPayDate: '2026-11-27', wages: 72_000, federalTax: 4_800, socialSecurityTax: 4_464, medicareTax: 1_044, stateTax: 1_920, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: { 'Federal Income Tax': 4_800, 'NJ State Income Tax': 1_920 }, pretax401k: 4_800, roth401k: 0, otherPretax: 2_400, asOf: '2026-11-28T00:00:00.000Z' }] };
  workforce.set(store);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  const data = ds();
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} pay today="2026-12-18" />));
  const cards = Array.from(document.querySelectorAll('[data-card]')).map((el) => el.getAttribute('data-card'));
  expect(cards).toEqual(['tax-total', 'tax-added', 'tax-realized', 'tax-income', 'tax-pay', 'tax-room']);
  const page = taxPage(data, [A, B], '2026', settings);
  const c = totalCard(RULES_2026, settings, store, '2026', page.income, localToday());
  const cell = (line: string, col: 1 | 2) => document.querySelector(`[data-total-line="${line}"]`)!.children[col]!.textContent;
  expect(cell('fedBalance', 1)).toContain(usd(Math.abs(c.ytd!.federal.balance)));
  expect(cell('njBalance', 1)).toContain(usd(Math.abs(c.ytd!.nj.balance)));
  expect(cell('total', 1)).toContain(usd(Math.abs(c.ytd!.balance)));
  expect(cell('total', 1)).toContain(c.ytd!.balance < 0 ? 'refund' : 'owed');
  if (c.full) expect(cell('total', 2)).toContain(usd(Math.abs(c.full.balance)));
  // Fidelity withheld nothing in the made-up summary: its line is left out; the child credit shows
  expect(document.querySelector('[data-total-line="fedFidelity"]')).toBeNull();
  expect(document.querySelector('[data-total-line="child"]')).not.toBeNull();
  expect(document.querySelector('[data-card="tax-total"] [data-check]')!.getAttribute('data-check')).toBe('ok');
  expect(document.querySelector('[data-total-left-out]')!.textContent).toContain('2 children under 17');
  // no pay of the chosen year: the card keeps its head and says why
  await act(async () => workforce.set({ ...store, years: [{ ...store.years[0]!, year: '2025' }] }));
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} pay today="2026-12-18" />));
  expect(document.querySelector('[data-empty="tax-total"]')!.textContent).toBe('No ADP pay statement of 2026 yet: the total needs its withholding');
  await act(async () => root.unmount());
  workforce.set(null);
  saveHousehold(DEFAULT_SETTINGS, undefined);
  setPrefs({ taxYear: '' });
});

test('the pay card: the share of each tax, the additional withholding as an estimate with its paychecks, two checks', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { PayCard } = await import('./PayTaxes');
  const { workforce } = await import('../app/data');
  const { SIX, SIX_STORE } = await import('../../shared/fixtures/pay-six');
  workforce.set(SIX_STORE);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<PayCard year="2026" />));
  const text = (sel: string) => document.querySelector(sel)?.textContent;
  const count = (sel: string) => document.querySelectorAll(sel).length;
  expect(text('[data-pay-line="federalTax"] [data-pay-share]')).toBe('80.59%');
  // Retirement: the three deductions under their total, each with its share of it
  expect(text('[data-pay-line="retirement"]')).toContain('$3,500.00');
  expect(['pretax401k', 'roth401k', 'otherPretax'].map((k) => text(`[data-pay-line="${k}"] [data-pay-share]`))).toEqual(['82.86%', '0.00%', '17.14%']);
  expect(text('[data-pay-line="extra-federalTax"]')).toContain('≈ $375.00');
  expect(text('[data-pay-line="extra-federalTax"]')).toContain('estimate');
  expect(count('[data-pay-extra-run]')).toBe(2);
  ['Feb-13-2026', '2 × $150.00', '$300.00'].forEach((s) => expect(text('[data-pay-extra-run]')).toContain(s));
  expect(text('[data-pay-line="extra-stateTax"]')).toContain('≈ $0.00');
  expect(count('[data-card="tax-pay"] [data-check="ok"]')).toBe(2);
  // one ADP line of a kind stays in the tooltip, no row of its own
  expect(count('[data-pay-name]')).toBe(0);
  // one pay date is still to come: how far the read is, no estimate
  await act(async () => workforce.set({ ...SIX_STORE, statements: SIX.slice(1) }));
  expect(text('[data-pay-extra-reading]')).toContain('5 of 6');
  expect([count('[data-pay-extra-run]'), count('[data-pay-line^="extra-"]'), count('[data-check]')]).toEqual([0, 0, 1]);
  await act(async () => root.unmount());
  workforce.set(null);
});

/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Fidelity Taxes page draws its three cards from made-up numbers, keeps them with their heads when the year has no
// summary, and Settings -> Taxes keeps a typed amount
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset } from '../../shared/model';

const pillsOf = (card: string) => Array.from(document.querySelectorAll<HTMLButtonElement>(`[data-card="${card}"] [role=radio]`));
const chosen = (card: string) => pillsOf(card).find((b) => b.getAttribute('aria-checked') === 'true')?.textContent;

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
  // the card's hint names the lines by their place: the rate line is the middle one
  expect(Array.from(document.querySelectorAll('[data-room]')).map((x) => x.getAttribute('data-room'))).toEqual(['ordinary22', 'preferential', 'nj']);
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
  // the controls stay: the years on the cards of a tax, the 16 periods on the others, each its own choice
  expect(['tax-added', 'tax-room', 'tax-realized', 'tax-income'].map((c) => pillsOf(c).length)).toEqual([2, 2, 16, 16]);
  await act(async () => pillsOf('tax-realized').find((b) => b.textContent === 'MTD')!.click());
  expect([chosen('tax-realized'), chosen('tax-income')]).toEqual(['MTD', 'YTD']);
  // a period with no transactions read says so and keeps its periods; a year the data does not cover is off with its reason
  await act(async () => pillsOf('tax-income').find((b) => b.textContent === '1W')!.click());
  expect(q('[data-empty="tax-income"]')?.textContent).toBe('No transactions read yet: open Fidelity Positions once');
  expect(pillsOf('tax-income').length).toBe(16);
  const two = pillsOf('tax-income').find((b) => b.textContent === '2Y')!;
  expect([two.getAttribute('aria-disabled'), two.title]).toEqual(['true', 'Needs data from Jan-01-2024, not read yet']);
  // one year alone is shown too
  const { '2026': only } = data.taxSummary!.years;
  await act(async () => root.render(<Taxes ds={{ ...data, taxSummary: { years: { '2026': only! } } }} accounts={[A]} today="2026-12-18" />));
  expect([pillsOf('tax-added').length, pillsOf('tax-room').length]).toEqual([1, 1]);
  setPrefs({ realizedPeriod: 'YTD', taxIncomePeriod: 'YTD' });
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
  expect(cards).toEqual(['tax-total', 'tax-added', 'tax-room', 'tax-realized', 'tax-income', 'tax-pay']);
  const page = taxPage(data, [A, B], '2026', settings);
  const c = totalCard(RULES_2026, settings, store, '2026', page.income, localToday());
  const cell = (line: string, col: 1 | 2) => document.querySelector(`[data-total-line="${line}"]`)!.children[col]!.textContent;
  expect(cell('fedBalance', 1)).toContain(usd(Math.abs(c.ytd!.federal.balance)));
  expect(cell('njBalance', 1)).toContain(usd(Math.abs(c.ytd!.nj!.balance)));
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

test('a past year: its own rules, one full year column, no next dollar; a year whose pay ends in March says what is missing', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Taxes } = await import('./Taxes');
  const { setPrefs } = await import('../app/prefs');
  const { DEFAULT_SETTINGS, saveHousehold } = await import('../app/tax-household');
  const { workforce } = await import('../app/data');
  saveHousehold(DEFAULT_SETTINGS, undefined);
  setPrefs({ taxYear: '2024' });
  const year = (y: string, payDates: number) => ({ year: y, lastPayDate: `${y}-12-31`, payDates, readPayDate: `${y}-12-31`, wages: 3_000 * payDates, federalTax: 200 * payDates, socialSecurityTax: 0, medicareTax: 0, stateTax: 80 * payDates, stateDisabilityTax: 0,
    familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes: {}, pretax401k: 0, roth401k: 0, otherPretax: 0, asOf: '2026-12-18T00:00:00Z' });
  workforce.set({ version: 1, at: '2026-12-18T00:00:00.000Z', w2: [], years: [year('2026', 23), year('2025', 24), year('2024', 24), { ...year('2023', 1), lastPayDate: '2023-03-31', readPayDate: '2023-03-31' }] });
  const zero = { asOf: '2026-12-18', boxes: { '1099-DIV 1A': 0 }, shortTerm: null, longTerm: null };
  const base = ds();
  const data: Dataset = { ...base, taxSummary: { years: { ...base.taxSummary!.years, '2024': { X10000001: zero, X10000002: zero } } } };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} pay today="2026-12-18" />));
  const text = (sel: string) => document.querySelector(sel)?.textContent;
  // the saved choice holds; the years are those of Fidelity and ADP together
  expect(chosen('tax-total')).toBe('2024');
  expect(pillsOf('tax-added').map((b) => b.textContent)).toEqual(['2026', '2025', '2024', '2023']);
  expect(Array.from(document.querySelectorAll('[data-total-table] thead th')).map((h) => h.textContent)).toEqual(['', 'Full year']);
  expect(document.querySelector('[data-total-line="total"]')!.children.length).toBe(2);
  expect(text('[data-total-as-of]')).toContain('2024 is over');
  // 2024: 72,000 - 29,200 = 42,800; 2,320 + 19,600 x 12% = 4,672, all of it covered by 2 x 2,000
  expect(text('[data-total-line="fedTax"]')).toContain('$4,672.00');
  expect(text('[data-total-line="child"]')).toContain('$4,000.00');
  expect(text('[data-tax-as-of]')).toContain('All of 2024');
  expect(text('[data-tax-none]')).toContain('no taxable income of 2024');
  expect(document.querySelector('[data-next-dollar]')).toBeNull();
  expect(text('[data-room-past]')).toContain('2024 is over');
  expect(text('[data-tax-settings-now]')).toContain('counted for 2024 too');
  expect(document.querySelector('[data-income-none]')).not.toBeNull();
  // 2023: one pay date in March, no summary: no tax, no zeros, the reasons instead
  await act(async () => pillsOf('tax-total').find((b) => b.textContent === '2023')!.click());
  expect(text('[data-empty="tax-total"]')).toContain('The last ADP pay statement read of 2023 is of Mar-31-2023');
  expect(text('[data-empty="tax-added"]')).toContain('No Fidelity tax summary of 2023');
  expect(text('[data-empty="tax-income"]')).toContain('No Fidelity tax summary of 2023');
  expect(document.querySelectorAll('[data-income-line]').length).toBe(0);
  // the current year keeps its two columns
  await act(async () => pillsOf('tax-total').find((b) => b.textContent === '2026')!.click());
  expect(document.querySelectorAll('[data-total-table] thead th').length).toBe(3);
  expect(document.querySelector('[data-next-dollar]')).not.toBeNull();
  await act(async () => root.unmount());
  workforce.set(null);
  setPrefs({ taxYear: '' });
});

test('a past year of one year-end statement with two states: the federal part only, and why', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { Taxes } = await import('./Taxes');
  const { setPrefs } = await import('../app/prefs');
  const { DEFAULT_SETTINGS, saveHousehold } = await import('../app/tax-household');
  const { workforce } = await import('../app/data');
  saveHousehold({ ...DEFAULT_SETTINGS, children: 0 }, undefined);
  setPrefs({ taxYear: '2023' });
  const pay = { year: '2023', lastPayDate: '2023-12-29', payDates: 1, readPayDate: '2023-12-29', wages: 60_000, federalTax: 5_000, socialSecurityTax: 0, medicareTax: 0, stateTax: 2_000, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0,
    taxes: { 'Federal Income Tax': 5_000, 'NJ State Income Tax': 1_500, 'NY State Income Tax': 500 }, pretax401k: 0, roth401k: 0, otherPretax: 0, asOf: '2026-12-18T00:00:00Z' };
  workforce.set({ version: 1, at: '2026-12-18T00:00:00.000Z', w2: [{ year: '2023', form: 'W2', jurisdiction: 'US', amount: 60_100, label: '', asOf: '' }], years: [pay] });
  const zero = { asOf: '2026-12-18', boxes: { '1099-DIV 1A': 0 }, shortTerm: null, longTerm: null };
  const base = ds();
  const data: Dataset = { ...base, taxSummary: { years: { ...base.taxSummary!.years, '2023': { X10000001: zero, X10000002: zero } } } };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<Taxes ds={data} accounts={[A, B]} pay today="2026-12-18" />));
  const text = (sel: string) => document.querySelector(sel)?.textContent;
  expect(document.querySelector('[data-empty="tax-total"]')).toBeNull();
  expect(text('[data-total-as-of]')).toContain('statement of Dec-29-2023, its federal wages agree with the W-2');
  // 60,000 - 27,700 = 32,300: 10% of 22,000 = 2,200 + 12% of 10,300 = 1,236 -> 3,436; 3,436 - 5,000 = -1,564
  expect(text('[data-total-line="fedBalance"]')).toContain('$1,564.00refund');
  expect(text('[data-total-word]')).toBe('Federal: refund at filing, full year');
  expect(['njWages', 'njTax', 'njAdp', 'njBalance', 'total'].filter((k) => document.querySelector(`[data-total-line="${k}"]`))).toEqual([]);
  expect(text('[data-total-nj-out]')).toContain('another state too (NY State Income Tax)');
  expect(text('[data-tax-note="other-state"]')).toContain('NY State Income Tax');
  // the pay card does not call both states New Jersey
  expect(text('[data-pay-line="stateTax"]')).toContain('State income tax');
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
  const { PAY_LINES, SIX, SIX_STORE } = await import('../../shared/fixtures/pay-six');
  workforce.set(SIX_STORE);
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<PayCard year="2026" today="2026-12-24" />));
  const text = (sel: string) => document.querySelector(sel)?.textContent;
  const count = (sel: string) => document.querySelectorAll(sel).length;
  expect(text('[data-pay-line="federalTax"] [data-pay-share]')).toBe('80.59%');
  // Retirement: the two 401(k) lines under their total; the names of the rest are not read yet
  expect(text('[data-pay-line="retirement"]')).toContain('$2,900.00');
  expect(['pretax401k', 'roth401k', 'notSplit'].map((k) => text(`[data-pay-line="${k}"] [data-pay-share]`))).toEqual(['100.00%', '0.00%', '100.00%']);
  expect(text('[data-pay-group="benefits"]')).toContain('Other pre-tax, not split yet');
  expect(text('[data-pay-line="extra-federalTax"]')).toContain('≈ $375.00');
  expect(text('[data-pay-line="extra-federalTax"]')).toContain('estimate');
  expect(count('[data-pay-extra-run]')).toBe(2);
  ['Feb-13-2026', '2 × $150.00', '$300.00'].forEach((s) => expect(text('[data-pay-extra-run]')).toContain(s));
  // nothing additional in the New Jersey tax: no row of it
  expect(count('[data-pay-line="extra-stateTax"]')).toBe(0);
  // Benefits under Retirement, and each check under what it verifies
  expect(Array.from(document.querySelectorAll('[data-pay-lines], [data-check], [data-pay-group], [data-pay-extra]')).map((el) => el.getAttribute('data-pay-group') ?? (el.hasAttribute('data-check') ? 'check' : el.hasAttribute('data-pay-extra') ? 'extra' : 'lines')))
    .toEqual(['lines', 'check', 'check', 'retirement', 'benefits', 'extra']);
  expect(count('[data-card="tax-pay"] [data-check="ok"]')).toBe(2);
  // one ADP line of a kind stays in the tooltip, no row of its own
  expect(count('[data-pay-name]')).toBe(0);
  // every paycheck with a taxable pay of its own and no other deduction: no block, no heading, no word of the estimate
  await act(async () => workforce.set({ ...SIX_STORE, years: [{ ...SIX_STORE.years[0]!, otherPretax: 0, deductions: [] }], statements: SIX.map((x, i) => ({ ...x, gross: x.gross + i * 10 })) }));
  expect([count('[data-pay-extra]'), count('[data-pay-group="benefits"]'), count('[data-pay-group="retirement"]')]).toEqual([0, 0, 1]);
  expect(text('[data-card="tax-pay"]')).not.toContain('Additional withholding');
  // the PDFs name the amount: exact, no estimate, a part of the federal line whose amount stays; one not read is said
  await act(async () => workforce.set({ ...SIX_STORE, statements: SIX.map((x) => ({ ...x, federalExtra: 50, stateExtra: 0 })) }));
  expect(text('[data-pay-line="extra-federalTax"]')).toBe('Federal$300.00');
  expect(text('[data-pay-extra]')).toContain('From the PDF of each pay statement: the exact amounts');
  expect(text('[data-pay-extra-run]')).toContain('6 × $50.00');
  expect([text('[data-pay-of-it="federalTax"]'), count('[data-pay-of-it]')]).toEqual(['of it, additional$300.00', 1]);
  expect([text('[data-pay-line="federalTax"]'), text('[data-pay-line="taxes"]')].map((s) => s!.match(/\$[\d,.]+/)![0])).toEqual(['$4,775.00', '$5,925.00']);
  await act(async () => workforce.set({ ...SIX_STORE, statements: SIX.map((x, i) => (i ? { ...x, federalExtra: 50, stateExtra: 0 } : { ...x, stateExtra: 0 })) }));
  expect(text('[data-pay-extra]')).toContain('From the PDFs of 5 of 6 pay statements');
  // one pay date is still to come: how far the read is, no estimate
  await act(async () => workforce.set({ ...SIX_STORE, statements: SIX.slice(1) }));
  expect(text('[data-pay-extra-reading]')).toContain('5 of 6');
  expect([count('[data-pay-extra-run]'), count('[data-pay-line^="extra-"]'), count('[data-check]')]).toEqual([0, 0, 1]);
  // the names read: Retirement has only its two lines, Benefits every other one, the reimbursement a line of its own under them
  await act(async () => workforce.set(PAY_LINES));
  const names = (group: string) => Array.from(document.querySelectorAll(`[data-pay-group="${group}"] [data-pay-line]`)).slice(1).map((el) => el.querySelector('span')!.textContent);
  expect(names('retirement')).toEqual(['Pre-tax 401(k)', 'Roth 401(k)']);
  expect(names('benefits')).toEqual(['Medical', 'Ts Dental', 'Ts Vision', 'Life After Tax']);
  expect(text('[data-pay-reimbursements]')).toBe('Reimbursement-$25.00');
  expect(count('[data-pay-reimbursements] [data-pay-share]')).toBe(0);
  // a period of its own
  await act(async () => pillsOf('tax-pay').find((b) => b.textContent === 'MTD')!.click());
  expect(text('[data-pay-as-of]')).toBe('2 pay dates from Dec-01-2026 to Dec-24-2026');
  expect(text('[data-pay-line="wages"]')).toContain('$6,000.00');
  expect([count('[data-pay-extra]'), count('[data-pay-year-only]')]).toEqual([0, 1]);
  const { setPrefs } = await import('../app/prefs');
  setPrefs({ taxPayPeriod: 'YTD' });
  await act(async () => root.unmount());
  workforce.set(null);
});

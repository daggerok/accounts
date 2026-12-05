/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { PayYear } from '../../shared/adp/workforce';
import { DEFAULT_SETTINGS, HOUSEHOLD_KEY, adpAmount, household, householdFor, parseAmount, parseHousehold, saveHousehold, settingsYear, typedAmount } from './tax-household';
import { DEFAULT_HOUSEHOLD, investmentIncome, investmentTax } from './taxes';
import { RULES_2026 } from '../../shared/tax-rules-2026';

test('nothing stored or junk: the default household', () => {
  expect(parseHousehold(null)).toEqual(DEFAULT_SETTINGS);
  expect(parseHousehold(undefined)).toEqual(DEFAULT_SETTINGS);
  expect(parseHousehold('')).toEqual(DEFAULT_SETTINGS);
  expect(parseHousehold('{not json')).toEqual(DEFAULT_SETTINGS);
  expect(parseHousehold('[1,2]')).toEqual(DEFAULT_SETTINGS);
  expect(parseHousehold('"text"')).toEqual(DEFAULT_SETTINGS);
  expect(DEFAULT_SETTINGS).toEqual({ ...DEFAULT_HOUSEHOLD, otherWages: 0, typed: [], children: DEFAULT_HOUSEHOLD.njDependents });
});

test('a stored household reads back; filing and state stay the only supported ones', () => {
  const kept = { filing: 'single', state: 'NY', grossWages: 90_000, pretax401k: 5_000.5, otherPretax: 1_200, njDependents: 3, deduction: { kind: 'itemized', amount: 40_000 } };
  // a copy kept before the ADP amounts: the amounts the owner changed from their defaults count as typed
  expect(parseHousehold(JSON.stringify(kept))).toEqual({ filing: 'mfj', state: 'NJ', grossWages: 90_000, pretax401k: 5_000.5, otherPretax: 1_200, njDependents: 3, deduction: { kind: 'itemized', amount: 40_000 }, otherWages: 0, typed: ['grossWages', 'pretax401k', 'otherPretax'], children: 3 });
  // the 125,000 estimate and the zeros were never typed: ADP fills them
  expect(parseHousehold(JSON.stringify({ grossWages: 125_000, pretax401k: 0, otherPretax: 0, njDependents: 2 })).typed).toEqual([]);
  // a copy with `typed` keeps exactly what it says, unknown names dropped
  expect(parseHousehold(JSON.stringify({ grossWages: 125_000, otherWages: 40_000, typed: ['grossWages', 'njDependents', 'x'] }))).toEqual({ ...DEFAULT_SETTINGS, otherWages: 40_000, typed: ['grossWages'] });
});

test('a field out of range falls back to its own default, the others are kept', () => {
  const h = parseHousehold(JSON.stringify({ grossWages: -1, pretax401k: '5000', otherPretax: 300, njDependents: 2.5, deduction: { kind: 'itemized', amount: -10 } }));
  expect(h).toEqual({ ...DEFAULT_SETTINGS, otherPretax: 300, typed: ['otherPretax'] });
  expect(parseHousehold(JSON.stringify({ otherWages: -5, typed: [] })).otherWages).toBe(0);
  expect(parseHousehold(JSON.stringify({ njDependents: 21 })).njDependents).toBe(DEFAULT_HOUSEHOLD.njDependents);
  expect(parseHousehold(JSON.stringify({ njDependents: 20 })).njDependents).toBe(20);
  expect(parseHousehold(JSON.stringify({ njDependents: 0 })).njDependents).toBe(0);
  expect(parseHousehold(JSON.stringify({ grossWages: 0 })).grossWages).toBe(0);
  expect(parseHousehold(JSON.stringify({ deduction: { kind: 'itemized' } })).deduction).toEqual({ kind: 'standard' });
  expect(parseHousehold(JSON.stringify({ deduction: { kind: 'itemized', amount: 0 } })).deduction).toEqual({ kind: 'itemized', amount: 0 });
});

test('typed amounts: commas, dollars and spaces are fine, a minus or a word is not', () => {
  expect(parseAmount('125,000')).toBe(125_000);
  expect(parseAmount(' $1 500.50 ')).toBe(1_500.5);
  expect(parseAmount('0')).toBe(0);
  expect(parseAmount('.5')).toBe(0.5);
  expect(parseAmount('12.')).toBe(12);
  expect(parseAmount('')).toBeNull();
  expect(parseAmount('-5')).toBeNull();
  expect(parseAmount('1e5')).toBeNull();
  expect(parseAmount('abc')).toBeNull();
});

test('a change shows at once, is checked and kept under accounts.taxes', () => {
  const kept: Record<string, string> = {};
  const to = { setItem: (k: string, v: string) => { kept[k] = v; } };
  saveHousehold({ grossWages: 100_000, njDependents: 1 }, to);
  expect(household.get()).toEqual({ ...DEFAULT_SETTINGS, grossWages: 100_000, njDependents: 1 });
  expect(JSON.parse(kept[HOUSEHOLD_KEY]!)).toEqual(household.get());
  saveHousehold({ njDependents: 99, deduction: { kind: 'itemized', amount: 35_000 } }, to);
  expect(household.get()).toEqual({ ...DEFAULT_SETTINGS, grossWages: 100_000, njDependents: DEFAULT_HOUSEHOLD.njDependents, deduction: { kind: 'itemized', amount: 35_000 } });
  saveHousehold(DEFAULT_SETTINGS, undefined);
  expect(household.get()).toEqual(DEFAULT_SETTINGS);
});

// made-up pay of one year (public repo: no real amounts)
const pay = (over: Partial<PayYear> = {}): PayYear => ({ year: '2026', lastPayDate: '2026-11-27', payDates: 23, readPayDate: '2026-11-27', wages: 80_000, federalTax: 9_000, socialSecurityTax: 4_960, medicareTax: 1_160, stateTax: 2_500, stateDisabilityTax: 100, familyLeaveTax: 50, stateUnemploymentTax: 120, otherTaxes: 0, taxes: {}, pretax401k: 6_000, roth401k: 3_000, otherPretax: 2_400, asOf: '2026-11-28T00:00:00.000Z', ...over });

test('no ADP pay: the stored amounts as before, the household wages = gross + other household wages', () => {
  const v = householdFor({ ...DEFAULT_SETTINGS, otherWages: 10_000 }, null);
  expect(v.adp).toBeNull();
  expect(v.source).toEqual({ grossWages: 'default', pretax401k: 'default', otherPretax: 'default' });
  expect(v.amounts).toEqual({ grossWages: 125_000, pretax401k: 0, otherPretax: 0 });
  expect(v.household).toEqual({ ...DEFAULT_HOUSEHOLD, grossWages: 135_000 });
  // the default settings give exactly the household the Taxes page counted before
  expect(householdFor(DEFAULT_SETTINGS, null).household).toEqual(DEFAULT_HOUSEHOLD);
});

test('ADP pay of the year: its numbers are the default, a typed one wins, the spouse is added', () => {
  const v = householdFor({ ...DEFAULT_SETTINGS, otherWages: 40_000 }, pay());
  expect(v.source).toEqual({ grossWages: 'adp', pretax401k: 'adp', otherPretax: 'adp' });
  expect(v.amounts).toEqual({ grossWages: 80_000, pretax401k: 6_000, otherPretax: 2_400 });
  expect(v.household.grossWages).toBe(120_000);
  expect(v.household.pretax401k).toBe(6_000);
  expect(v.household.otherPretax).toBe(2_400);
  // the owner typed his own gross wages: they win, the 401(k) and the rest stay ADP's
  const typed = { ...DEFAULT_SETTINGS, otherWages: 40_000, ...typedAmount(DEFAULT_SETTINGS, 'grossWages', 85_000) };
  const w = householdFor(typed, pay());
  expect(w.source).toEqual({ grossWages: 'typed', pretax401k: 'adp', otherPretax: 'adp' });
  expect(w.amounts.grossWages).toBe(85_000);
  expect(w.adp!.grossWages).toBe(80_000);
  expect(w.household.grossWages).toBe(125_000);
  // typed twice: one mark
  expect(typedAmount(typed, 'grossWages', 86_000).typed).toEqual(['grossWages']);
  // "use ADP": ADP's number again, the stored one back to its default
  const back = { ...typed, ...adpAmount(typed, 'grossWages') };
  expect(back.typed).toEqual([]);
  expect(back.grossWages).toBe(DEFAULT_HOUSEHOLD.grossWages);
  expect(householdFor(back, pay()).amounts.grossWages).toBe(80_000);
});

test('the tax math counts the ADP household: pre-tax 401(k) lowers the wages the brackets see', () => {
  const income = investmentIncome([]);
  const adp = investmentTax(RULES_2026, householdFor(DEFAULT_SETTINGS, pay()).household, income);
  const same = investmentTax(RULES_2026, { ...DEFAULT_HOUSEHOLD, grossWages: 80_000, pretax401k: 6_000, otherPretax: 2_400 }, income);
  expect(adp).toEqual(same);
});

test('Settings shows ADP of the Taxes page year, else the newest year of the pay', () => {
  expect(settingsYear('2025', ['2026', '2025'])).toBe('2025');
  expect(settingsYear('', ['2024', '2026', '2025'])).toBe('2026');
  expect(settingsYear('', [])).toBe('');
});

test('the children of the child tax credit: kept when a count, else the New Jersey dependents', () => {
  expect(parseHousehold(JSON.stringify({ njDependents: 3 })).children).toBe(3);
  expect(parseHousehold(JSON.stringify({ njDependents: 3, children: 1 })).children).toBe(1);
  expect(parseHousehold(JSON.stringify({ njDependents: 3, children: 0 })).children).toBe(0);
  expect(parseHousehold(JSON.stringify({ njDependents: 3, children: 1.5 })).children).toBe(3);
  expect(parseHousehold(JSON.stringify({ children: 21 })).children).toBe(DEFAULT_HOUSEHOLD.njDependents);
});

/// <reference types="bun" />
/// <reference lib="esnext" />
// The ADP Workforce pay under the scope tree: the Work leaf, its years, the lines of the pay card. Made-up amounts only
import { expect, test } from 'bun:test';
import { parseWorkforceStore, type PayYear, type WorkforceStore } from '../../shared/adp/workforce';
import { PAY_LINES, SIX, SIX_STORE, SIX_YEAR } from '../../shared/fixtures/pay-six';
import { otherStateLines, federalWages, hasPay, njWages, payFirst, payView, payYears, sumUsd, taxNamesOf } from './pay-taxes';

const year = (y: string, taxes: Record<string, number>): PayYear => ({
  year: y, lastPayDate: `${y}-11-28`, payDates: 24, readPayDate: `${y}-11-28`, wages: 1000.1, federalTax: 0, socialSecurityTax: 0, medicareTax: 0,
  stateTax: 0, stateDisabilityTax: 0, familyLeaveTax: 0, stateUnemploymentTax: 0, otherTaxes: 0, taxes, pretax401k: 100.2, roth401k: 50.3, otherPretax: 20.4, asOf: '2026-12-01T10:00:00Z',
});
const store = (years: PayYear[], w2: WorkforceStore['w2'] = []): WorkforceStore => ({ version: 1, at: '2026-12-01T10:00:00Z', years, w2 });

test('the Work leaf stands while the read has a pay year or a W-2', () => {
  expect(hasPay(null)).toBe(false);
  expect(hasPay(store([]))).toBe(false);
  expect(hasPay(store([year('2026', {})]))).toBe(true);
  expect(hasPay(store([], [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }]))).toBe(true);
});

test('the years of the pay and the W-2s, the newest first, each once', () => {
  const w2 = [{ year: '2024', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }, { year: '2025', form: 'W-2', jurisdiction: 'NJ', amount: 9, label: 'Wages', asOf: '' }];
  expect(payYears(store([year('2025', {}), year('2026', {})], w2))).toEqual(['2026', '2025', '2024']);
  expect(payYears(null)).toEqual([]);
});

test('the pay card of a year: wages like box 1 and 16, the taxes by kind, the 401(k) lines, totals from cents', () => {
  const taxes = { 'Federal Income Tax': 0.2, 'Social Security Tax': 0.2, 'Medicare Tax': 0.1, 'NJ State Income Tax': 0.3, 'NJ SUI Tax': 0.05, 'Zero Tax': 0 };
  const y = { ...year('2026', taxes), federalTax: 0.2, socialSecurityTax: 0.2, medicareTax: 0.1, stateTax: 0.3, stateUnemploymentTax: 0.05 };
  const v = payView(store([y]), '2026');
  // 1000.10 - 100.20 - 20.40 = 879.50 (box 1); 1000.10 - 100.20 = 899.90 (box 16): New Jersey taxes the other pre-tax money
  expect(v.wages).toEqual([{ key: 'wages', amount: 1000.1 }, { key: 'federalWages', amount: 879.5 }, { key: 'njWages', amount: 899.9 }]);
  // the four main taxes always, the New Jersey payroll taxes and the rest only when not zero; each with its ADP lines
  expect(v.taxes).toEqual([
    { key: 'federalTax', amount: 0.2, names: ['Federal Income Tax'], share: 23.53, lines: [{ name: 'Federal Income Tax', amount: 0.2 }], extra: null },
    { key: 'socialSecurityTax', amount: 0.2, names: ['Social Security Tax'], share: 23.53, lines: [{ name: 'Social Security Tax', amount: 0.2 }], extra: null },
    { key: 'medicareTax', amount: 0.1, names: ['Medicare Tax'], share: 11.76, lines: [{ name: 'Medicare Tax', amount: 0.1 }], extra: null },
    { key: 'stateTax', amount: 0.3, names: ['NJ State Income Tax'], share: 35.29, lines: [{ name: 'NJ State Income Tax', amount: 0.3 }], extra: null },
    { key: 'stateUnemploymentTax', amount: 0.05, names: ['NJ SUI Tax'], share: 5.88, lines: [{ name: 'NJ SUI Tax', amount: 0.05 }], extra: null },
  ]);
  // 0.2 + 0.2 + 0.1 + 0.3 + 0.05 in floats is 0.8500000000000001
  expect(v.taxTotal).toBe(0.85);
  expect(v.adpTaxTotal).toBe(0.85);
  expect(v.retirement).toEqual([{ key: 'pretax401k', amount: 100.2, share: 66.58 }, { key: 'roth401k', amount: 50.3, share: 33.42 }]);
  expect(v.retirementTotal).toBe(150.5);
  expect(sumUsd([0.1, 0.2])).toBe(0.3);
});

test('a year with no taxes keeps the four main lines at zero; an unnamed tax goes to Other taxes', () => {
  const v = payView(store([{ ...year('2026', { 'Local Tax': 1.5 }), otherTaxes: 1.5 }]), '2026');
  expect(v.taxes.map((x) => [x.key, x.amount, x.names])).toEqual([['federalTax', 0, []], ['socialSecurityTax', 0, []], ['medicareTax', 0, []], ['stateTax', 0, []], ['otherTaxes', 1.5, ['Local Tax']]]);
  expect([v.taxTotal, v.adpTaxTotal]).toEqual([1.5, 1.5]);
  // the same words as the script's columns: a disability line is SDI, not state income
  expect(taxNamesOf({ 'NJ SDI': 1, 'NJ State Income Tax': 2, 'NJ FLI': 3 }, 'stateDisabilityTax')).toEqual(['NJ SDI']);
  expect(taxNamesOf({ 'NJ SDI': 1, 'NJ State Income Tax': 2, 'NJ FLI': 3 }, 'familyLeaveTax')).toEqual(['NJ FLI']);
});

test('every ADP line of a kind with its amount, the share of the kind', () => {
  const v = payView(store([{ ...year('2026', { 'Federal Income Tax': 90, 'Federal Addl Tax': 10, 'City Wage Tax': 3, 'Local Tax': 2 }), federalTax: 100, otherTaxes: 5 }]), '2026');
  const of = (key: string) => v.taxes.find((x) => x.key === key)!;
  expect([of('federalTax').share, of('federalTax').lines]).toEqual([95.24, [{ name: 'Federal Addl Tax', amount: 10 }, { name: 'Federal Income Tax', amount: 90 }]]);
  expect([of('otherTaxes').share, of('otherTaxes').lines]).toEqual([4.76, [{ name: 'City Wage Tax', amount: 3 }, { name: 'Local Tax', amount: 2 }]]);
});

test('the additional withholding of every year', () => {
  const v = payView(SIX_STORE, '2026');
  expect(v.extra.map((x) => [x.key, x.kind, x.amount])).toEqual([['federalTax', 'estimate', 375]]);
  expect(v.periodsOk).toBe(true);
  const three = { ...SIX_STORE, years: ['2026', '2025', '2024'].map((y) => ({ ...SIX_YEAR, year: y })) };
  ['2024', '2025'].forEach((y) => expect([payView(three, y).extra.map((x) => x.kind), payView(three, y).periodsOk]).toEqual([['reading', 'reading'], null]));
});

test('federal and New Jersey wages from cents', () => {
  expect(federalWages({ wages: 0.3, pretax401k: 0.1, otherPretax: 0.1 })).toBe(0.1);
  expect(njWages({ wages: 0.3, pretax401k: 0.1 })).toBe(0.2);
});

test('a year with no statement: no lines, the W-2s of that year only', () => {
  const v = payView(store([year('2026', {})], [{ year: '2025', form: 'W-2', jurisdiction: 'Federal', amount: 10, label: 'Wages', asOf: '' }]), '2025');
  expect([v.pay, v.wages, v.taxes, v.taxTotal, v.benefits, v.w2.map((w) => w.year)]).toEqual([null, [], [], 0, [], ['2025']]);
});

const DAY = '2026-12-24';
const amounts = (period: Parameters<typeof payView>[2], today = DAY) => {
  const v = payView(PAY_LINES, '2026', period, today);
  return [v.payDates, ...v.wages.map((w) => w.amount), v.retirementTotal, v.benefitsTotal];
};

test('the pay of a period: the paychecks by pay date, YTD the year itself', () => {
  expect(amounts('1W')).toEqual([1, 3_000, 2_610, 2_700, 400, 93]);
  expect(amounts('MTD')).toEqual([2, 6_000, 5_220, 5_400, 800, 186]);
  expect(amounts('2M')).toEqual([3, 9_000, 7_830, 8_100, 1_200, 279]);
  expect(amounts('YTD')).toEqual([3, 9_000, 7_830, 8_100, 1_200, 279]);
  const m = payView(PAY_LINES, '2026', 'MTD', DAY);
  expect([m.taxTotal, m.adpTaxTotal, m.benefitsOk, m.unread, m.extra, m.w2, m.periodsOk]).toEqual([800, 800, true, null, [], [], null]);
  expect(m.retirement.map((x) => x.share)).toEqual([75, 25]);
  expect(m.benefits.map((b) => [b.name, b.amount, b.share, b.back])).toEqual([['Medical', 150, 80.65, false], ['Ts Dental', 20, 10.75, false], ['Ts Vision', 10, 5.38, false], ['Life After Tax', 6, 3.23, false]]);
  expect(m.reimbursements.map((b) => [b.name, b.amount, b.share, b.back])).toEqual([['Reimbursement', -25, null, true]]);
  const none = payView(PAY_LINES, '2026', '1W', '2026-12-31');
  expect([none.pay, none.payDates]).toEqual([null, 0]);
});

test('a reimbursement is no benefit whatever ADP calls its category; another line of money paid to you stays where it was', () => {
  const y = PAY_LINES.years[0]!;
  const line = (category: string, name: string, amount: number) => ({ category, name, pretax: false, amount });
  const view = payView({ ...PAY_LINES, years: [{ ...y, deductions: y.deductions!.filter((d) => d.name !== 'Reimbursement').concat(line('Benefits', 'REIMBURSEMENT ', 40), line('Other', 'Demo Refund', -15)) }] }, '2026');
  expect(view.reimbursements.map((b) => [b.name, b.amount, b.share])).toEqual([['REIMBURSEMENT ', 40, null]]);
  expect(view.benefits.map((b) => b.name)).toEqual(['Medical', 'Ts Dental', 'Ts Vision', 'Life After Tax', 'Demo Refund']);
  expect([view.benefitsTotal, view.benefitsOk]).toEqual([279, true]);
});

test('names not read yet: the old sum is one line in the total, the Roth of a paycheck is not known', () => {
  const y = payView(SIX_STORE, '2026');
  expect([y.notSplit, y.notSplitShare, y.benefitsTotal, y.retirementTotal, y.benefitsOk]).toEqual([600, 100, 600, 2_900, null]);
  expect(y.retirement.map((x) => x.share)).toEqual([100, 0]);
  const m = payView(SIX_STORE, '2026', 'MTD', '2026-03-31');
  expect([m.payDates, m.notSplit, m.retirementTotal, m.retirement[1]!.amount]).toEqual([2, 200, null, null]);
});

test('All sums the years up to the chosen one; a period says how many pay dates are read', () => {
  const y25 = { ...PAY_LINES.years[0]!, year: '2025', lastPayDate: '2025-12-19', readPayDate: '2025-12-19', taxes: {}, federalTax: 1_000 };
  const two: WorkforceStore = { ...PAY_LINES, years: [PAY_LINES.years[0]!, y25] };
  const all = payView(two, '2026', 'All', DAY);
  expect([all.payDates, all.pay!.wages, all.pay!.federalTax, all.retirementTotal, all.benefitsTotal, all.benefits.length, all.reimbursements.map((b) => b.amount)]).toEqual([6, 18_000, 2_200, 2_400, 558, 4, [-50]]);
  expect(payView(two, '2025', 'All', DAY).pay!.wages).toBe(9_000);
  expect(payView(two, '2026', '1Y', DAY).unread).toEqual({ read: 3, of: 6 });
  expect([payFirst(PAY_LINES, '2026'), payFirst(two, '2026'), payFirst(two, '2025'), payFirst(null, '2026')]).toEqual(['2026-01-01', '2026-01-01', null, null]);
  const read = { ...two, statements: PAY_LINES.statements!.concat(PAY_LINES.statements!.map((s) => ({ ...s, payDate: s.payDate.replace('2026', '2025') }))) };
  expect(payFirst(read, '2026')).toBe('2025-01-01');
});

test('paychecks an older script kept with a minus: the card shows them as taken and the check holds', () => {
  const minus = SIX_STORE.statements!.map((s) => ({ ...s, pretax401k: -s.pretax401k, otherPretax: -s.otherPretax, taxes: Object.fromEntries(Object.keys(s.taxes).map((n) => [n, -s.taxes[n]!])) }));
  const raw = { ...SIX_STORE, statements: minus };
  expect(payView(raw, '2026').periodsOk).toBe(false);
  const wf = parseWorkforceStore(JSON.stringify(raw));
  expect(payView(wf, '2026').periodsOk).toBe(true);
  expect(payView(wf, '2026')).toEqual(payView(SIX_STORE, '2026'));
  expect(payView(wf, '2026', '1Q', '2026-03-31')).toEqual(payView(SIX_STORE, '2026', '1Q', '2026-03-31'));
});

test('additional withholding with nothing to show is left out: nothing to compare, or every compared paycheck the same', () => {
  // every paycheck with a taxable pay of its own
  const apart = { ...SIX_STORE, statements: SIX_STORE.statements!.map((s, i) => ({ ...s, pretax401k: s.pretax401k + i * 10 })) };
  expect(payView(apart, '2026').extra).toEqual([]);
  const same = { ...SIX_STORE, statements: SIX_STORE.statements!.map((s) => ({ ...s, taxes: { ...s.taxes, 'Federal Income Tax': 500 } })) };
  expect(payView(same, '2026').extra).toEqual([]);
});

test('the income tax lines of another state: New Jersey and a line that names no state are not one', () => {
  expect(otherStateLines({ 'Federal Income Tax': 9, 'NJ State Income Tax': 5, 'NY State Income Tax': 3, 'State Income Tax': 2, 'NJ Addl State Tax': 1, 'New Jersey State Income Tax': 1, 'NJ SDI Tax': 1 })).toEqual(['NY State Income Tax']);
  expect(otherStateLines({ 'New York State Income Tax': 3, 'PA State Income Tax': 0 })).toEqual(['New York State Income Tax']);
  expect(otherStateLines({})).toEqual([]);
});

test('the additional withholding is a part of the income tax lines: no total changes with it', () => {
  const plain = payView(SIX_STORE, '2026');
  const v = payView({ ...SIX_STORE, statements: SIX.map((s) => ({ ...s, federalExtra: 50, stateExtra: 10 })) }, '2026');
  expect(v.extra.map((x) => [x.key, x.kind, x.amount])).toEqual([['federalTax', 'pdf', 300], ['stateTax', 'pdf', 60]]);
  expect([v.taxTotal, v.adpTaxTotal, v.periodsOk]).toEqual([plain.taxTotal, plain.adpTaxTotal, true]);
  expect(v.taxes.map((x) => [x.key, x.amount, x.share])).toEqual(plain.taxes.map((x) => [x.key, x.amount, x.share]));
  expect(v.taxes.filter((x) => x.extra).map((x) => [x.key, x.amount, x.extra!.amount])).toEqual([['federalTax', 4_775, 300], ['stateTax', 1_150, 60]]);
  // every PDF says $0: nothing to show; one not read: how many are
  const zero = SIX.map((s) => ({ ...s, federalExtra: 0, stateExtra: 0 }));
  expect(payView({ ...SIX_STORE, statements: zero }, '2026').extra).toEqual([]);
  expect(payView({ ...SIX_STORE, statements: zero.map((s, i) => (i ? s : { ...s, stateExtra: undefined })) }, '2026').extra.map((x) => [x.key, x.known, x.statements])).toEqual([['stateTax', 5, 6]]);
});

test("a year ADP's list starts in the middle of: no failed check, the periods start at its first pay date", () => {
  const late: WorkforceStore = { ...SIX_STORE, years: [{ ...SIX_YEAR, payDates: 2 }], statements: SIX.slice(4) };
  const v = payView(late, '2026');
  expect([v.listFrom, v.periodsOk, payFirst(late, '2026')]).toEqual(['2026-03-13', null, '2026-03-13']);
  expect([payView(SIX_STORE, '2026').listFrom, payFirst(SIX_STORE, '2026')]).toEqual([null, '2026-01-01']);
});

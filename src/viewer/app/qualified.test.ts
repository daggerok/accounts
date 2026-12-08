/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { Shelter } from '../../shared/tax';
import { QUALIFIED_FIELD, QUALIFIED_TONE_FIELD, taxTotals, paysDividend, taxTone, guessQualified, holdersOf, likelyMarks, paymentTax, paymentTaxOf, symbolTax, symbolTaxHint, symbolTaxText, taxKindText, taxSide, taxText, withQualified } from './qualified';

const say = (key: string, params?: Record<string, string | number>): string => key.replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k] ?? ''));

test('a payment always says what it is for the taxes', () => {
  const div = { pending: false, kind: 'dividend' as const };
  expect(paymentTax({ ...div, qualified: 'yes' }, null)).toBe('yes');
  expect(paymentTax({ ...div, qualified: 'no' }, null)).toBe('no');
  expect(paymentTax(div, null)).toBe('none');
  expect(paymentTax({ ...div, kind: 'interest' }, null)).toBe('interest');
  expect(paymentTax({ ...div, pending: true }, null)).toBe('pending');
  // the account decides first: a Roth pays no tax whatever Fidelity's mark says
  expect(paymentTax({ ...div, qualified: 'no' }, 'free')).toBe('free');
  expect(paymentTax({ ...div, pending: true }, 'deferred')).toBe('deferred');
  expect((['yes', 'no', 'free', 'deferred', 'pending', 'interest', 'none'] as const).map((k) => taxKindText(k, say))).toEqual(['Qualified', 'Ordinary', 'Tax-free', 'Tax-deferred', 'Pending', 'Interest', 'No data']);
});

test('a security among its holders: all payments qualified settle it, a mix is likely as the bigger part', () => {
  const mixed = { kind: 'mixed' as const, yes: 3, no: 1, held: 0 };
  const onlyNo = { kind: 'no' as const, yes: 0, no: 2, held: 0 };
  expect(symbolTax({ kind: 'yes', yes: 4, no: 0, held: 0 }, [null, 'free'])).toBe('yes');
  expect(symbolTaxText({ kind: 'yes', yes: 4, no: 0, held: 0 }, [null], say, 'no')).toBe('Qualified'); // the fact beats the estimate
  expect(symbolTaxText(mixed, [null], say)).toBe('Likely qualified');
  expect(symbolTaxText({ kind: 'mixed', yes: 1, no: 3, held: 2 }, [null], say, 'yes')).toBe('Likely ordinary');
  expect(symbolTaxText(mixed, ['free', 'free'], say)).toBe('Tax-free');
  expect(symbolTaxText(mixed, ['free', 'deferred'], say)).toBe('Tax-deferred');
  expect(symbolTaxText(mixed, [], say)).toBe('Likely qualified'); // holders not known: the history speaks
  // non-qualified although held 121 days or more: ordinary for sure
  expect(symbolTaxText({ kind: 'no', yes: 0, no: 2, held: 1 }, [null], say, 'yes')).toBe('Ordinary');
  // paid only as non-qualified: a US stock may just not have been held long enough yet
  expect(symbolTaxText(onlyNo, [null], say, 'yes')).toBe('Likely qualified');
  expect(symbolTaxText(onlyNo, [null], say, 'no')).toBe('Likely ordinary');
  expect(symbolTaxText(onlyNo, [null], say, null)).toBe('Likely ordinary');
  // never paid here: the estimate alone, or no data
  expect(symbolTaxText(undefined, [null], say, 'yes')).toBe('Likely qualified');
  expect(symbolTaxText(undefined, [null], say, 'no')).toBe('Likely ordinary');
  expect(symbolTaxText(undefined, [null], say)).toBe('No data');
  expect(symbolTaxText(undefined, ['free'], say, 'yes')).toBe('Tax-free');
  expect(symbolTaxHint('AAA', mixed, [null], say)).toContain('AAA: 3 of its 4 dividend payments are qualified by Fidelity\'s tax info and 1 non-qualified');
  expect(symbolTaxHint('AAA', { kind: 'yes', yes: 4, no: 0, held: 0 }, [null], say)).toContain('AAA: all 4 of its dividend payments are qualified');
  expect(symbolTaxHint('AAA', mixed, ['free'], say)).toContain('tax-free accounts');
  expect(symbolTaxHint('AAA', undefined, [null], say)).toContain('lists no dividend payment');
  expect(symbolTaxHint('AAA', onlyNo, [null], say, 'yes')).toContain("an estimate. Fidelity's tax info marks none of its 2 dividend payments qualified");
  expect(taxTone(symbolTax(undefined, [null], 'yes'))).toBe('qualified');
  expect(taxTone(symbolTax(onlyNo, [null], null))).toBe('ordinary');
  expect((['free', 'deferred', 'none', 'interest', 'yes', 'no'] as const).map(taxTone)).toEqual(['free', 'plain', 'plain', 'plain', 'qualified', 'ordinary']);
});

test('the estimate from what a security is', () => {
  const stock = { securityType: 'Equity', securitySubType: 'Common Stock' };
  const etf = (category: string, extra: object = {}) => ({ securityType: 'Exchange Traded', securitySubType: 'Exchange Traded Fund', fields: { morningstar_category: category }, ...extra });
  expect(guessQualified({ ...stock, sector: 'Materials', description: 'DEMO MINING INC' })).toBe('yes');
  // a depositary receipt is not guessed
  expect(guessQualified({ ...stock, description: 'DEMO SEMICONDUCTOR MFG SPON ADS EACH REP 5 ORD' })).toBeNull();
  expect(guessQualified({ ...stock, description: 'DEMO PLC SPONSORED ADR' })).toBeNull();
  expect(guessQualified({ ...stock, description: 'ADRIATIC METALS INC' })).toBe('yes'); // ADR only as a word of its own
  expect(guessQualified({ securityType: 'Others', securitySubType: 'REITS' })).toBe('no');
  expect(guessQualified({ ...stock, sector: 'Real Estate' })).toBe('no');
  // funds: plain US stocks yes; option strategies, a high yield, foreign stocks, commodities and unknown ones no
  expect(guessQualified(etf('Large Blend'))).toBe('yes');
  expect(guessQualified(etf('Mid-Cap Value'))).toBe('yes');
  expect(guessQualified(etf('Technology', { distRate: 0.6 }))).toBe('yes');
  expect(guessQualified(etf('Large Value', { distRate: 5 }))).toBe('no');
  expect(guessQualified(etf('Large Blend', { dividendAmount: 0.5, lastPrice: 50, paymentFrequency: 'Monthly' }))).toBe('no'); // 12% a year
  expect(guessQualified(etf('Derivative Income - Diversified'))).toBe('no');
  expect(guessQualified(etf('Large Blend', { description: 'DEMO S&P 500 COVERED CALL ETF' }))).toBe('no');
  expect(guessQualified(etf('Equity Hedged'))).toBe('no');
  expect(guessQualified(etf('Foreign Large Blend'))).toBe('no');
  expect(guessQualified(etf('Japan Stock'))).toBe('no');
  expect(guessQualified(etf('Commodities Focused'))).toBe('no');
  expect(guessQualified(etf('Equity Precious Metals'))).toBe('no');
  expect(guessQualified(etf(''))).toBe('no');
  expect(guessQualified({ securityType: 'Mutual Fund' })).toBeNull();
  expect(guessQualified({})).toBeNull();
});

test('every position gets the field: by its account, else by its ticker; cash is left alone', () => {
  const pos = (account: string, symbol: string, kind: Position['kind'] = 'position'): Position => ({ account, kind, symbol, description: '', dividendAmount: 0.5, fields: { a: 1 } });
  const shelters = new Map<string, Shelter | null>([['T1', null], ['R1', 'free']]);
  const ps = [pos('T1', 'AAA'), pos('R1', 'AAA'), pos('T1', 'ZZZ'), pos('T1', 'CASH', 'core'), pos('T1+R1', 'AAA'), pos('', 'ONLYR'), pos('R1', 'ONLYR')];
  const out = withQualified(ps, new Map([['AAA', { kind: 'yes' as const, yes: 2, no: 0, held: 0 }]]), shelters, say);
  expect<unknown[]>(out.map((p) => p.fields[QUALIFIED_FIELD])).toEqual(['Qualified', 'Tax-free', 'No data', undefined, 'Qualified', 'Tax-free', 'Tax-free']);
  // its colour group goes with it (ui/taxTone.ts draws it in Positions)
  expect<unknown[]>(out.map((p) => p.fields[QUALIFIED_TONE_FIELD])).toEqual(['qualified', 'free', 'plain', undefined, 'qualified', 'free', 'free']);
  expect(out[3]).toBe(ps[3]!);
  expect(ps[0]!.fields).toEqual({ a: 1 }); // the given position is not touched
  expect(holdersOf(ps, shelters).get('AAA')).toEqual([null, 'free']);
});

test('a security that pays no dividend carries no kind and no estimate, in any account', () => {
  const none = (account: string, symbol: string): Position => ({ account, kind: 'position', symbol, description: '', securityType: 'Equity', fields: {} });
  const shelters = new Map<string, Shelter | null>([['T1', null], ['R1', 'free']]);
  const ps = [none('T1', 'NODIV'), none('R1', 'NODIV'), none('T1', 'PAIDONCE'), { ...none('T1', 'PAYS'), distRate: 1.2 }];
  const out = withQualified(ps, new Map([['PAIDONCE', { kind: 'yes' as const, yes: 1, no: 0, held: 0 }]]), shelters, say);
  expect<unknown[]>(out.map((p) => p.fields[QUALIFIED_FIELD])).toEqual([undefined, undefined, 'Qualified', 'Likely qualified']);
  expect(out[0]).toBe(ps[0]!);
  expect(paysDividend({})).toBe(false);
  expect(paysDividend({ dividendAmount: 0, distRate: 0, estAnnualIncome: 0 })).toBe(false);
  expect(paysDividend({ exDate: '2026-12-01' })).toBe(true);
  expect(paysDividend({ estAnnualIncome: 3 })).toBe(true);
});

test('the side of a security on the reports: qualified when marked or likely, ordinary when likely not, else none', () => {
  expect(taxSide({ yes: 3, no: 1 } as Parameters<typeof taxSide>[0], 'no')).toBe('qualified');
  expect(taxSide({ yes: 1, no: 3 } as Parameters<typeof taxSide>[0], 'yes')).toBe('ordinary'); // the bigger part
  expect(taxSide(undefined, 'yes')).toBe('qualified');
  expect(taxSide({ yes: 0, no: 2 } as Parameters<typeof taxSide>[0], null)).toBe('ordinary');
  expect(taxSide(undefined, 'no')).toBe('ordinary');
  expect(taxSide(undefined, null)).toBeNull();
});

test('payments by tax: every kind with money, tax-free first, no data last', () => {
  const lines = [{ tax: 'no' as const, amount: 2 }, { tax: 'free' as const, amount: 1.5 }, { tax: 'yes' as const, amount: 3 }, { tax: 'free' as const, amount: 0.25 }, { tax: 'none' as const, amount: 0.1 }, { tax: 'interest' as const }];
  expect(taxTotals(lines)).toEqual([{ kind: 'free', usd: 1.75 }, { kind: 'yes', usd: 3 }, { kind: 'no', usd: 2 }, { kind: 'none', usd: 0.1 }]);
  expect(taxTotals([])).toEqual([]);
});

// F21 (owner 2026-12-03): a payment with no mark takes the mark of the last earlier marked payment of the ticker in the account
type Pay = Parameters<typeof likelyMarks>[0][number];
const pay = (id: string, date: string, o: Partial<Pay> = {}): Pay => ({ id, account: 'T1', symbol: 'AAA', date, kind: 'dividend', pending: false, ...o });

test('likely mark: the last earlier marked payment of the ticker in the same account, with its day', () => {
  const lines = [
    pay('a1', '2026-03-01', { qualified: 'no' }),
    pay('a2', '2026-06-01', { qualified: 'yes' }),
    pay('a3', '2026-09-01'),
    pay('a4', '2026-12-01'),
  ];
  const m = likelyMarks(lines);
  expect(m.get('a3')).toEqual({ tax: 'likelyYes', from: '2026-06-01' }); // the last one, not the first
  expect(m.get('a4')).toEqual({ tax: 'likelyYes', from: '2026-06-01' }); // an unmarked one in between does not count
  expect(m.has('a1') || m.has('a2')).toBe(false); // marked ones keep their mark
  expect(likelyMarks([pay('b1', '2026-03-01', { qualified: 'no' }), pay('b2', '2026-06-01')]).get('b2')).toEqual({ tax: 'likelyNo', from: '2026-03-01' });
  expect(taxText('likelyYes', say)).toBe('Likely qualified');
  expect(taxText('likelyNo', say)).toBe('Likely ordinary');
  expect(taxText('none', say)).toBe('No data');
});

test('likely mark: a mark only in another account, of another ticker, of the same day or later stays No data', () => {
  const m = likelyMarks([
    pay('other', '2026-03-01', { account: 'T2', qualified: 'yes' }),
    pay('ticker', '2026-03-01', { symbol: 'BBB', qualified: 'yes' }),
    pay('mine', '2026-06-01'),
    pay('sameDay', '2026-06-01', { qualified: 'no' }),
    pay('later', '2026-09-01', { qualified: 'yes' }),
  ]);
  expect(m.has('mine')).toBe(false);
  expect(paymentTaxOf({ kind: 'dividend', pending: false }, null, m.get('mine'))).toBe('none');
  // interest and pending lines say what they are, never likely
  const n = likelyMarks([pay('q', '2026-01-01', { qualified: 'yes' }), pay('p', '2026-02-01', { pending: true }), pay('i', '2026-02-01', { kind: 'interest' })]);
  expect([n.has('p'), n.has('i')]).toEqual([false, false]);
});

test('likely mark: a real mark read later wins; a tax-free or tax-deferred account keeps its kind', () => {
  const likely = { tax: 'likelyYes' as const, from: '2026-06-01' };
  expect(paymentTaxOf({ kind: 'dividend', pending: false }, null, likely)).toBe('likelyYes');
  expect(paymentTaxOf({ kind: 'dividend', pending: false, qualified: 'no' }, null, likely)).toBe('no'); // the mark arrived
  expect(paymentTaxOf({ kind: 'dividend', pending: false }, 'free', likely)).toBe('free'); // Roth: Tax-free, never likely
  expect(paymentTaxOf({ kind: 'dividend', pending: false }, 'deferred', likely)).toBe('deferred');
  expect(paymentTaxOf({ kind: 'dividend', pending: true }, null, likely)).toBe('pending');
  // computed from what is read: once the payment itself is marked it drops out of the likely ones
  const before = likelyMarks([pay('x1', '2026-06-01', { qualified: 'yes' }), pay('x2', '2026-09-01')]);
  const after = likelyMarks([pay('x1', '2026-06-01', { qualified: 'yes' }), pay('x2', '2026-09-01', { qualified: 'no' })]);
  expect([before.has('x2'), after.has('x2')]).toEqual([true, false]);
});

test('payments by tax: the likely parts split Undefined, zero parts are left out', () => {
  const lines = [{ tax: 'yes' as const, amount: 3 }, { tax: 'likelyYes' as const, amount: 1.25 }, { tax: 'likelyNo' as const, amount: 0.5 }, { tax: 'none' as const, amount: 0.1 }, { tax: 'likelyNo' as const, amount: 0 }];
  expect(taxTotals(lines)).toEqual([{ kind: 'yes', usd: 3 }, { kind: 'likelyYes', usd: 1.25 }, { kind: 'likelyNo', usd: 0.5 }, { kind: 'none', usd: 0.1 }]);
  expect(taxTotals([{ tax: 'likelyYes' as const, amount: 0 }, { tax: 'none' as const }])).toEqual([]);
});

test('a Paid amount takes the tone of its tax mark: tax-free green, qualified white, ordinary orange (owner 2026-12-07, answer 3.2 b)', () => {
  expect(taxTone('free')).toBe('free');
  expect(taxTone('yes')).toBe('qualified');
  expect(taxTone('likelyYes')).toBe('qualified');
  expect(taxTone('no')).toBe('ordinary');
  expect(taxTone('likelyNo')).toBe('ordinary');
  expect(taxTone('none')).toBe('plain');
});

test('a capital gain or a return of capital takes no likely mark and gives none, and says what it is (FIN6)', () => {
  const line = (id: string, date: string, kind: Pay['kind'], qualified?: 'yes' | 'no'): Pay => ({ id, account: 'T1', symbol: 'AAA', date, kind, pending: false, ...(qualified ? { qualified } : {}) });
  // made-up: a qualified dividend, a capital gain and a return of capital after it, then a dividend not marked yet
  const lines = [line('d1', '2026-12-01', 'dividend', 'yes'), line('cg', '2026-12-18', 'capgain'), line('rc', '2026-12-29', 'roc'), line('d2', '2027-01-02', 'dividend')];
  const m = likelyMarks(lines);
  expect(Array.from(m.keys())).toEqual(['d2']);
  expect(m.get('d2')).toEqual({ tax: 'likelyYes', from: '2026-12-01' });
  expect(paymentTax(lines[1]!, null)).toBe('capgain');
  expect(paymentTax(lines[2]!, null)).toBe('roc');
  // a sheltered account and Fidelity's own mark still come first
  expect(paymentTax(lines[1]!, 'free')).toBe('free');
  expect(paymentTax({ ...lines[1]!, qualified: 'no' }, null)).toBe('no');
  expect(taxKindText('capgain', (k) => k)).toBe('Capital gain');
  expect(taxKindText('roc', (k) => k)).toBe('Return of capital');
  expect(taxTotals([{ tax: 'roc', amount: 50 }, { tax: 'yes', amount: 40 }, { tax: 'capgain', amount: 120 }])).toEqual([{ kind: 'yes', usd: 40 }, { kind: 'capgain', usd: 120 }, { kind: 'roc', usd: 50 }]);
});

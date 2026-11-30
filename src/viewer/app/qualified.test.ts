/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import type { Shelter } from '../../shared/tax';
import { QUALIFIED_FIELD, paysDividend, goodTax, guessQualified, holdersOf, paymentTax, symbolTax, symbolTaxHint, symbolTaxText, taxKindText, withQualified } from './qualified';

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
  expect((['yes', 'no', 'free', 'deferred', 'pending', 'interest', 'none'] as const).map((k) => taxKindText(k, say))).toEqual(['Qualified', 'Non-qualified', 'Tax-free', 'Tax-deferred', 'Pending', 'Interest', 'No data']);
});

test('a security among its holders', () => {
  const q = { kind: 'mixed' as const, yes: 3, no: 1 };
  expect(symbolTax({ kind: 'yes', yes: 4, no: 0 }, [null, 'free'])).toBe('yes');
  expect(symbolTaxText(q, [null], say)).toBe('Qualified 3 of 4');
  expect(symbolTaxText(q, ['free', 'free'], say)).toBe('Tax-free');
  expect(symbolTaxText(q, ['free', 'deferred'], say)).toBe('Tax-deferred');
  expect(symbolTaxText(undefined, [null], say)).toBe('No data');
  expect(symbolTaxText(q, [], say)).toBe('Qualified 3 of 4'); // holders not known: the history speaks
  expect(symbolTaxHint('AAA', q, [null], say)).toContain('AAA: 3 qualified and 1 non-qualified');
  expect(symbolTaxHint('AAA', q, ['free'], say)).toContain('tax-free accounts');
  expect(symbolTaxHint('AAA', undefined, [null], say)).toContain('lists no dividend payment');
});

test('a security that never paid here: an estimate from what it is, said as one', () => {
  expect(guessQualified({ securityType: 'Equity', sector: 'Materials' })).toBe('yes');
  expect(guessQualified({ securityType: 'Equity', sector: 'Real Estate' })).toBe('no');
  expect(guessQualified({ securityType: 'Equity', industry: 'Equity Real Estate Investment Trusts (REITs)' })).toBe('no');
  expect(guessQualified({ securityType: 'Exchange Traded' })).toBeNull();
  expect(guessQualified({})).toBeNull();
  expect(symbolTaxText(undefined, [null], say, 'yes')).toBe('Likely qualified');
  expect(symbolTaxText(undefined, [null], say, 'no')).toBe('Likely non-qualified');
  // the history and the account come before the estimate
  expect(symbolTaxText({ kind: 'no', yes: 0, no: 2 }, [null], say, 'yes')).toBe('Non-qualified');
  expect(symbolTaxText(undefined, ['free'], say, 'yes')).toBe('Tax-free');
  expect(symbolTaxHint('CDE', undefined, [null], say, 'yes')).toContain('an estimate');
  expect(goodTax(symbolTax(undefined, [null], 'yes'))).toBe(true);
  expect(goodTax(symbolTax(undefined, [null], 'no'))).toBe(false);
});

test('every position gets the field: by its account, else by its ticker; cash is left alone', () => {
  const pos = (account: string, symbol: string, kind: Position['kind'] = 'position'): Position => ({ account, kind, symbol, description: '', dividendAmount: 0.5, fields: { a: 1 } });
  const shelters = new Map<string, Shelter | null>([['T1', null], ['R1', 'free']]);
  const ps = [pos('T1', 'AAA'), pos('R1', 'AAA'), pos('T1', 'ZZZ'), pos('T1', 'CASH', 'core'), pos('T1+R1', 'AAA'), pos('', 'ONLYR'), pos('R1', 'ONLYR')];
  const out = withQualified(ps, new Map([['AAA', { kind: 'yes' as const, yes: 2, no: 0 }]]), shelters, say);
  expect(out.map((p) => p.fields[QUALIFIED_FIELD])).toEqual(['Qualified', 'Tax-free', 'No data', undefined, 'Qualified', 'Tax-free', 'Tax-free']);
  expect(out[3]).toBe(ps[3]!);
  expect(ps[0]!.fields).toEqual({ a: 1 }); // the given position is not touched
  expect(holdersOf(ps, shelters).get('AAA')).toEqual([null, 'free']);
});

test('a security that pays no dividend carries no kind and no estimate, in any account', () => {
  const none = (account: string, symbol: string): Position => ({ account, kind: 'position', symbol, description: '', securityType: 'Equity', fields: {} });
  const shelters = new Map<string, Shelter | null>([['T1', null], ['R1', 'free']]);
  const ps = [none('T1', 'NODIV'), none('R1', 'NODIV'), none('T1', 'PAIDONCE'), { ...none('T1', 'PAYS'), distRate: 1.2 }];
  const out = withQualified(ps, new Map([['PAIDONCE', { kind: 'yes' as const, yes: 1, no: 0 }]]), shelters, say);
  expect(out.map((p) => p.fields[QUALIFIED_FIELD])).toEqual([undefined, undefined, 'Qualified', 'Likely qualified']);
  expect(out[0]).toBe(ps[0]!);
  expect(paysDividend({})).toBe(false);
  expect(paysDividend({ dividendAmount: 0, distRate: 0, estAnnualIncome: 0 })).toBe(false);
  expect(paysDividend({ exDate: '2026-12-01' })).toBe(true);
  expect(paysDividend({ estAnnualIncome: 3 })).toBe(true);
});

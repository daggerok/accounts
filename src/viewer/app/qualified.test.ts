/// <reference types="bun" />
import { expect, test } from 'bun:test';
import type { Position } from '../../shared/model';
import { QUALIFIED_FIELD, paymentQualified, qualifiedHint, symbolQualified, withQualified } from './qualified';

const say = (key: string, params?: Record<string, string | number>): string => key.replace(/\{(\w+)\}/g, (_, k: string) => String(params?.[k] ?? ''));

test('the words of a payment and of a security', () => {
  expect(paymentQualified('yes', say)).toBe('Qualified');
  expect(paymentQualified('no', say)).toBe('Non-qualified');
  expect(paymentQualified(undefined, say)).toBe('');
  expect(symbolQualified({ kind: 'yes', yes: 4, no: 0 }, say)).toBe('Qualified');
  expect(symbolQualified({ kind: 'no', yes: 0, no: 11 }, say)).toBe('Non-qualified');
  expect(symbolQualified({ kind: 'mixed', yes: 3, no: 1 }, say)).toBe('Qualified 3 of 4');
  expect(symbolQualified(undefined, say)).toBe('');
  expect(qualifiedHint('AAA', { kind: 'mixed', yes: 3, no: 1 }, say)).toContain('AAA: 3 qualified and 1 non-qualified');
});

test('positions get the field of their ticker, the others stay the same objects', () => {
  const pos = (symbol: string): Position => ({ account: 'T1', kind: 'position', symbol, description: '', fields: { a: 1 } });
  const ps = [pos('AAA'), pos('ZZZ')];
  const out = withQualified(ps, new Map([['AAA', { kind: 'yes' as const, yes: 2, no: 0 }]]), say);
  expect(out[0]!.fields).toEqual({ a: 1, [QUALIFIED_FIELD]: 'Qualified' });
  expect(out[1]).toBe(ps[1]!);
  expect(ps[0]!.fields).toEqual({ a: 1 }); // the given position is not touched
  expect(withQualified(ps, new Map(), say)).toBe(ps);
});

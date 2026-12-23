/// <reference types="bun" />
/// <reference lib="esnext" />
// The copy of the hub's matching, pinned by what accounts relies on (made-up rows): a change of the copy is seen here
import { expect, test } from 'bun:test';
import { securityKeys } from './security-keys';

const row = (Ticker: string, Name: string, Identifier = '') => ({ Ticker, Name, Identifier });
const keys = (...rows: Array<Record<string, string>>) => securityKeys(rows).map((k) => k.key);
const same = (...rows: Array<Record<string, string>>) => new Set(keys(...rows)).size === 1;

test('rows with one identifier are one security whatever they are called', () => {
  expect(same(row('AAAA', 'ALPHA DEMO INC', '111111118'), row('ZZZZ', 'OTHER WORDS', '111111118'))).toBe(true);
  expect(same(row('AAAA', 'ALPHA DEMO INC', '111111118'), row('AAAA', 'ALPHA DEMO INC', '222222101'))).toBe(false);
});

test('a row without an identifier joins the one with its ticker and another spelling of its name, never by the ticker alone', () => {
  expect(same(row('AAAA', 'Alpha Demo Inc', '111111118'), row('AAAA', 'ALPHA CLASS A'))).toBe(true);
  expect(same(row('AAAA', 'Alpha Demo Inc', '111111118'), row('AAAA', 'OMEGA'))).toBe(false);
  expect(same(row('AAAA', 'Alpha Demo Inc', '111111118'), row('AAAA', 'ALPHA DEMO 5% PREF'))).toBe(false);
});

test('two brands with identifiers of different kinds meet only under one spelling of the name: what app/look-through.ts adds to', () => {
  expect(same(row('AAAA', 'Alpha Demo Inc', '111111118'), row('AAAA', 'ALPHA DEMO', 'BBG000000001'))).toBe(true);
  expect(same(row('AAAA', 'Alpha Demo Inc', '111111118'), row('AAAA', 'ALPHA DEMO GROUP', 'BBG000000001'))).toBe(false);
});

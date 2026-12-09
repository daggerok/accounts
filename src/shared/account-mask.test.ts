/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { MASK, fromLegacyMask, maskTail } from './account-mask';
import { filterRows } from './typed-columns';

test('the mask is one ellipsis and the last four', () => {
  expect(MASK).toBe('…');
  expect(maskTail('X12345678')).toBe('…5678');
  expect(maskTail('123')).toBe('…123');
  expect(maskTail('')).toBe('');
});

test('the old three middle dots become the ellipsis, nothing else changes', () => {
  expect(fromLegacyMask('="Demo ···1234"')).toBe('="Demo …1234"');
  expect(fromLegacyMask('a · b')).toBe('a · b');
});

test('a filter saved with the old mask still finds the account, the new one too', () => {
  const rows = [{ account: 'Demo …1234' }, { account: 'Other …0000' }];
  const cols = [{ key: 'account', label: 'Account', text: (r: { account: string }) => r.account }];
  const find = (f: string) => filterRows(rows, cols, { account: 'string' }, { account: f }).map((r) => r.account);
  expect(find('="Demo ···1234"')).toEqual(['Demo …1234']);
  expect(find('="Demo …1234"')).toEqual(['Demo …1234']);
  expect(find('···0000')).toEqual(['Other …0000']);
  expect(find('/···000/')).toEqual(['Other …0000']);
});

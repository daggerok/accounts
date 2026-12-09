/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { uniqueKeys } from './unique-keys';

test('a repeated key gets its count, the first and single ones stay; nothing repeated = the same array', () => {
  const lines = [{ key: 'A1-AAA' }, { key: 'A1-AAA' }, { key: 'A1-p' }, { key: 'A1-AAA' }, { key: 'A1-p' }];
  expect(uniqueKeys(lines).map((l) => l.key)).toEqual(['A1-AAA', 'A1-AAA#2', 'A1-p', 'A1-AAA#3', 'A1-p#2']);
  const plain = [{ key: 'x' }, { key: 'y' }];
  expect(uniqueKeys(plain)).toBe(plain);
});

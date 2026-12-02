/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { newer, versionStep } from './version-sync';

test('versions compare part by part; dev is never newer', () => {
  expect(newer('0.1.83', '0.1.82')).toBe(true);
  expect(newer('0.1.100', '0.1.99')).toBe(true);
  expect(newer('0.2', '0.1.99')).toBe(true);
  expect(newer('0.1.82', '0.1.82')).toBe(false);
  expect(newer('dev', '0.1.82')).toBe(false);
  expect(newer('0.1.82', 'dev')).toBe(false);
});

test('a page writes its version when newest, reloads once when a newer one runs elsewhere', () => {
  expect(versionStep({ mine: '0.1.83', seen: null, reloadable: true, reloadedFor: null })).toBe('write');
  expect(versionStep({ mine: '0.1.84', seen: '0.1.83', reloadable: true, reloadedFor: null })).toBe('write');
  expect(versionStep({ mine: '0.1.83', seen: '0.1.84', reloadable: true, reloadedFor: null })).toBe('reload');
  expect(versionStep({ mine: '0.1.83', seen: '0.1.84', reloadable: false, reloadedFor: null })).toBe('none'); // a sign-in page
  expect(versionStep({ mine: '0.1.83', seen: '0.1.84', reloadable: true, reloadedFor: '0.1.84' })).toBe('none'); // already reloaded once
  expect(versionStep({ mine: '0.1.84', seen: '0.1.84', reloadable: true, reloadedFor: null })).toBe('none');
});

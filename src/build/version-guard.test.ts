/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { userscriptHeader } from '../userscript/header';
import { bodyOf, verdict, versionOf } from './version-guard';

const script = (version: string, body: string) => `${userscriptHeader(version)}${body}`;

test('versionOf and bodyOf read only the @version line', () => {
  const s = script('0.1.5', 'run();');
  expect(versionOf(s)).toBe('0.1.5');
  expect(bodyOf(s)).toBe(bodyOf(script('0.9.9', 'run();')));
  expect(bodyOf(s)).not.toBe(bodyOf(script('0.1.5', 'run2();')));
});

test('a script change without a bump fails', () => {
  const v = verdict(script('0.1.5', 'new();'), script('0.1.5', 'old();'));
  expect(v.ok).toBe(false);
  expect(v.message).toContain('not newer');
});

test('a viewer-only change (same script) passes with the same version', () => {
  expect(verdict(script('0.1.5', 'same();'), script('0.1.5', 'same();')).ok).toBe(true);
});

test('a changed script with a higher version passes', () => {
  expect(verdict(script('0.1.6', 'new();'), script('0.1.5', 'old();')).ok).toBe(true);
  expect(verdict(script('0.1.10', 'new();'), script('0.1.9', 'old();')).ok).toBe(true);
});

test('a revert that lowers the version fails', () => {
  expect(verdict(script('0.1.4', 'old();'), script('0.1.5', 'new();')).ok).toBe(false);
});

test('two PRs bumping to the same number: the second one fails against the live script of the first', () => {
  expect(verdict(script('0.1.6', 'pr2();'), script('0.1.6', 'pr1();')).ok).toBe(false);
});

/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { pageName, playsPageFade } from './page-motion';

describe('page motion', () => {
  test('the first load plays nothing', () => {
    expect(playsPageFade(null, pageName('page', 'summary', null))).toBe(false);
  });
  test('the same page drawing again plays nothing', () => {
    expect(playsPageFade('page:summary', pageName('page', 'summary', null))).toBe(false);
  });
  test('another page plays', () => {
    expect(playsPageFade('page:summary', pageName('page', 'positions', null))).toBe(true);
    expect(playsPageFade('page:summary', pageName('sitemap', 'summary', null))).toBe(true);
  });
  test('a reference copy is its own page', () => {
    expect(pageName('reference', 'summary', 'activity')).toBe('reference:activity');
  });
});

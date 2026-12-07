/// <reference types="bun" />
/// <reference types="node" />
import { describe, expect, test } from 'bun:test';
import { nextChecked, switchState } from './switch';

describe('nextChecked', () => {
  test('a click flips on and off', () => {
    expect(nextChecked(false)).toBe(true);
    expect(nextChecked(true)).toBe(false);
  });
  test('a click on mixed turns it on, whatever checked says', () => {
    expect(nextChecked(false, true)).toBe(true);
    expect(nextChecked(true, true)).toBe(true);
  });
});

describe('switchState', () => {
  test('mixed wins over checked', () => {
    expect(switchState(false)).toBe('off');
    expect(switchState(true)).toBe('on');
    expect(switchState(false, true)).toBe('mixed');
    expect(switchState(true, true)).toBe('mixed');
  });
});

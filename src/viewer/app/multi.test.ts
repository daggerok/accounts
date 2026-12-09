/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { asPicked, asSome, shownIn, shownPicked, togglePicked, toggleIn, jointOf } from './multi';

const SET = ['M', 'W', 'D'] as const;

test('a chip switches on and off, the result keeps the set order', () => {
  expect(toggleIn(['D'], 'M', SET)).toEqual(['M', 'D']);
  expect(toggleIn(['M', 'D'], 'W', SET)).toEqual(['M', 'W', 'D']);
  expect(toggleIn(['M', 'D'], 'M', SET)).toEqual(['D']);
  expect(toggleIn(['D'], 'D', SET)).toEqual([]);
});

test('none on shows every item, in the set order', () => {
  expect(shownIn(['D', 'M'], SET)).toEqual(['M', 'D']);
  expect(shownIn([], SET)).toEqual(['M', 'W', 'D']);
});

test('a saved choice is read back in the set order, junk dropped, nothing saved is every item', () => {
  expect(asSome(['D', 'x', 'M'], SET)).toEqual(['M', 'D']);
  expect(asSome([], SET)).toEqual([]);
  expect(asSome(undefined, SET)).toEqual(['M', 'W', 'D']);
});

test('the picked order: chips switch on at the end, the charts follow the clicks, none picked shows the set order', () => {
  // D, then M: D first (owner 2026-12-03: "if I clicked D and M then I will see first D and then M chart")
  expect(togglePicked(togglePicked([], 'D'), 'M')).toEqual(['D', 'M']);
  expect(togglePicked(['D', 'M'], 'W')).toEqual(['D', 'M', 'W']);
  expect(togglePicked(['D', 'M', 'W'], 'M')).toEqual(['D', 'W']);
  expect(shownPicked(['M', 'W', 'D'], SET)).toEqual(['M', 'W', 'D']);
  expect(shownPicked(['D', 'M'], SET)).toEqual(['D', 'M']);
  expect(shownPicked([], SET)).toEqual(['M', 'W', 'D']);
  // a saved list keeps its order, drops strangers and repeats
  expect(asPicked(['D', 'x', 'M', 'D'], SET)).toEqual(['D', 'M']);
  expect(asPicked(undefined, SET)).toEqual(['M', 'W', 'D']);
});

test('chips that are on next to each other join into one thumb', () => {
  const all = [true, true, true];
  expect(all.map((_, i) => jointOf(all, i))).toEqual(['start', 'mid', 'end']);
  const gap = [true, false, true];
  expect(gap.map((_, i) => jointOf(gap, i))).toEqual(['one', 'off', 'one']);
  const tail = [false, true, true];
  expect(tail.map((_, i) => jointOf(tail, i))).toEqual(['off', 'start', 'end']);
  expect([true].map((_, i) => jointOf([true], i))).toEqual(['one']);
});

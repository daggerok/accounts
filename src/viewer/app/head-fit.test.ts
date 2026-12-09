/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { chartHeadLook, fitStep, headTitle } from './head-fit';

test('the head takes the first look that fits next to the title', () => {
  // the owner's 1020 px window: a 960 px head, a 70 px ticker, all words 400 px: the words
  expect(fitStep(960, 70, [400, 300, 270, 240])).toBe(0);
  // narrower: the letters of the intervals, then the switch's other half, then both
  expect(fitStep(440, 70, [400, 300, 270, 240])).toBe(1);
  expect(fitStep(390, 70, [400, 300, 270, 240])).toBe(2);
  expect(fitStep(360, 70, [400, 300, 270, 240])).toBe(3);
  // exactly full still fits
  expect(fitStep(518, 70, [400, 300], 48)).toBe(0);
  // nothing fits: the shortest look
  expect(fitStep(200, 70, [400, 300, 270, 240])).toBe(3);
  // not measured yet: the words
  expect(fitStep(0, 70, [400, 300])).toBe(0);
  expect(fitStep(960, 70, [])).toBe(0);
  expect(fitStep(960, 70, [400, 0])).toBe(0);
});

test('the chart window shortens the intervals first, then the switch half that is not chosen, then both', () => {
  expect(chartHeadLook(0, true)).toEqual({ letters: false, shortChart: false, shortFundamentals: false });
  expect(chartHeadLook(1, true)).toEqual({ letters: true, shortChart: false, shortFundamentals: false });
  // on the charts F, on the ticker page C (Fundamentals stays readable there)
  expect(chartHeadLook(2, true)).toEqual({ letters: true, shortChart: false, shortFundamentals: true });
  expect(chartHeadLook(2, false)).toEqual({ letters: true, shortChart: true, shortFundamentals: false });
  expect(chartHeadLook(3, false)).toEqual({ letters: true, shortChart: true, shortFundamentals: true });
});

test('the title before the controls: the ticker and at most 96 px of the name; nothing on a phone, where they wrap', () => {
  expect(headTitle(960, 70, 180)).toBe(178);
  expect(headTitle(960, 70, 60)).toBe(142);
  expect(headTitle(960, 70, 0)).toBe(70);
  expect(headTitle(400, 70, 180)).toBe(0);
  expect(headTitle(560, 70, 180)).toBe(178);
  expect(headTitle(0, 70, 180)).toBe(178);
  expect(fitStep(960, 178, [400, 300, 270, 240])).toBe(0);
  expect(fitStep(600, 178, [400, 300, 270, 240])).toBe(1);
  expect(fitStep(400, 0, [400, 300, 270, 240])).toBe(1);
});

/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { centredFit, chartHeadLook, slideDx } from './head-fit';

test('the chart window shortens the intervals first, then the switch half that is not chosen, then both', () => {
  expect(chartHeadLook(0, true)).toEqual({ letters: false, shortChart: false, shortFundamentals: false });
  expect(chartHeadLook(1, true)).toEqual({ letters: true, shortChart: false, shortFundamentals: false });
  // on the charts F, on the ticker page C (Fundamentals stays readable there)
  expect(chartHeadLook(2, true)).toEqual({ letters: true, shortChart: false, shortFundamentals: true });
  expect(chartHeadLook(2, false)).toEqual({ letters: true, shortChart: true, shortFundamentals: false });
  expect(chartHeadLook(3, false)).toEqual({ letters: true, shortChart: true, shortFundamentals: true });
});

test('centredFit: equal sides, the name keeps 96 px, then the looks get shorter, at last the name gives way', () => {
  const chart = [560, 470, 400, 375];
  expect(centredFit(1182, 65, 180, chart)).toEqual({ step: 0, side: 173, end: false }); // 346 + 24 + 560 = 930
  expect(centredFit(918, 65, 180, chart)).toEqual({ step: 1, side: 173, end: false });  // 930 > 918, 840 fits
  expect(centredFit(718, 65, 180, chart)).toEqual({ step: 3, side: 65, end: false });   // 745 > 718: last look, ticker only
  expect(centredFit(718, 65, 0, chart)).toEqual({ step: 0, side: 65, end: false });     // 130 + 24 + 560 = 714
  expect(centredFit(918, 65, 60, chart)).toEqual({ step: 0, side: 137, end: false });   // a short name keeps its own width
  expect(centredFit(960, 10, 0, [400])).toEqual({ step: 0, side: 28, end: false });     // never narrower than ✕
});
test('centredFit on a phone: own line, no sides', () => {
  expect(centredFit(293, 65, 180, [378, 288, 218, 190])).toEqual({ step: 1, side: 0, end: false });
  expect(centredFit(280, 65, 180, [378, 288, 218, 190])).toEqual({ step: 2, side: 0, end: false });
  expect(centredFit(150, 65, 180, [378, 288, 218, 190])).toEqual({ step: 3, side: 0, end: false });
});
test('centredFit on a phone by the screen: own line though the head is wider than the sm one (16 px card padding)', () => {
  const looks = [378, 288, 218, 190];
  expect(centredFit(573, 65, 180, looks, 0, undefined, [], true)).toEqual({ step: 0, side: 0, end: false });
  expect(centredFit(573, 65, 180, looks).side).toBeGreaterThan(0);
});
test('centredFit with the sections strip: 208 px kept for it', () => {
  const page = [156, 156, 132, 60];
  expect(centredFit(1182, 65, 180, page, 208)).toEqual({ step: 0, side: 173, end: false });
  expect(centredFit(718, 65, 180, page, 208)).toEqual({ step: 2, side: 173, end: false }); // 734 > 718, 710 fits
  expect(centredFit(348, 65, 180, page, 208)).toEqual({ step: 2, side: 0, end: false });   // 340 fits
  expect(centredFit(293, 65, 180, page, 208)).toEqual({ step: 3, side: 0, end: false });   // 268 fits
});
test('centredFit with a group before the close button: sides grow to hold it, else it stays out', () => {
  const looks = [155, 155, 120, 58];
  const right = [313, 225, 225, 225];
  expect(centredFit(1182, 77, 120, looks, 208, 12, right)).toEqual({ step: 0, side: 353, end: true }); // 706 + 24 + 155 + 208 = 1093
  expect(centredFit(926, 77, 120, looks, 208, 12, right)).toEqual({ step: 1, side: 265, end: true });  // 530 + 24 + 155 + 208 = 917
  expect(centredFit(802, 77, 120, looks, 208, 12, right)).toEqual({ step: 0, side: 185, end: false }); // 882 and 820 do not fit; without the group 757 fits
  expect(centredFit(500, 77, 120, looks, 208, 12, right)).toEqual({ step: 0, side: 0, end: false });   // a phone
  expect(centredFit(1182, 77, 120, looks, 208, 12, [313, 0, 225, 225]).end).toBe(false);               // not measured yet
});
test('centredFit before anything is measured: look 0', () => {
  expect(centredFit(0, 65, 180, [400, 300])).toEqual({ step: 0, side: 65, end: false });
  expect(centredFit(960, 65, 180, [])).toEqual({ step: 0, side: 65, end: false });
  expect(centredFit(960, 65, 180, [400, 0])).toEqual({ step: 0, side: 65, end: false });
});
test('slideDx: from the old place to the new one, a running slide goes on from where it is', () => {
  expect(slideDx(300, 0, 180)).toBe(120);
  expect(slideDx(180, 0, 300)).toBe(-120);
  expect(slideDx(300, -50, 180)).toBe(70);
  expect(slideDx(200, 0, 200.4)).toBe(0);
});

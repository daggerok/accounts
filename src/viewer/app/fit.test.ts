/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { COLUMN_MIN, FIT_SELF_MS, columnWidth, fitApplies, fitCount, fitRestarts, fitRoom, nameRoom, phoneColumnWidth, phoneFit, roomHeight } from './fit';

test('rows grow into the room left under the card and shrink when it runs past the footer, within min and max', () => {
  expect(fitCount(5, 130, 27 * 2, 5, 20)).toBe(7); // two more pairs of movers fit into 130 px
  expect(fitCount(8, 100, 47, 8, 30)).toBe(10);
  expect(fitCount(8, 46, 47, 8, 30)).toBe(8); // less than a row: as is
  expect(fitCount(12, -10, 47, 8, 30)).toBe(11); // runs past: one row less
  expect(fitCount(9, -500, 47, 8, 30)).toBe(8); // never under the card's own count
  expect(fitCount(8, 5000, 47, 8, 12)).toBe(12); // never more rows than there are
  expect(fitCount(8, 100, 47, 8, 3)).toBe(8); // fewer rows than the minimum: the minimum stays the bound
  expect(fitCount(6, 100, 0, 5, 20)).toBe(6); // nothing measured yet
});

test('rounds start again on a change of the page, or of the cards long after a card changed its own rows', () => {
  expect(fitRestarts(true, 0)).toBe(true); // the settings slide: always
  expect(fitRestarts(false, 16)).toBe(false); // the cards moved a frame after our own change: not again
  expect(fitRestarts(false, FIT_SELF_MS + 1)).toBe(true); // new data minutes later
  expect(fitRestarts(false, Infinity)).toBe(true); // no own change yet
});

test('on a phone the Symbol column and four columns fill the box', () => {
  // 390 px screen: 16 px gutters and the 1 px borders leave 356
  expect(phoneColumnWidth(356)).toBe(69);
  expect(76 + 4 + 4 * phoneColumnWidth(356)).toBeLessThanOrEqual(356);
  expect(phoneColumnWidth(341)).toBe(65); // 375 px
  expect(phoneColumnWidth(200)).toBe(60); // never narrower
  expect(phoneColumnWidth(600)).toBe(84); // never wider
});

test('a column is as wide as the widest of its name, its longest value and a usable filter input', () => {
  expect(columnWidth({ head: 60, value: 40 })).toBe(COLUMN_MIN); // little in it: the filter input still fits
  expect(columnWidth({ head: 132.2, value: 90 })).toBe(133); // a long name
  expect(columnWidth({ head: 70, value: 118.5 })).toBe(119); // a long value
  expect(columnWidth({ head: 70, value: 90, fixed: 160 })).toBe(160); // a range bar keeps its design width
  expect(columnWidth({ head: 44.2, value: 12, min: 0 })).toBe(45); // no filter input: only the name and the value
  expect(columnWidth({ head: 70, value: 412.3 })).toBe(413); // a long text is shown whole
});

test('a name of several words takes two lines: the room is its wider line at the best cut', () => {
  const w = (text: string) => text.length * 10; // 10 px a character, spaces too
  expect(nameRoom('DRIP', w)).toBe(40); // one word: one line
  expect(nameRoom("Today's %", w)).toBe(70); // "Today's" over "%"
  expect(nameRoom('% of account', w)).toBe(70); // "% of" over "account", not "%" over "of account"
  expect(nameRoom('Non-adj. min. DRIP $', w)).toBe(110); // "Non-adj." over "min. DRIP $", the best of the three cuts
  // the sorted column: the arrow stands after the last word
  expect(nameRoom("Today's %", w, 14)).toBe(70); // "%" and the arrow are still narrower than "Today's"
  expect(nameRoom('DRIP', w, 14)).toBe(54);
});

test('a full screen chart takes the room its box measured, never less than the least, the fallback before a measure', () => {
  expect(roomHeight({ measured: 812.6, fallback: 480 })).toBe(812);
  expect(roomHeight({ measured: 120, fallback: 480 })).toBe(200);
  expect(roomHeight({ measured: 0, fallback: 480 })).toBe(480);
  expect(roomHeight({ measured: 90, fallback: 480, least: 80 })).toBe(90);
});

test('fitRoom: the room under a card does not depend on how far the page is scrolled', () => {
  expect(fitRoom({ footTop: 1146, cardBottom: 1120, scrolled: 0, gutter: 0 })).toBe(26);
  expect(fitRoom({ footTop: 1146, cardBottom: 620, scrolled: 500, gutter: 0 })).toBe(26); // the same card, page scrolled 500 px
  expect(fitRoom({ footTop: 1146, cardBottom: 1525, scrolled: 0, gutter: 0 })).toBeLessThan(0); // under the fold
  expect(fitRoom({ footTop: 1146, cardBottom: 1127, scrolled: 398, gutter: 0 })).toBeLessThan(0); // under the fold, scrolled into view
  expect(fitRoom({ footTop: 1146, cardBottom: 1120, scrolled: -30, gutter: 24 })).toBe(2); // an overscroll bounce counts as the top
});

test('fitApplies: only a card that starts on the first screen is fitted to the footer', () => {
  expect(fitApplies({ footTop: 1146, cardTop: 656, scrolled: 0 })).toBe(true);
  expect(fitApplies({ footTop: 1146, cardTop: 156, scrolled: 500 })).toBe(true); // the same card, page scrolled
  expect(fitApplies({ footTop: 1146, cardTop: 1208, scrolled: 0 })).toBe(false); // starts under the fold
  expect(fitApplies({ footTop: 1146, cardTop: 810, scrolled: 398 })).toBe(false); // the same card scrolled into view
});

test('a phone column holds its widest value, its longest word and the icon before it, and is never narrower than the plain one', () => {
  expect(phoneFit({ plain: 61 })).toBe(61); // nothing measured
  expect(phoneFit({ plain: 61, value: 18 })).toBe(61); // an empty column: only the cell padding
  expect(phoneFit({ plain: 61, value: 60 })).toBe(61); // +0.50% fits as it is
  expect(phoneFit({ plain: 61, value: 18 + 98 })).toBe(83); // 98 px at 14 px are 77 at 11, and 6 of padding
  expect(phoneFit({ plain: 61, word: 90 })).toBe(83); // 90 px at 12 px are 75 at 10, 6 of padding and 2 to spare
  expect(phoneFit({ plain: 61, word: 90, icon: 22 })).toBe(105);
  expect(phoneFit({ plain: 61, value: 18 + 140, word: 90 })).toBe(116); // the widest of them
});

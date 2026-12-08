/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import type { Sweep, SweepChip } from '../../shared/price-candles';
import { lines, sweepSell, NOTICE_LINES } from '../../shared/notice-words';
import { notices } from './data';
import { ownNoticeLog } from './notice-logs';
import { SWEEP_SEEN_KEY, announceSweeps, newSells, readSeen } from './sweep-notice';
import type { SweepLine } from './sweeps-view';

// made-up symbols; only what newSells reads: the symbol and its chips with their candle starts
const sweep = (chip: SweepChip, start: string): Sweep => ({ chip, tf: chip === 'ATH' ? 'ATH' : (chip[1] as 'W'), side: 'high', level: 10, extreme: 11, close: 9, start, end: start, partial: false });
const line = (symbol: string, ...list: Sweep[]): SweepLine => ({ symbol, list } as unknown as SweepLine);
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };

test('only PWH, PMH and ATH, once per symbol, chip and candle', () => {
  const sell = [line('AAAA', sweep('ATH', '2026-11-01'), sweep('PQH', '2026-07-01'), sweep('PWH', '2026-11-30')), line('BBBB', sweep('PYH', '2025-01-01'))];
  const first = newSells(sell, [], '2026-12-07');
  expect(first.items).toEqual([{ symbol: 'AAAA', chips: 'ATH PWH' }]); // PQH and PYH are not told
  expect(first.seen).toEqual(['AAAA|ATH|2026-11-01', 'AAAA|PWH|2026-11-30']);
  expect(newSells(sell, first.seen, '2026-12-07').items).toEqual([]);
  // the next week swept the week high again: a new candle, told again; the ATH of the same month is not
  const next = newSells([line('AAAA', sweep('ATH', '2026-11-01'), sweep('PWH', '2026-12-07'))], first.seen, '2026-12-14');
  expect(next.items).toEqual([{ symbol: 'AAAA', chips: 'PWH' }]);
  // keys of candles over 400 days old are dropped
  expect(newSells([], ['OLD|PWH|2025-01-06', 'NEW|PWH|2026-11-30'], '2026-12-07').seen).toEqual(['NEW|PWH|2026-11-30']);
});

test('the notice: into the map always, a popup only with the switch on; the keys kept under the app prefix', () => {
  const storage = memory();
  notices.set([]);
  announceSweeps([line('CCCC', sweep('PMH', '2026-11-01'))], '2026-12-07', false, storage, 1000);
  expect(notices.get()).toEqual([]);
  const logged = Object.values(ownNoticeLog.get()).filter((n) => n.words?.[0]?.key === 'Take profit candidates: closed back below a swept high');
  expect(logged.length).toBe(1);
  expect(logged[0]!.site).toBe('fidelity');
  expect(SWEEP_SEEN_KEY.startsWith('accounts.')).toBe(true);
  expect(readSeen(storage)).toEqual(['CCCC|PMH|2026-11-01']);
  // the same again: nothing; a new one with the switch on: a popup
  announceSweeps([line('CCCC', sweep('PMH', '2026-11-01'))], '2026-12-07', true, storage, 2000);
  expect(notices.get()).toEqual([]);
  announceSweeps([line('DDDD', sweep('PWH', '2026-11-30'))], '2026-12-07', true, storage, 3000);
  expect(notices.get().length).toBe(1);
  expect(lines(notices.get()[0]!.words ?? [])).toEqual(['Take profit candidates: closed back below a swept high', 'DDDD: PWH']);
  notices.set([]);
});

test('the words: one symbol a line, the rest counted on the last line within the notice size', () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((s) => ({ symbol: s, chips: 'PWH' }));
  const w = sweepSell(items);
  expect(w.length).toBe(NOTICE_LINES);
  expect(lines(w).slice(-2)).toEqual(['D: PWH', 'and 3 more']);
  expect(lines(sweepSell(items.slice(0, 5))).length).toBe(6);
});

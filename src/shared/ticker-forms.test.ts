/// <reference types="bun" />
import { expect, test } from 'bun:test';
import { stocksTicker, tvSymbol } from './ticker-forms';

test('tvSymbol: the US listing of the watchlist table, else a class share with a dot', () => {
  expect(tvSymbol('BRKB')).toBe('NYSE:BRK.B');
  expect(tvSymbol('BRK/B')).toBe('NYSE:BRK.B');
  expect(tvSymbol('BRK-B')).toBe('NYSE:BRK.B');
  expect(tvSymbol('brk.b')).toBe('NYSE:BRK.B');
  expect(tvSymbol('BF-B')).toBe('BF.B');
  expect(tvSymbol('TTE')).toBe('NYSE:TTE');
  expect(tvSymbol('PTC')).toBe('NASDAQ:PTC');
  expect(tvSymbol(' AAPL ')).toBe('AAPL');
});

test('stocksTicker: the Stocks spelling, a class share with a dash and no exchange; a trailing * dropped', () => {
  expect(stocksTicker('BRKB')).toBe('BRK-B');
  expect(stocksTicker('BRK/B')).toBe('BRK-B');
  expect(stocksTicker('BRK.B')).toBe('BRK-B');
  expect(stocksTicker('TTE')).toBe('TTE');
  expect(stocksTicker('NYSE:TTE')).toBe('TTE');
  expect(stocksTicker('KO')).toBe('KO');
  expect(stocksTicker('FXAIX*')).toBe('FXAIX');
  expect(stocksTicker('  ')).toBe('');
});

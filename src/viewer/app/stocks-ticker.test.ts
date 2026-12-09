/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { readStocksMessage } from './stocks-ticker';

test('a stocks:ticker message gives the ticker in upper case and the tidied name', () => {
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: 'bx', name: ' Made  Up\nInc. ' })).toEqual({ ticker: 'BX', name: 'Made Up Inc.' });
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: 'BRK-B' })).toEqual({ ticker: 'BRK-B', name: '' });
});

test('another type, a missing ticker or a text that is no symbol is ignored', () => {
  expect(readStocksMessage({ type: 'other', ticker: 'BX' })).toBeNull();
  expect(readStocksMessage({ source: 'stocks-embed', ticker: 'BX', state: 'ready' })).toBeNull();
  expect(readStocksMessage({ type: 'stocks:ticker' })).toBeNull();
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: 5 })).toBeNull();
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: '' })).toBeNull();
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: '<img src=x>' })).toBeNull();
  expect(readStocksMessage({ type: 'stocks:ticker', ticker: 'WAYTOOLONGTICKER' })).toBeNull();
  expect(readStocksMessage(null)).toBeNull();
  expect(readStocksMessage('stocks:ticker')).toBeNull();
});

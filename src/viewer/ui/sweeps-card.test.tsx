/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// The Sweeps card of the Summary and its ⤢ table: made-up tickers and prices
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import type { Account, Dataset, Position } from '../../shared/model';
import type { Candle, SymbolCandles } from '../../shared/price-candles';

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1243/' });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.fetch = (async () => new Response('', { status: 404 })) as unknown as typeof fetch;
});
afterAll(() => GlobalRegistrator.unregister());

// the week before [11-16: 40 .. 50], the last closed week P, this week [11-30]; on Friday 2026-12-04 P is the previous week
const entry = (P: Candle): SymbolCandles => ({ asOf: '2026-12-04', close: 50, since: '2012-05-18', D: [null, ['2026-12-03', 49, 49, 49], ['2026-12-04', 50, 50, 50]], W: [['2026-11-16', 40, 50, 45], P, ['2026-11-30', 48, 50, 50]], M: [null, null, ['2026-12-01', 48, 50, 50]], Q: [null, null, null], Y: [null, null, null], ath: [null, [60, '2026-01-05']], source: 'stocks' });

test('Sweeps: Take profit then Buy the dip with the chips, the strongest first, the frame kept when empty; ⤢ the table', async () => {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { SweepsCard } = await import('./SweepsCard');
  const { CANDLES, setCandleClock } = await import('../app/price-candles');
  const { lang } = await import('../app/i18n');
  setCandleClock(() => Date.UTC(2026, 11, 4, 18));
  const asked = ['BOTH', 'DIPP', 'NNNN'];
  // DIPP dipped to 39 under 40 and closed back at 44; BOTH went to 38 and to 51, closed at 45 inside: both sides swept
  CANDLES.store.set({ bySource: { stocks: { DIPP: entry(['2026-11-23', 39, 46, 44]), BOTH: entry(['2026-11-23', 38, 51, 45]) }, etfs: {} }, loadedAt: Date.now(), failed: [], brands: [], asked });
  const acct = (n: string): Account => ({ number: n, name: 'Demo', group: 'G', balance: 1000, asOf: '' });
  const pos = (account: string, symbol: string, quantity: number): Position => ({ account, kind: 'position', symbol, description: `${symbol} DEMO`, quantity, lastPrice: 47, currentValue: quantity * 47, totalGl: 1, costBasisTotal: quantity * 46, fields: {} });
  const ps = [pos('Z0000001', 'DIPP', 1), pos('Z0000001', 'BOTH', 2), pos('Z0000002', 'BOTH', 3), pos('Z0000001', 'NNNN', 1)];
  const ds: Dataset = { version: 1, builtAt: '2026-12-04T15:00:00Z', asOf: null, warnings: [], accounts: [acct('Z0000001'), acct('Z0000002')], positions: ps };
  document.body.innerHTML = '<div id="root"></div>';
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<SweepsCard ds={ds} ps={ps} />));
  const list = (name: string) => document.querySelector(`[data-sweeps-list="${name}"]`)!;
  expect(document.querySelector('[data-card="sweeps"] h2')!.textContent).toBe('Sweeps');
  expect(list('sell').textContent).toBe('Take profitBOTH PWH');
  expect(list('buy').textContent).toBe('Buy the dipBOTH PWL, DIPP PWL');

  // the ⤢ table (drawn on its own: the window's open animation is not for happy-dom): both parts, one line a symbol over
  // the accounts, the level and the candle close of the strongest chip
  expect(document.querySelector('[data-card="sweeps"] [data-expand]')).not.toBeNull();
  const { SweepsTable } = await import('./SweepsTable');
  const { sweepLists } = await import('../app/sweeps-view');
  const { withCandles, candleToday } = await import('../app/price-candles');
  const big = document.createElement('div');
  document.body.appendChild(big);
  const bigRoot = createRoot(big);
  await act(async () => bigRoot.render(<SweepsTable lists={sweepLists(withCandles(ps, CANDLES.store.get()), candleToday())} />));
  const rows = (part: string) => Array.from(document.querySelectorAll(`[data-sweeps-table] [data-sweeps-part="${part}"] tr`)).slice(1).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => td.textContent));
  expect(rows('sell')).toEqual([['BOTH BOTH DEMO', 'PWH', '$50.00', '$45.00', '$47.00--', '-6.00%', '5', '$235.00', '+$2.00+0.87%']]);
  expect(rows('buy').map((r) => r[0])).toEqual(['BOTH BOTH DEMO', 'DIPP DIPP DEMO']);
  expect(rows('buy')[1]!.slice(1, 6)).toEqual(['PWL', '$40.00', '$44.00', '$47.00--', '+17.50%']);

  // nothing swept: the headings stay with their words, in Russian too
  await act(async () => {
    CANDLES.store.set({ bySource: { stocks: { DIPP: entry(['2026-11-23', 41, 46, 44]) }, etfs: {} }, loadedAt: Date.now() + 1, failed: [], brands: [], asked });
    lang.set('ru');
  });
  expect(document.querySelector('[data-card="sweeps"] h2')!.textContent).toBe('Снятия уровней');
  expect(list('sell').textContent).toBe('Зафиксировать прибыльНет снятого максимума с закрытием обратно под ним');
  expect(list('buy').textContent).toBe('Купить просадкуНет снятого минимума с закрытием обратно над ним');
  await act(async () => { lang.set('en'); root.unmount(); bigRoot.unmount(); });
  setCandleClock(null);
});

/// <reference lib="esnext" />
import { useEffect, useMemo } from 'react';
import type { Dataset } from '../../shared/model';
import { heldSymbols } from '../app/feeds';
import { CANDLES, candleToday, withCandles } from '../app/price-candles';
import { announceSweeps } from '../app/sweep-notice';
import { sweepLists } from '../app/sweeps-view';
import { useFeed } from './useFeed';
import { useFeedless } from './useFeedless';
import { usePref } from './useStore';

/**
 * The take profit notice over every held position (app/sweep-notice.ts), on any page: with its switch on the candles are
 * read whatever is on screen; off, it still records into the notifications map whenever the candles are there (the
 * Sweeps card or a candle column read them)
 */
export function useSweepNotice(ds: Dataset | null): void {
  const on = usePref('sweepNotices');
  const positions = ds?.positions;
  const held = useMemo(() => heldSymbols(positions ?? []), [positions]);
  const state = useFeed(CANDLES, on && held.length > 0, held);
  const today = candleToday();
  const own = ds?.candles;
  useFeedless(held, null, state);
  useEffect(() => {
    if (!positions || !state) return;
    announceSweeps(sweepLists(withCandles(positions, state, own), today).sell, today, on);
  }, [positions, state, own, today, on]);
}

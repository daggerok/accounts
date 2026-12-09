/// <reference lib="esnext" />
import { useEffect } from 'react';
import { feedless, type FeedState } from '../app/feeds';
import { handFeedless } from '../app/data';

/**
 * Hands the script the held stocks and ETFs no published feed has, as soon as a loaded feed (the ranges, the candles)
 * tells (app/feeds.ts feedless): the script then reads their price history from Fidelity too, so their range and candle
 * columns are filled from the sheet the next time (owner 2026-12-08)
 */
export function useFeedless(held: string[], ranges: FeedState<unknown> | null, candles: FeedState<unknown> | null): void {
  useEffect(() => { handFeedless(feedless(held, [ranges, candles])); }, [held, ranges, candles]);
}

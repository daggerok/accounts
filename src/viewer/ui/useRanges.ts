/// <reference lib="esnext" />
import { useEffect } from 'react';
import { RANGES_RETRY_MS, ensureRanges, ranges, type RangesState } from '../app/price-ranges';
import { useStore } from './useStore';

/**
 * The price ranges of the held symbols (app/price-ranges.ts) while `active`: Positions is open and a range column is
 * shown, sorted by or filtered. Not active, no request at all. Active, the cache comes first, then a load when one is
 * due, looked at again every 10 minutes while the page stays open
 */
export function useRanges(active: boolean, symbols: string[]): RangesState | null {
  const state = useStore(ranges);
  const key = symbols.join(',');
  useEffect(() => {
    if (!active) return undefined;
    const list = key ? key.split(',') : [];
    const check = () => { void ensureRanges(list); };
    check();
    const timer = setInterval(check, RANGES_RETRY_MS);
    return () => clearInterval(timer);
  }, [active, key]);
  return state;
}

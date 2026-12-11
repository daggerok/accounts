/// <reference lib="esnext" />
import { useEffect } from 'react';
import { FEED_RETRY_MS } from '../app/feeds';
import type { Store } from '../../shared/store';
import { useStore } from './useStore';

/**
 * A published feed of the held symbols (app/feeds.ts: the price ranges, the candles) while `active`: something on screen
 * shows its data (a column shown, sorted by or filtered, the Sweeps card, the notice). Not active, no request at all.
 * Active, the cache comes first, then a load when one is due, looked at again every 10 minutes while the page stays open
 */
export function useFeed<S>(feed: { store: Store<S | null>; ensure: (symbols: string[]) => Promise<void> }, active: boolean, symbols: string[]): S | null {
  const state = useStore(feed.store);
  const key = symbols.join(',');
  useEffect(() => {
    if (!active) return undefined;
    const list = key ? key.split(',') : [];
    const check = () => { void feed.ensure(list); };
    check();
    const timer = setInterval(check, FEED_RETRY_MS);
    return () => clearInterval(timer);
  }, [feed, active, key]);
  return state;
}

/// <reference lib="esnext" />
import { useEffect } from 'react';
import { FEED_RETRY_MS } from '../app/feeds';
import type { Store } from '../../shared/store';
import { useStore } from './useStore';

/**
 * A published feed of the held symbols (app/feeds.ts: the price ranges, the candles) while `active`: something on screen
 * shows its data (a column shown, sorted by or filtered, the Sweeps card, the notice). Not active, no request at all.
 * Active, the cache comes first, then a load when one is due, looked at again every 10 minutes while the page stays open
 * (`every` ms instead), and with `onReturn` also when the tab is shown again, the timer then asking nothing while it is hidden (app/compounders-feed.ts: 5 minutes and on return)
 */
export function useFeed<S>(feed: { store: Store<S | null>; ensure: (symbols: string[]) => Promise<void> }, active: boolean, symbols: string[], every: number = FEED_RETRY_MS, onReturn = false): S | null {
  const state = useStore(feed.store);
  const key = symbols.join(',');
  useEffect(() => {
    if (!active) return undefined;
    const list = key ? key.split(',') : [];
    const check = () => { void feed.ensure(list); };
    check();
    const timer = setInterval(() => { if (!onReturn || document.visibilityState === 'visible') check(); }, every);
    const shown = () => { if (document.visibilityState === 'visible') check(); };
    if (onReturn) document.addEventListener('visibilitychange', shown);
    return () => { clearInterval(timer); if (onReturn) document.removeEventListener('visibilitychange', shown); };
  }, [feed, active, key, every, onReturn]);
  return state;
}

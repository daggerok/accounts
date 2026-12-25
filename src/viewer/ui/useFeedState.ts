/// <reference lib="esnext" />
import { useEffect } from 'react';
import type { UniverseFeed } from '../app/rating-feed';
import { FEED_RETRY_MS } from '../app/feeds';
import { useStore } from './useStore';

/** the live state of a universe (the rating, the quality screener): the cache first, then a load when one is due, looked at again every 10 minutes while the page is open; `on` false asks for nothing */
export function useFeedState<S>(feed: UniverseFeed<S>, on = true): S | null {
  const state = useStore(feed.store);
  useEffect(() => {
    if (!on) return undefined;
    const check = () => { void feed.ensure(); };
    check();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') check(); }, FEED_RETRY_MS);
    return () => clearInterval(timer);
  }, [feed, on]);
  return state;
}

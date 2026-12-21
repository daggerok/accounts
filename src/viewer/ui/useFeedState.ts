/// <reference lib="esnext" />
import { useEffect } from 'react';
import type { RatingFeed, RatingState } from '../app/rating-feed';
import { FEED_RETRY_MS } from '../app/feeds';
import { useStore } from './useStore';

/** the live state of the rating universe: the cache first, then a load when one is due, looked at again every 10 minutes while the page is open */
export function useFeedState(feed: RatingFeed): RatingState | null {
  const state = useStore(feed.store);
  useEffect(() => {
    const check = () => { void feed.ensure(); };
    check();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') check(); }, FEED_RETRY_MS);
    return () => clearInterval(timer);
  }, [feed]);
  return state;
}

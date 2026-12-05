/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useRef } from 'react';
import { prefs, setPrefs, type MainTab } from '../app/prefs';
import { hashToWrite, isNoticesHash, tabOfHash } from '../app/route';
import { noticesShown } from '../app/notices-page';

/**
 * Keeps the address and the saved page (`prefs.tab`) in step (app/route.ts): on load a page in the address wins over the
 * saved one, and the address is put right in place; a page chosen later (a tab, the logo, the merge switch) adds a step
 * to the history, so Back and Forward walk the pages; an address typed or walked to opens its page. The saved page is
 * the wanted one: the address says it even while the page waits for its data
 */
export function useRoute(tab: MainTab): void {
  const first = useRef(true);
  // before the first paint, so the saved page never flashes before the one in the address
  useLayoutEffect(() => {
    const named = tabOfHash(location.hash);
    if (named && named !== prefs.get().tab) setPrefs({ tab: named });
    // an address that names no page keeps the page shown and is written over in place
    const onWalk = () => {
      const t = tabOfHash(location.hash);
      if (t) { if (t !== prefs.get().tab) setPrefs({ tab: t }); return; }
      if (isNoticesHash(location.hash)) return; // the notifications map keeps its address (app/notices-page.ts)
      const next = hashToWrite(location.hash, prefs.get().tab);
      if (next !== null) history.replaceState(history.state, '', `${location.pathname}${location.search}${next}`);
    };
    window.addEventListener('popstate', onWalk);
    window.addEventListener('hashchange', onWalk);
    return () => { window.removeEventListener('popstate', onWalk); window.removeEventListener('hashchange', onWalk); };
  }, []);
  useEffect(() => {
    // the store, not `tab`: on load the page of the address was saved a moment ago, after this draw began
    const next = hashToWrite(location.hash, prefs.get().tab);
    const wasFirst = first.current;
    first.current = false;
    // the notifications map opened by its address stays on load; a page chosen later leaves it
    if (next === null || (wasFirst && isNoticesHash(location.hash))) return;
    // the path and the query stay (Pages serves the app under /accounts/)
    const url = `${location.pathname}${location.search}${next}`;
    if (wasFirst) history.replaceState(history.state, '', url); else history.pushState(null, '', url);
    noticesShown.set(false);
  }, [tab]);
}

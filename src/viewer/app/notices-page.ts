/// <reference lib="esnext" />
// The notifications map at #notices (owner 2026-12-05: "create a little audit page for them as a map", "thnk where and how
// we can check them"): opened from ⚙️ Settings next to the 🔔 switch or by its address, drawn in place of the page, which
// stays the saved one (prefs.tab); ✕, a tab or Back leave it
import { prefs } from './prefs';
import { NOTICES_HASH, REFERENCE_HASH, isNoticesHash } from './route';
import { createStore } from '../../shared/store';

const hashNow = (): string => { try { return location.hash; } catch { return ''; } };
/** the map is on screen */
export const noticesShown = createStore<boolean>(isNoticesHash(hashNow()));

// the path and the query stay (Pages serves the app under /accounts/)
const go = (hash: string): void => { history.pushState(null, '', `${location.pathname}${location.search}#${hash}`); };

/** open the map: its address is one step of the history, so Back leaves it */
export function openNotices(): void {
  if (!isNoticesHash(location.hash)) go(NOTICES_HASH);
  noticesShown.set(true);
}

/** leave the map for the saved page */
export function closeNotices(): void {
  if (isNoticesHash(location.hash)) go(REFERENCE_HASH[prefs.get().tab]);
  noticesShown.set(false);
}

/** the address walked to (Back, Forward, typed): the map shows exactly while it says #notices */
export const followNoticesHash = (): void => noticesShown.set(isNoticesHash(location.hash));

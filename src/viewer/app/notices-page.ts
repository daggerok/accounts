/// <reference lib="esnext" />
// The notifications map at #notices (owner 2026-12-05: "create a little audit page for them as a map", "thnk where and how
// we can check them"): opened from ⚙️ Settings next to the 🔔 switch, from the site map or by its address, drawn in place
// of the page, which stays the saved one (prefs.tab); ✕, a tab or Back leave it. It is one view of the address
// (app/route.ts `routeView`), so ui/useRoute.ts writes its address as one step of the history like the site map
import { routeView } from './route';

/** open the map: its address is one step of the history, so Back leaves it */
export const openNotices = (): void => routeView.set({ kind: 'notices' });

/** leave the map for the saved page */
export const closeNotices = (): void => routeView.set({ kind: 'page' });

/// <reference lib="esnext" />
import { DEFAULT_PREFS, prefs, setPrefs, type Prefs } from '../app/prefs';
import { appliedScreens, clearedView, comboDef, takeBefore, viewOf, type Screen, type ScreenBefore, type ScreenOp } from '../app/screens';
import { animate } from './animate';

// Screens applied to Positions, one road for the 🔍 panel (its rows, chips and switch) and the guide of the quality filters: the
// screens as the list shows them (drafts included, several joined by the operator, app/screens.ts comboDef); what it turns on is
// recorded, so Clear Filters undoes only that; a screen applied over another adds to it.
// `smooth` false: no morph of the page (ui/animate.ts), for the clicks under the open panel, which must not wait for it.
// `older`: the record of before to keep, for an edit of a selected screen, which Positions no longer matches when it runs again
export const shownScreens = (p = prefs.get()) => appliedScreens(p.screensOwn, p.screenDrafts, p, p.screenShared, p.screenPick, p.screenOp);
const put = (patch: Partial<Prefs>, smooth: boolean): void => { if (smooth) animate(() => setPrefs(patch)); else setPrefs(patch); };
export function runScreens(screens: readonly Screen[], op: ScreenOp, { smooth = true, older }: { smooth?: boolean; older?: ScreenBefore } = {}): void {
  const now = prefs.get();
  const def = comboDef(op, screens, now.screenDrafts);
  const before = takeBefore(def, now, older ?? (shownScreens(now) ? now.screenBefore : null));
  put({ ...viewOf(def, now.hidden, now.sort), screenBefore: before, screenPick: screens.map((x) => x.id), screenOp: op }, smooth);
}
export const clearScreen = (smooth = true): void => put(clearedView(prefs.get(), DEFAULT_PREFS), smooth);

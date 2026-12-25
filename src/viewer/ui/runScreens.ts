/// <reference lib="esnext" />
import { DEFAULT_PREFS, prefs, setPrefs } from '../app/prefs';
import { appliedScreens, clearedView, comboDef, takeBefore, viewOf, type Screen, type ScreenOp } from '../app/screens';
import { animate } from './animate';

// Screens applied to Positions, one road for the 🔍 panel (▶, the pills, the switch) and the guide of the quality filters: the screens
// as the list shows them (drafts included, several joined by the operator, app/screens.ts comboDef); what it turns on is
// recorded, so Clear Filters undoes only that; a screen applied over another adds to it
export const shownScreens = (p = prefs.get()) => appliedScreens(p.screensOwn, p.screenDrafts, p, p.screenShared, p.screenPick, p.screenOp);
export function runScreens(screens: readonly Screen[], op: ScreenOp): void {
  const now = prefs.get();
  const def = comboDef(op, screens, now.screenDrafts);
  const before = takeBefore(def, now, shownScreens(now) ? now.screenBefore : null);
  animate(() => setPrefs({ ...viewOf(def, now.hidden, now.sort), screenBefore: before, screenPick: screens.map((x) => x.id), screenOp: op }));
}
export const clearScreen = (): void => { animate(() => setPrefs(clearedView(prefs.get(), DEFAULT_PREFS))); };

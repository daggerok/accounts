/// <reference lib="esnext" />
import { createStore } from '../../shared/store';

/**
 * Which gutters carry the scrollbars of the tables (app/gutter-bars.ts), chosen in ⚙️ Settings (owner 2026-12-02: "must
 * be also configured in settings, by default we may want to have only right bottom, but if we need we can change, or
 * disable all scrolls at all"): right and bottom by default, left and top on demand, none = no bars, the wheel and the
 * finger still scroll. Kept in this browser as the sides joined by commas ("" = none)
 */
export type GutterSide = 'right' | 'bottom' | 'left' | 'top';
export const GUTTER_SIDES: readonly GutterSide[] = ['right', 'bottom', 'left', 'top'];
export const DEFAULT_SIDES: readonly GutterSide[] = ['right', 'bottom'];
export const SIDES_KEY = 'accounts.scrollbars';

/** the stored text back to sides: nothing stored = the default, "" = none, unknown words dropped, the order fixed */
export function parseSides(raw: string | null | undefined): GutterSide[] {
  if (raw === null || raw === undefined) return [...DEFAULT_SIDES];
  const words = raw.split(',');
  return GUTTER_SIDES.filter((s) => words.indexOf(s) >= 0);
}
/** a side switched on or off, the order kept */
export const toggleSide = (sides: readonly GutterSide[], side: GutterSide): GutterSide[] =>
  GUTTER_SIDES.filter((s) => (s === side ? sides.indexOf(s) < 0 : sides.indexOf(s) >= 0));

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (): GutterSide[] => { try { return parseSides(storage()?.getItem(SIDES_KEY)); } catch { return [...DEFAULT_SIDES]; } };
export const gutterSides = createStore<GutterSide[]>(read());
export function saveSides(sides: GutterSide[], to: Pick<Storage, 'setItem'> | undefined = storage()): void {
  gutterSides.set(sides);
  try { to?.setItem(SIDES_KEY, sides.join(',')); } catch { /* private window */ }
}

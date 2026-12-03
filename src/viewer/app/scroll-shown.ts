/// <reference lib="esnext" />
import { createStore } from '../../shared/store';

/**
 * How long the scrollbars stay after a scroll stops, chosen in ⚙️ Settings on the line of the gutters (owner 2026-12-03:
 * "add in settings time configuration how many seconds it will be visible after moving", "right after a [the sides] in
 * the same line"): a few fixed choices, 3 s by default (owner 2026-12-02: "3 seconds after stopped"). It holds for every
 * scrollbar of the app: the page's, the tables' in the gutters (ui/GutterScrollbars.tsx) and every other box
 * (ui/scrollbars.ts). Kept in this browser as the number of seconds
 */
export const SHOWN_SECONDS: readonly number[] = [1, 2, 3, 5, 10];
export const DEFAULT_SHOWN = 3;
export const SHOWN_KEY = 'accounts.scrollbarSeconds';

/** the stored text back to seconds: nothing stored or a value not offered = the default */
export function parseShown(raw: string | null | undefined): number {
  const n = Number(raw);
  return raw && SHOWN_SECONDS.indexOf(n) >= 0 ? n : DEFAULT_SHOWN;
}

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (): number => { try { return parseShown(storage()?.getItem(SHOWN_KEY)); } catch { return DEFAULT_SHOWN; } };
export const scrollShown = createStore<number>(read());
/** the time in milliseconds, read at each scroll, so a new choice holds at once */
export const shownMs = (): number => scrollShown.get() * 1000;
export function saveShown(seconds: number, to: Pick<Storage, 'setItem'> | undefined = storage()): void {
  const s = parseShown(String(seconds));
  scrollShown.set(s);
  try { to?.setItem(SHOWN_KEY, String(s)); } catch { /* private window */ }
}

/// <reference lib="esnext" />
// Keyboard rules of the viewer, apart from the screens that use them (rules/reusable-components.md): the focus kept
// inside a ⤢ window, the arrow keys of the main tabs, the keys that press or move a chip

/**
 * Tab inside a modal window (Zoom): where the focus goes among its `count` focusable controls when Tab (`back` = Shift+Tab)
 * is pressed on control `current` (-1 = the focus is outside the window). A number = move there and stop the browser's
 * own step; null = let the browser step to the next control, which is inside the window anyway
 */
export function trapIndex(count: number, current: number, back: boolean): number | null {
  if (count <= 0) return null;
  if (current < 0) return back ? count - 1 : 0;
  if (back && current === 0) return count - 1;
  if (!back && current === count - 1) return 0;
  return null;
}

/** a mouse or a trackpad is the main pointer (not a touch screen): only there a window may put the cursor into its search field at once, a phone would pop its keyboard up */
export const finePointer = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: fine)').matches;

/** where the focus goes when a window opens: the element of `selector` inside `root` on a fine pointer, else (or when there is none) `fallback` */
export function openingFocus<T extends HTMLElement>(root: ParentNode | null, selector: string | undefined, fine: boolean, fallback: T | null): HTMLElement | null {
  const wanted = fine && selector ? root?.querySelector<HTMLElement>(selector) : null;
  return wanted ?? fallback;
}

/** the arrow keys of a row of tabs (WAI-ARIA tabs): Left and Right step and wrap around, Home and End jump; null = not ours */
export function rovingIndex(count: number, current: number, key: string): number | null {
  if (count <= 0) return null;
  if (key === 'ArrowRight') return (current + 1) % count;
  if (key === 'ArrowLeft') return (current - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/**
 * The arrow keys of a row of radio pills (WAI-ARIA radio group): like `rovingIndex`, but pills that are off (`enabled[i]`
 * false) are stepped over, Home and End land on the first and the last one that is on; null = not ours, or none is on
 */
export function rovingEnabled(enabled: readonly boolean[], current: number, key: string): number | null {
  const to = rovingIndex(enabled.length, current, key);
  if (to === null) return null;
  const n = enabled.length;
  const step = key === 'ArrowLeft' || key === 'End' ? -1 : 1;
  for (let k = 0; k < n; k++) {
    const i = (((to + step * k) % n) + n) % n;
    if (enabled[i]) return i;
  }
  return null;
}

/**
 * A chip drawn as role="button" (the accounts strip) is pressed by Enter or Space like a real button, but only when the
 * key comes to the chip itself (`self`): Enter or Space on the checkbox inside it bubbles up and must not fold the strip
 */
export const chipActivates = (key: string, self: boolean): boolean => self && (key === 'Enter' || key === ' ');

/**
 * Alt+Left or Alt+Right on a chip of the accounts strip (`alone`: Alt with no other modifier) moves it one place, the
 * keyboard path of its drag: -1 left, 1 right, null = not ours. Plain arrows stay the page's, and like Enter and Space
 * only a key that comes to the chip itself counts, not one of its checkbox
 */
export function chipStep(key: string, alone: boolean, self: boolean): -1 | 1 | null {
  if (!self || !alone) return null;
  return key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : null;
}

/**
 * The focus ring shows only while the keys walk the page (owner 2026-11-28: after ⤢ and Esc "I see this selection box",
 * "I don't want to keep it"; 2026-12-02: "I dont want to see these kind of leftovers selections", "not to select any icons
 * logos or emojis after a click"): Tab, or an arrow that steps along tabs or menu items, turns it on; a press of a mouse,
 * a pen or a finger turns it off. Everything else (Esc, Enter, Space, typing) keeps what was, so ⤢ clicked and closed
 * with Esc gives the focus back to ⤢ without a ring, while a window opened with Tab and Enter shows it. trackKeys marks
 * <html data-keys> and index.css draws the rings only under it
 */
export const KEYS_ATTR = 'data-keys';
const STEP_ROLES = ['tab', 'menuitem', 'option', 'radio'];
const STEP_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
export type Press = { pointer: true } | { key: string; role: string | null };
export function keysAfter(was: boolean, press: Press): boolean {
  if ('pointer' in press) return false;
  if (press.key === 'Tab') return true;
  if (STEP_KEYS.indexOf(press.key) >= 0 && press.role !== null && STEP_ROLES.indexOf(press.role) >= 0) return true;
  return was;
}
/** watch the presses on the page and keep <html data-keys> in step (keysAfter); returns what stops the watch */
export function trackKeys(doc: Document): () => void {
  let on = doc.documentElement.hasAttribute(KEYS_ATTR);
  const set = (next: boolean): void => { if (next !== on) { on = next; doc.documentElement.toggleAttribute(KEYS_ATTR, on); } };
  const down = (): void => set(keysAfter(on, { pointer: true }));
  const key = (e: KeyboardEvent): void => set(keysAfter(on, { key: e.key, role: e.target instanceof Element ? e.target.getAttribute('role') : null }));
  doc.addEventListener('pointerdown', down, true);
  doc.addEventListener('keydown', key, true);
  return () => { doc.removeEventListener('pointerdown', down, true); doc.removeEventListener('keydown', key, true); };
}

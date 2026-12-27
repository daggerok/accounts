/// <reference lib="esnext" />
// The phone's Positions page gives the table the whole screen once its rows are scrolled (owner 2026-11-27, after
// Fidelity's own app): the navbar folds away and the tabs panel is squashed into one thin line cut in pieces. This
// says when. (Summary needs none of it: its whole page scrolls and pushes the navbar and the tabs up, ui/App.tsx)
const SQUASH_AFTER = 60;
const SQUASH_TOP = 4;

/**
 * How far the rows could still scroll with everything above them folded: `full` their height, `view` their box now, `gain`
 * what the fold gives that box. A list that would hardly scroll then is never folded: the browser would pull it back to
 * its top, the top opens everything, and the page would jump between the two (owner 2026-12-27, the head folds too)
 */
export const roomAfterFold = ({ full, view, gain }: { full: number; view: number; gain: number }): number => full - view - gain;

/** what a scroll of the rows asks for: 'squash' on a move down past the first row, 'open' back at the top, else nothing;
 *  `room`: roomAfterFold, asked only when the rows would squash */
export function squashAsk(top: number, before: number, room: () => number = () => Infinity): 'squash' | 'open' | null {
  if (top <= SQUASH_TOP) return 'open';
  return top > before && top > SQUASH_AFTER && room() > SQUASH_AFTER ? 'squash' : null;
}

/**
 * Squashed or not. `asked` is the last ask of the Positions rows; `held` is the owner's tap on the lit piece, which
 * opens everything until the rows move down again. Only a phone with the settings shut is ever squashed
 */
export const squashed = (s: { phone: boolean; settings: boolean; asked: boolean; held: boolean }): boolean => s.phone && !s.settings && s.asked && !s.held;

/**
 * The pages of a phone whose table scrolls in its own box under the navbar and the tabs, as on a desktop, so its head
 * stays on top (review UX3, 2026-12-08): Positions, and the Activity tables of Fidelity and the ADP 401k. On the other
 * pages of a phone the whole page scrolls (`flow`, ui/App.tsx); there the Activity head stuck to a box that never
 * scrolled and went away with the first screen
 */
export const OWN_SCROLL_PAGES: readonly string[] = ['positions', 'closed', 'activity', 'adpActivity'];

/** the whole page scrolls: a phone with data on a page that has no table scrolling by itself */
export const pageFlows = (phone: boolean, open: string | null, have: boolean): boolean => phone && have && OWN_SCROLL_PAGES.indexOf(open ?? '') < 0;

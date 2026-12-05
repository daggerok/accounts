/// <reference lib="esnext" />
// Every site opens at its start page first (owner 2026-12-05: "so we must always go to root first", "it will forward us
// on login if no token or its expired", "and after login ok we can go where we need", "we must do that for workforce as
// well", "for fidelity we must open https://digital.fidelity.com/ftgw/digital/portfolio/summary"): the site itself sends
// to its sign-in when the session is missing or expired, the saved login passes it, and only then the script moves the
// tab to the page it reads. A deep address on an expired session had ended on mykplan's "You have successfully logged off"
/** a tab the script or the viewer opened this long ago still counts as just opened (time for a sign-in on the way) */
export const ENTRY_FRESH_MS = 10 * 60 * 1000;
/** the name of the Fidelity tab the viewer opens and reuses (data.ts openFidelity) */
export const FIDELITY_TAB_NAME = 'accounts-sync';
/** when the tab was last on Positions (its sessionStorage): Summary after that is the owner's own visit and stays */
export const REACHED_POSITIONS = 'accounts.reachedPositionsAt';
/** the viewer's message before it opens a site tab: the script notes the time (the same mark as its own openings) */
export const OPENED_MESSAGE = 'accounts:opened';

/**
 * Fidelity: a tab opened at Summary (the start page) by the script or the viewer a moment ago goes on to Positions once
 * it is signed in, unless it has been on Positions since that opening
 */
export const toPositions = (s: { onPositions: boolean; reachedAt: number; openedAt: number; now: number }): boolean =>
  !s.onPositions && s.now - s.openedAt >= 0 && s.now - s.openedAt < ENTRY_FRESH_MS && !(s.reachedAt >= s.openedAt);

/** mykplan's start page that stayed (signed in, not on its way to the sign-in) goes to the 401k home after this */
export const MYKPLAN_ROOT_SETTLE_MS = 5000;
export const isMykplanRoot = (pathname: string): boolean => pathname === '/' || pathname === '';

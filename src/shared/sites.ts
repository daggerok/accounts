// Facts about the two sites that both the viewer and the userscript need. Framework free, imports nothing: `shared`
// sits under both roles (layers.test.ts)
/** Fidelity's start page: the site sends to its sign-in when needed, the script goes on after it (userscript/entry.ts) */
export const SUMMARY_URL = 'https://digital.fidelity.com/ftgw/digital/portfolio/summary';
// the site's start page, where every mykplan tab opens (userscript/entry.ts; owner 2026-12-05: "if I would use just
// https://mykplan.adp.com/ url and then after login problem should disappear"): it sends to the sign-in when the
// session is missing or expired; matched by itself, so a start page that stays signed in moves on to the 401k home
export const MYKPLAN_ROOT = 'https://mykplan.adp.com/';
/** the name of the Fidelity tab the viewer opens and reuses (data.ts openFidelity) */
export const FIDELITY_TAB_NAME = 'accounts-sync';
/** the viewer's message before it opens a site tab: the script notes the time (the same mark as its own openings) */
export const OPENED_MESSAGE = 'accounts:opened';

/** Fidelity: one new sign-in flow per 30 minutes */
export const ATTEMPT_GAP_MS = 30 * 60 * 1000;
/** the ADP 401k sign-in (APPID=401K): one per 10 minutes (owner 2026-12-05) */
export const ADP_ATTEMPT_GAP_MS = 10 * 60 * 1000;
/** the gap between two automatic sign-ins of a site */
export const attemptGap = (site: 'fidelity' | 'adp'): number => (site === 'adp' ? ADP_ATTEMPT_GAP_MS : ATTEMPT_GAP_MS);

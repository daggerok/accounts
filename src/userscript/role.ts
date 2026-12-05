/// <reference lib="esnext" />
// Which role the script plays on a page, by its address (main.ts runs the role at the bottom), and which site's tab
// that page counts as: every page of a site that the script may have opened beats that site's mark (main.ts beatTab),
// so a viewer reload or a signed-in mykplan page never opens a second tab of a site while one is alive
import { isAdpSignin, isLoginPage } from './signin';
import { isAdpTimeout } from './adp-sync';
import { isMykplanRoot } from './entry';
import { isWorkforceLogout } from './workforce-sync';

export type Role = 'adpTimeout' | 'mykplanRoot' | 'mykplan' | 'workforceLogout' | 'workforce' | 'adpSignin' | 'workforceSignin' | 'sorry' | 'fidelityLogin' | 'portfolio' | 'viewer' | 'none';

/** ADP's maintenance page (owner 2026-12-05: mykplan sent its tab to https://sorry.adp.com/) */
export const SORRY_HOST = 'sorry.adp.com';

export function roleOf(host: string, pathname: string, search: string): Role {
  if (host === SORRY_HOST) return 'sorry';
  if (host === 'mykplan.adp.com' && isAdpTimeout(pathname)) return 'adpTimeout';
  if (host === 'mykplan.adp.com' && isMykplanRoot(pathname)) return 'mykplanRoot';
  if (host === 'mykplan.adp.com') return 'mykplan';
  if (host === 'workforcenow.adp.com' && isWorkforceLogout(pathname)) return 'workforceLogout';
  if (host === 'workforcenow.adp.com') return 'workforce';
  if (host === 'online.adp.com' && isAdpSignin(pathname, search)) return 'adpSignin';
  // ADP's sign-in of another product: the only other one the script opens is Workforce (APPID=WFNPortal), so it counts
  // as the Workforce tab. The saved 401k login is never typed there (mykplan-adp review 2026-11-22). Until 0.1.100 this
  // page fell through to the viewer role and beat nothing: every signed-in mykplan page that loaded 5 minutes later
  // opened one more Workforce tab (owner 2026-12-05: three "Sign in | WF..." tabs)
  if (host === 'online.adp.com' && /^\/signin\//.test(pathname)) return 'workforceSignin';
  if (host === 'digital.fidelity.com' && isLoginPage(pathname)) return 'fidelityLogin';
  if (host === 'digital.fidelity.com') return 'portfolio';
  // any other page of ADP or Fidelity: no role at all, never the viewer's bridge
  if (/(^|\.)(adp|fidelity)\.com$/i.test(host)) return 'none';
  return 'viewer';
}

/** the site whose tab mark a role beats, or null (the maintenance page beats the site its Refresh link names: main.ts onSorry) */
export type TabSite = 'fidelity' | 'adp' | 'workforce';
export function tabSiteOf(role: Role): TabSite | null {
  if (role === 'adpTimeout' || role === 'mykplanRoot' || role === 'mykplan' || role === 'adpSignin') return 'adp';
  if (role === 'workforceLogout' || role === 'workforce' || role === 'workforceSignin') return 'workforce';
  if (role === 'fidelityLogin' || role === 'portfolio') return 'fidelity';
  return null;
}

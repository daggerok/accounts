/// <reference lib="esnext" />
// The logins of the script, set up here (owner 2026-11-30: "setup everything inside our viewer and not spread
// different settings/configs in between different sites"). A login is handed over to the script once and kept only in
// its Tampermonkey storage; this page keeps nothing of it, not even in memory after Save. The script answers with the
// state of each: saved or not, the user name masked, auto login on or off, refused or not (userscript viewer-bridge.ts postLogins)
import { createStore } from '../../shared/store';
import { postToScript, readScriptMessage, type LoginSite, type LoginState, type LoginsState } from '../../shared/bridge';

export const logins = createStore<LoginsState>({});

/** how long a Save waits for the script's answer before it no longer counts as confirmed */
export const SAVE_ANSWER_MS = 10_000;
/**
 * The Saves the script confirmed: a site saved from here less than SAVE_ANSWER_MS ago that the answer shows as saved.
 * A Save of the same values again counts too (owner 2026-11-30: the sections "wasnt collapsed after I entered" a login
 * that was already saved: the fold waited for not saved -> saved)
 */
export function confirmedSaves(pending: Partial<Record<LoginSite, number>>, state: Partial<Record<LoginSite, LoginState>>, now: number): LoginSite[] {
  return (['fidelity', 'adp'] as const).filter((s) => pending[s] !== undefined && now - pending[s]! < SAVE_ANSWER_MS && state[s]?.saved === true);
}
const pending: Partial<Record<LoginSite, number>> = {};
/** the last Save the script confirmed, for ⚙️ Settings to fold that site's section */
export const loginConfirmed = createStore<{ site: LoginSite; at: number } | null>(null);

if (typeof window !== 'undefined') {
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin) return;
    const m = readScriptMessage(e.data);
    if (m?.type !== 'accounts:logins') return;
    const l = m.payload;
    logins.set(l);
    const now = Date.now();
    confirmedSaves(pending, l, now).forEach((site) => { delete pending[site]; loginConfirmed.set({ site, at: now }); });
  });
}

export function saveLogin(site: LoginSite, user: string, pass: string): void {
  pending[site] = Date.now();
  postToScript({ type: 'accounts:login-set', site, user, pass });
}
export const forgetLogin = (site: LoginSite): void => { postToScript({ type: 'accounts:login-forget', site }); };
export const setLoginAuto = (site: LoginSite, on: boolean): void => { postToScript({ type: 'accounts:login-auto', site, on }); };

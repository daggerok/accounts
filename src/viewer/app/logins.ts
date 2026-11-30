/// <reference lib="esnext" />
// The logins of the script, set up here (owner 2026-11-30: "setup everything inside our viewer and not spread
// different settings/configs in between different sites"). A login is handed over to the script once and kept only in
// its Tampermonkey storage; this page keeps nothing of it, not even in memory after Save. The script answers with the
// state of each: saved or not, the user name masked, auto login on or off, refused or not (userscript main.ts postLogins)
import { createStore } from '../../shared/store';

export type LoginSite = 'fidelity' | 'adp';
export interface LoginState { saved: boolean; user: string | null; auto: boolean; refused: boolean }
export const logins = createStore<Partial<Record<LoginSite, LoginState>>>({});

/** the state the script posted, checked; anything else is ignored */
export function parseLogins(json: unknown): Partial<Record<LoginSite, LoginState>> | null {
  try {
    const raw = (typeof json === 'string' ? JSON.parse(json) : json) as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') return null;
    const out: Partial<Record<LoginSite, LoginState>> = {};
    (['fidelity', 'adp'] as const).forEach((s) => {
      const v = raw[s] as Partial<LoginState> | undefined;
      if (v && typeof v === 'object') out[s] = { saved: v.saved === true, user: typeof v.user === 'string' ? v.user : null, auto: v.auto !== false, refused: v.refused === true };
    });
    return out;
  } catch {
    return null;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'accounts:logins') return;
    const l = parseLogins(e.data.json);
    if (l) logins.set(l);
  });
}

export function saveLogin(site: LoginSite, user: string, pass: string): void {
  window.postMessage({ type: 'accounts:login-set', site, user, pass }, location.origin);
}
export const forgetLogin = (site: LoginSite): void => { window.postMessage({ type: 'accounts:login-forget', site }, location.origin); };
export const setLoginAuto = (site: LoginSite, on: boolean): void => { window.postMessage({ type: 'accounts:login-auto', site, on }, location.origin); };

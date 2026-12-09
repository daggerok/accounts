import { useState } from 'react';
import { t } from '../app/i18n';
import { forgetLogin, logins, saveLogin, setLoginAuto } from '../app/logins';
import type { LoginSite } from '../../shared/bridge';
import { Switch } from './Switch';
import { useStore } from './useStore';

// The saved login of one site, in that site's own ⚙️ Settings section (owner 2026-11-30: "section Fidelity and section
// ADP"; set up here, never on the sites). The fields are cleared at Save: the login goes to the script's Tampermonkey
// storage and this page keeps nothing
const USER_LABEL: Record<LoginSite, string> = { fidelity: 'Fidelity username', adp: 'ADP user ID' };

// one line (owner 2026-11-30: "onliner with both inputs and the open button"): user, password, Save, Forget and the
// button that opens the site; the state above it, the explanation under it
export function LoginForm({ site, userscript, open, openLabel }: { site: LoginSite; userscript: string | null; open: () => void; openLabel: string }) {
  const state = useStore(logins)[site];
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const disabled = !userscript;
  const save = () => {
    if (!user.trim() || !pass) return;
    saveLogin(site, user.trim(), pass);
    setUser('');
    setPass('');
  };
  return (
    <div className="flex flex-col gap-2" data-login-row={site}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <b>{t('Saved login')}</b>
        <span className="text-xs text-slate-500 dark:text-slate-400" data-login-state>
          {disabled ? t('needs the script installed first') : !state ? '—' : state.refused ? t('the saved password was refused: save the new one') : state.saved ? t('saved: {user}', { user: state.user ?? '' }) : t('not saved: you log in yourself')}
        </span>
      </div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input className="tap-text h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-900" type="text" autoComplete="off" spellCheck={false}
          placeholder={t(USER_LABEL[site])} aria-label={t(USER_LABEL[site])} value={user} disabled={disabled} onChange={(e) => setUser(e.target.value)} />
        <input className="tap-text h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-900" type="password" autoComplete="new-password"
          placeholder={t('password')} aria-label={t('password')} value={pass} disabled={disabled} onChange={(e) => setPass(e.target.value)} />
        <button type="submit" className="btn sm primary" disabled={disabled || !user.trim() || !pass}>{t('Save')}</button>
        <button type="button" className="btn sm" disabled={disabled || !state?.saved} onClick={() => forgetLogin(site)}>{t('Forget')}</button>
        <button type="button" className="btn sm" onClick={open}>{openLabel}</button>
      </form>
      {/* an on/off setting is a switch, not a checkbox (owner 2026-12-05): the whole line switches */}
      <Switch checked={state?.auto ?? true} disabled={disabled || !state} onChange={(on) => setLoginAuto(site, on)}
        className="self-start text-xs text-slate-600 dark:text-slate-300" trackClassName={state?.auto ?? true ? 'text-[var(--brand)]' : ''}>
        {t('log in by itself whenever the sign-in page opens')}
      </Switch>
      <span className="text-xs text-slate-500 dark:text-slate-400">{t('Optional. Each login is handed to the script once and kept only in its Tampermonkey storage on this computer (never here, in the repo or in Sheets); Tampermonkey itself can read it, and a backup of script storage includes it. The script logs in by itself when the site asks, at most once in 30 minutes on Fidelity and once in 10 minutes on ADP, never again after a refused password; a one-time code you type yourself.')}</span>
    </div>
  );
}

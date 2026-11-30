import { useState } from 'react';
import { t } from '../app/i18n';
import { forgetLogin, logins, saveLogin, setLoginAuto, type LoginSite } from '../app/logins';
import { useStore } from './useStore';

// The saved logins of the script, one row a site (owner 2026-11-30: everything is set up here, nothing on the sites).
// The fields are cleared at Save: the login goes to the script's Tampermonkey storage and this page keeps nothing
const SITES: Array<{ site: LoginSite; name: string; userLabel: string }> = [
  { site: 'fidelity', name: 'Fidelity', userLabel: 'Fidelity username' },
  { site: 'adp', name: 'ADP 401k (mykplan)', userLabel: 'ADP user ID' },
];

function LoginRow({ site, name, userLabel, disabled }: { site: LoginSite; name: string; userLabel: string; disabled: boolean }) {
  const state = useStore(logins)[site];
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const save = () => {
    if (!user.trim() || !pass) return;
    saveLogin(site, user.trim(), pass);
    setUser('');
    setPass('');
  };
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700" data-login-row={site}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <b>{name}</b>
        <span className="text-xs text-slate-500 dark:text-slate-400" data-login-state>
          {!state ? '—' : state.refused ? t('the saved password was refused: save the new one') : state.saved ? t('saved: {user}', { user: state.user ?? '' }) : t('not saved: you log in yourself')}
        </span>
      </div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input className="tap-text h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-900" type="text" autoComplete="off" spellCheck={false}
          placeholder={t(userLabel)} aria-label={t(userLabel)} value={user} disabled={disabled} onChange={(e) => setUser(e.target.value)} />
        <input className="tap-text h-8 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-900" type="password" autoComplete="new-password"
          placeholder={t('password')} aria-label={t('password')} value={pass} disabled={disabled} onChange={(e) => setPass(e.target.value)} />
        <button type="submit" className="btn sm primary" disabled={disabled || !user.trim() || !pass}>{t('Save')}</button>
        <button type="button" className="btn sm" disabled={disabled || !state?.saved} onClick={() => forgetLogin(site)}>{t('Forget')}</button>
      </form>
      <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
        <input type="checkbox" checked={state?.auto ?? true} disabled={disabled || !state} onChange={(e) => setLoginAuto(site, e.target.checked)} />
        {t('log in by itself whenever the sign-in page opens')}
      </label>
    </div>
  );
}

export function Logins({ userscript }: { userscript: string | null }) {
  return (
    <div className="flex flex-col gap-3" data-logins>
      <span className="text-xs text-slate-500 dark:text-slate-400">{t('Optional. Each login is handed to the script once and kept only in its Tampermonkey storage on this computer (never here, in the repo or in Sheets); Tampermonkey itself can read it, and a backup of script storage includes it. The script logs in by itself when the site asks, at most once in 30 minutes, never again after a refused password; a one-time code you type yourself.')}</span>
      {SITES.map((s) => <LoginRow key={s.site} {...s} disabled={!userscript} />)}
    </div>
  );
}

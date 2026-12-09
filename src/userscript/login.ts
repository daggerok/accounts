/// <reference lib="esnext" />
// The sign-in page of Fidelity or of the ADP 401k (roles fidelityLogin and adpSignin): the saved login of that site is
// typed when it is allowed
import { mountBadge } from './badge';
import { audited } from './audit';
import { SCOPE_ADP, SCOPE_FIDELITY } from '../shared/action-log';
import { COMMAND_KEY, freshCommand } from './command';
import { gmDelete, gmGet, gmSet } from './gm';
import { attemptGap } from '../shared/sites';
import { codeAsked, loginNotForm, loginRefused, loginTooSoon } from '../shared/notice-words';
import { fieldsShown, holdsClaim, inFlow, mayType, refusalShown, passwordRefused, planSignin, pressTyped, retryAt, signinStep, surfaceNow, type Login } from './signin';
import { VERSION, RESUME_KEY, SURFACED_KEY, panelHooks, followPanel, type Site, KEYS, RESUME_MAX_AGE_MS, loginId, PAGE_ID, beatAdpTab, beatFidelityTab, report, time, loginHooks, announceNotice } from './common';


// the login page renders its form a little after load: wait until a field shows before judging it
const fieldsReady = (): boolean => fieldsShown(document);

// the sign-in page of Fidelity or of the ADP 401k: the saved login of that site is typed when it is allowed
export function onLogin(site: Site = 'fidelity'): void {
  const k = KEYS[site];
  const name = site === 'adp' ? 'ADP' : 'Fidelity';
  // the gap between two automatic sign-ins: 30 minutes on Fidelity, 10 on ADP (owner 2026-12-05, signin.ts attemptGap)
  const gap = attemptGap(site);
  const gapMinutes = Math.round(gap / 60_000);
  const badge = audited(mountBadge(VERSION, () => {}, loginHooks(site), site === 'adp' ? 'adp' : 'fidelity', panelHooks()), () => `${name} sign-in`, site === 'adp' ? SCOPE_ADP : SCOPE_FIDELITY);
  followPanel(badge);
  badge.status('log in (or save the login under 🔑): reading starts after the login');
  if (site === 'adp') beatAdpTab(); else beatFidelityTab();
  // a sync asked while logged out: continue on Positions after this login
  if (site === 'fidelity' && freshCommand(gmGet<string | null>(COMMAND_KEY, null), Date.now())) {
    gmSet(RESUME_KEY, { at: Date.now() });
    gmDelete(COMMAND_KEY);
  }
  const login = gmGet<Login | null>(k.login, null);
  const resume = gmGet<{ at: number } | null>(k.resume, null);
  const wanted = gmGet<boolean>(k.auto, true) || (!!resume && Date.now() - resume.at < RESUME_MAX_AGE_MS);
  if (!login || !wanted) return;
  if (gmGet<number>(k.refused, 0)) { badge.status('!the saved password was refused: log in yourself and save the new one under 🔑'); return; }
  const first = { flowAt: gmGet<number>(k.flowAt, 0), passAt: gmGet<number>(k.passAt, 0) };
  const refused = (now: number) => {
    gmSet(k.refused, now);
    announceNotice('warning', loginRefused(name), site);
    badge.status('!the saved password was refused: log in yourself and save the new one in ⚙️ of the viewer');
  };
  // ADP answers a wrong password on the same page (no reload): its error is looked for for 20 s after Sign in; a page
  // that goes on (to mykplan) ends the watch
  const watchRefusal = () => {
    let n = 0;
    const w = setInterval(() => {
      if (refusalShown(document)) { clearInterval(w); refused(Date.now()); } else if (++n >= 20) clearInterval(w);
    }, 1000);
  };
  // a hidden tab draws no form: come to the front when the saved login would be typed now (signin.ts surfaceNow)
  const marks0 = { flowAt: gmGet<number>(k.flowAt, 0), passAt: gmGet<number>(k.passAt, 0) };
  if (surfaceNow(document.hidden, planSignin(marks0, Date.now(), gap))) {
    gmSet(SURFACED_KEY, { at: Date.now(), site });
    badge.status('signing in with the saved login: this tab came to the front, the viewer comes back after it');
    try { window.focus(); } catch { /* no window.focus grant: the owner opens the tab */ }
  }
  let tries = 0;
  let checkedRefusal = false;
  // the password typed on this page, and Sign in pressed: only the press counts for the gap (signin.ts pressTyped)
  let typed = false;
  let sentDone = false;
  let typedTicks = 0;
  const sent = (marks: { flowAt: number; passAt: number }) => {
    if (sentDone) return;
    sentDone = true;
    const at = Date.now();
    if (at - marks.flowAt >= 2 * 60 * 1000) gmSet(k.flowAt, at); // one-page form: the password step starts the flow
    gmSet(k.passAt, at);
    gmSet(k.misses, gmGet<number>(k.misses, 0) + 1); // unconfirmed until a signed-in page (loginWorked)
    // Fidelity: after the login read the positions and end on the Summary (onPortfolio)
    if (site === 'fidelity') gmSet(RESUME_KEY, { at });
    badge.status('logging in with the saved login…');
    watchRefusal();
  };
  let toldNotLogin = false; // the not-a-login-form notice once a page, not each second
  // this page's claim of the sign-in goes with it (a next page of the same tab has another id)
  window.addEventListener('pagehide', () => { if (holdsClaim(gmGet<unknown>(k.claim, null), PAGE_ID, Date.now())) gmDelete(k.claim); });
  const timer = setInterval(() => {
    const now = Date.now();
    if (!fieldsReady() && ++tries < 60) return;
    if (!fieldsReady()) { report([loginId(site)], [{ id: loginId(site), level: 'error', problem: `no input fields on the ${name} login page after 60 s` }]); clearInterval(timer); return; }
    if (!checkedRefusal) {
      checkedRefusal = true;
      if (passwordRefused(document, first, now)) { refused(now); clearInterval(timer); return; }
    }
    // any tab on the sign-in may sign in: the attempt marks shared by every tab (planSignin) already let one password go
    // per gap, so two tabs never both type it. Waiting for the working tab here left the sign-in alone while that
    // tab did nothing (owner 2026-12-01: "looks like adp cannot login")
    const marks = { flowAt: gmGet<number>(k.flowAt, 0), passAt: gmGet<number>(k.passAt, 0) };
    // the password typed: Sign in pressed on this tick or a later one; only a press counts as an attempt (pressTyped)
    if (typed) {
      // the first 3 s belong to pressWhenEnabled of the typing step: one press, never two
      if (!sentDone) {
        typedTicks += 1;
        if (typedTicks > 3) pressTyped(document, () => sent(marks));
        if (!sentDone && typedTicks >= 60) { clearInterval(timer); badge.status('!the password was typed but Sign in never became active: nothing was sent, press it yourself'); }
      } else clearInterval(timer);
      return;
    }
    // one tab types at a time (signin.ts mayType): a tab that would type claims the sign-in and types on its next tick
    // only if the claim is still its own; while another tab holds it this one waits
    const plan = planSignin(marks, now, gap);
    if (plan.user || plan.pass) {
      const claim = gmGet<unknown>(k.claim, null);
      if (!mayType(claim, PAGE_ID, now)) { badge.status(`another ${name} sign-in tab is typing the saved login: this one waits`); return; }
      if (!holdsClaim(claim, PAGE_ID, now)) { gmSet(k.claim, { id: PAGE_ID, at: now }); return; }
    }
    const step = signinStep(document, login, { ...plan, flow: inFlow(marks, now) }, () => sent(marks));
    if (step === 'filled-user') gmSet(k.flowAt, now);
    if (step === 'filled-pass') {
      typed = true;
      if (!sentDone) badge.status('the saved password is typed: Sign in is pressed as soon as it is active…');
      return;
    }
    if (step === 'mfa') { announceNotice('warning', codeAsked(name), site); badge.status('!type the one-time code: reading starts after the login'); }
    if (step === 'too-soon') {
      // the end of the gap signs in by itself: a reload then gives a fresh form (signin.ts retryAt); past two sent
      // passwords with no signed-in page after them the owner signs in
      const at = retryAt(marks, now, gap, gmGet<number>(k.misses, 0));
      if (at === null) { badge.status(`!an automatic login was tried less than ${gapMinutes} minutes ago: log in yourself (no lockout)`); announceNotice('warning', loginTooSoon(name, gapMinutes), site); } else {
        badge.status(`an automatic login was tried less than ${gapMinutes} minutes ago: the next one at ${new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} by itself (no lockout), or log in yourself`);
        setTimeout(() => location.reload(), at - now + 1000);
      }
    }
    // not one password field with a user name (a change-password or reset form?): nothing typed; looked at again each
    // second while the page renders, until the 2 minutes are over
    if (step === 'not-login') {
      badge.status('!this page is not a plain login form (one password field and a username): the saved login is not typed here');
      if (!toldNotLogin) { toldNotLogin = true; announceNotice('error', loginNotForm(name), site); }
    }
    // a two-step form (user name, then password) shows the password field on the same page: keep looking after the user name
    if (step === 'mfa' || step === 'too-soon' || ++tries > 120) clearInterval(timer);
  }, 1000);
}

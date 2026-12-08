/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';

beforeAll(() => GlobalRegistrator.register({ url: 'https://digital.fidelity.com/prgw/digital/login/full-page' }));
afterAll(() => GlobalRegistrator.unregister());

const LOGIN = { user: 'someone', pass: 'secret' };

test('two-step sign-in: user first, then the password; one-time code stops it', async () => {
  const { signinStep } = await import('./signin');
  const ALL = { user: true, pass: true };
  const clicks: string[] = [];
  document.body.innerHTML = '<form><input id="login-form_username" autocomplete="username"><button type="button" id="next">Next</button></form>';
  document.getElementById('next')!.addEventListener('click', () => clicks.push('next'));
  let typed = '';
  document.getElementById('login-form_username')!.addEventListener('input', (e) => { typed = (e.target as HTMLInputElement).value; });
  expect(signinStep(document, LOGIN, ALL)).toBe('filled-user');
  expect(typed).toBe('someone');
  expect(clicks).toEqual(['next']);
  // not allowed now (a recent attempt): nothing is typed
  document.body.innerHTML = '<input id="u" autocomplete="username"><button>Next</button>';
  expect(signinStep(document, LOGIN, { user: false, pass: false })).toBe('too-soon');
  expect((document.getElementById('u') as HTMLInputElement).value).toBe('');

  // the password page of the same flow (the user name was typed on the page before)
  document.body.innerHTML = '<input type="password" id="pw"><button type="submit" id="go">Sign In</button>';
  document.getElementById('go')!.addEventListener('click', () => clicks.push('sign in'));
  expect(signinStep(document, LOGIN, { ...ALL, flow: true })).toBe('filled-pass');
  expect((document.getElementById('pw') as HTMLInputElement).value).toBe('secret');
  expect(clicks).toEqual(['next', 'sign in']);

  document.body.innerHTML = '<input autocomplete="one-time-code" id="otp"><button>Verify</button>';
  expect(signinStep(document, LOGIN, ALL)).toBe('mfa');
  expect((document.getElementById('otp') as HTMLInputElement).value).toBe('');
});

test('the Fidelity login form: both fields on one page, "Log In"', async () => {
  const { signinStep } = await import('./signin');
  const clicks: string[] = [];
  document.body.innerHTML = '<input id="dom-username-input" type="text"><input id="dom-pswd-input" type="password"><button id="dom-login-button" type="submit">Log In</button>';
  document.getElementById('dom-login-button')!.addEventListener('click', () => clicks.push('log in'));
  expect(signinStep(document, LOGIN, { user: true, pass: true })).toBe('filled-pass');
  expect((document.getElementById('dom-username-input') as HTMLInputElement).value).toBe('someone');
  expect((document.getElementById('dom-pswd-input') as HTMLInputElement).value).toBe('secret');
  expect(clicks).toEqual(['log in']);
  document.body.innerHTML = '<input id="dom-otp-code-input" type="text"><button>Submit</button>';
  expect(signinStep(document, LOGIN, { user: true, pass: true })).toBe('mfa');
});

test('only the shape of a login form gets the password: never a change-password or reset form', async () => {
  const { signinStep, loginShaped } = await import('./signin');
  const ALL = { user: true, pass: true };
  const clicks: string[] = [];
  const untouched = () => Array.from(document.querySelectorAll('input')).every((i) => i.value === '');
  // a made-up change-password form under the login path: current, new and confirm, no user name field
  document.body.innerHTML = '<form><input type="password" id="cur" autocomplete="current-password"><input type="password" id="new" autocomplete="new-password"><input type="password" id="again" autocomplete="new-password"><button type="submit" id="go">Continue</button></form>';
  document.getElementById('go')!.addEventListener('click', () => clicks.push('continue'));
  expect(signinStep(document, LOGIN, { ...ALL, flow: true })).toBe('not-login');
  expect(untouched()).toBe(true);
  // the same with a user name field on it: still two password fields
  document.body.innerHTML = '<input id="dom-username-input" type="text"><input type="password" id="new"><input type="password" id="again"><button id="go" type="submit">Submit</button>';
  document.getElementById('go')!.addEventListener('click', () => clicks.push('submit'));
  expect(signinStep(document, LOGIN, ALL)).toBe('not-login');
  expect(untouched()).toBe(true);
  // a reset form with one new-password field and no user name, outside a flow that typed the user name
  document.body.innerHTML = '<input type="password" id="new" autocomplete="new-password"><button id="go">Submit</button>';
  document.getElementById('go')!.addEventListener('click', () => clicks.push('submit'));
  expect(signinStep(document, LOGIN, ALL)).toBe('not-login');
  expect(untouched()).toBe(true);
  expect(clicks).toEqual([]);
  // a hidden second password field (display: none) is not counted: the login form still gets it
  document.body.innerHTML = '<input id="dom-username-input" type="text"><input id="dom-pswd-input" type="password"><div style="display:none"><input type="password" id="spare"></div><button type="submit">Log In</button>';
  expect(signinStep(document, LOGIN, ALL)).toBe('filled-pass');
  expect(loginShaped({ passwords: 1, userShown: true, flow: false })).toBe(true);
  expect(loginShaped({ passwords: 1, userShown: false, flow: true })).toBe(true);
  expect(loginShaped({ passwords: 1, userShown: false, flow: false })).toBe(false);
  expect(loginShaped({ passwords: 0, userShown: true, flow: true })).toBe(false);
  expect(loginShaped({ passwords: 2, userShown: true, flow: true })).toBe(false);
  expect(loginShaped({ passwords: 3, userShown: false, flow: false })).toBe(false);
});


test('fields inside an open shadow root (web components)', async () => {
  const { findFields } = await import('./signin');
  document.body.innerHTML = '<sdf-input id="host"></sdf-input>';
  const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
  root.innerHTML = '<input type="email" id="inner">';
  expect(findFields(document).user?.id).toBe('inner');
});

test('the ADP 401k sign-in may try again after 10 minutes, Fidelity after 30 (owner 2026-12-05)', async () => {
  const { planSignin } = await import('./signin');
  const { attemptGap, ATTEMPT_GAP_MS, ADP_ATTEMPT_GAP_MS } = await import('../shared/sites');
  expect(attemptGap('fidelity')).toBe(30 * 60_000);
  expect(attemptGap('adp')).toBe(10 * 60_000);
  expect(ATTEMPT_GAP_MS).toBe(30 * 60_000);
  const T = 100 * ATTEMPT_GAP_MS;
  const sent = { flowAt: T - 20_000, passAt: T - 10_000 };
  const NONE = { user: false, pass: false };
  const ALL = { user: true, pass: true };
  // 9 minutes after the last try: neither site
  expect(planSignin(sent, T + 9 * 60_000, attemptGap('adp'))).toEqual(NONE);
  expect(planSignin(sent, T + 9 * 60_000, attemptGap('fidelity'))).toEqual(NONE);
  // 10 minutes after the flow started: ADP yes, Fidelity not yet (its default gap too)
  expect(planSignin(sent, T - 20_000 + ADP_ATTEMPT_GAP_MS, attemptGap('adp'))).toEqual({ user: true, pass: false });
  expect(planSignin(sent, T - 10_000 + ADP_ATTEMPT_GAP_MS, attemptGap('adp'))).toEqual(ALL);
  expect(planSignin(sent, T - 10_000 + ADP_ATTEMPT_GAP_MS, attemptGap('fidelity'))).toEqual(NONE);
  expect(planSignin(sent, T - 10_000 + ADP_ATTEMPT_GAP_MS)).toEqual(NONE);
  expect(planSignin(sent, T - 10_000 + ATTEMPT_GAP_MS, attemptGap('fidelity'))).toEqual(ALL);
});

test('a sign-in shown too soon signs in by itself when the gap ends, at most two unconfirmed passwords (owner 2026-12-07)', async () => {
  const { planSignin, retryAt, MAX_UNCONFIRMED } = await import('./signin');
  const { attemptGap } = await import('../shared/sites');
  const gap = attemptGap('adp');
  const T = 1_000_000_000;
  const sent = { flowAt: T, passAt: T };
  // one password went and no signed-in page followed: the next try at the end of the gap, and the plan then allows it
  const at = retryAt(sent, T + 3 * 60_000, gap, 1)!;
  expect(at).toBe(T + gap);
  expect(planSignin(sent, at, gap)).toEqual({ user: true, pass: true });
  expect(planSignin(sent, at - 1, gap)).toEqual({ user: false, pass: false });
  // a two-step flow: the later of its marks counts
  expect(retryAt({ flowAt: T, passAt: T + 30_000 }, T + 60_000, gap, 1)).toBe(T + 30_000 + gap);
  // nothing counted yet (marks of an older script): the same
  expect(retryAt(sent, T + 60_000, gap, 0)).toBe(T + gap);
  // the gap already over: now
  expect(retryAt(sent, T + gap + 5, gap, 1)).toBe(T + gap + 5);
  // two passwords with no signed-in page after them: stop, the owner signs in (never once a gap for hours)
  expect(MAX_UNCONFIRMED).toBe(2);
  expect(retryAt(sent, T + 60_000, gap, 2)).toBeNull();
  expect(retryAt(sent, T + 60_000, attemptGap('fidelity'), 3)).toBeNull();
});

test('planSignin: one user step per 30 min, one password per flow', async () => {
  const { planSignin, inFlow } = await import('./signin');
  const { ATTEMPT_GAP_MS } = await import('../shared/sites');
  const T = 10 * ATTEMPT_GAP_MS;
  // nothing yet: a flow may start, a one-page form may send its password
  expect(planSignin({ flowAt: 0, passAt: 0 }, T)).toEqual({ user: true, pass: true });
  // user typed 10 s ago, no password yet: the password page of this flow may send it once
  expect(planSignin({ flowAt: T - 10_000, passAt: 0 }, T)).toEqual({ user: false, pass: true });
  // the password of this flow was sent (wrong password, the page came back): nothing more for 30 min
  expect(planSignin({ flowAt: T - 20_000, passAt: T - 10_000 }, T)).toEqual({ user: false, pass: false });
  expect(planSignin({ flowAt: T - 20_000, passAt: T - 10_000 }, T + ATTEMPT_GAP_MS)).toEqual({ user: true, pass: true });
  // in a flow: the user name typed less than 2 minutes ago, no password sent yet
  expect(inFlow({ flowAt: T - 10_000, passAt: 0 }, T)).toBe(true);
  expect(inFlow({ flowAt: T - 3 * 60_000, passAt: 0 }, T)).toBe(false);
  expect(inFlow({ flowAt: T - 20_000, passAt: T - 10_000 }, T)).toBe(false);
  expect(inFlow({ flowAt: 0, passAt: 0 }, T)).toBe(false);
});

test('a form shown again after our password is a refused password; only the Fidelity login page is used', async () => {
  const { passwordRefused, isLoginPage } = await import('./signin');
  const now = 10_000_000;
  document.body.innerHTML = '<input id="u" autocomplete="username"><input type="password" id="p"><button>Sign In</button>';
  // this flow sent its password a minute ago and the form is back, with no word of an error: another tab, not a refusal
  expect(passwordRefused(document, { flowAt: now - 120_000, passAt: now - 60_000 }, now)).toBe(false);
  // the same with the site's error: refused
  document.body.insertAdjacentHTML('beforeend', '<div role="alert">The username or password you entered is incorrect.</div>');
  expect(passwordRefused(document, { flowAt: now - 120_000, passAt: now - 60_000 }, now)).toBe(true);
  // the password step of a fresh flow (no password sent yet): not refused
  expect(passwordRefused(document, { flowAt: now - 10_000, passAt: 0 }, now)).toBe(false);
  // an old attempt (hours ago) says nothing about this page
  expect(passwordRefused(document, { flowAt: now - 7_200_000, passAt: now - 7_100_000 }, now)).toBe(false);
  // a one-time code page after the password is not a refusal
  document.body.innerHTML = '<input autocomplete="one-time-code">';
  expect(passwordRefused(document, { flowAt: now - 120_000, passAt: now - 60_000 }, now)).toBe(false);
  expect(isLoginPage('/prgw/digital/login/full-page')).toBe(true);
  expect(isLoginPage('/prgw/digital/signin/retail')).toBe(true); // the newer address, seen 2026-11-30
  expect(isLoginPage('/ftgw/digital/portfolio/positions')).toBe(false);
  expect(isLoginPage('')).toBe(false);
});

test('the saved 401k login is typed only on the 401k sign-in of ADP', async () => {
  const { isAdpSignin } = await import('./signin');
  expect(isAdpSignin('/signin/v1/', '?APPID=401K&productId=x')).toBe(true);
  expect(isAdpSignin('/signin/v1/', '?APPID=WFNPortal&productId=x')).toBe(false);
  expect(isAdpSignin('/other/', '?APPID=401K')).toBe(false);
});

test('a sign-in that remembers the user: only the password field, the user named in the page', async () => {
  const { signinStep } = await import('./signin');
  // made-up user; ADP shows "User ID: <id>" as text and one password field (seen 2026-11-30)
  const ALL = { user: true, pass: true };
  const page = (id: string) => `<div><p>Hello.</p><p>User ID: ${id}</p><label>Password<input type="password" id="pw"></label><button type="button">Sign in</button></div>`;
  const clicks: string[] = [];
  document.body.innerHTML = page(LOGIN.user);
  document.querySelector('button')!.addEventListener('click', () => clicks.push('sign in'));
  expect(signinStep(document, LOGIN, ALL)).toBe('filled-pass');
  expect((document.getElementById('pw') as HTMLInputElement).value).toBe(LOGIN.pass);
  expect(clicks).toEqual(['sign in']);
  // another user named: the password of the saved login is not typed there
  document.body.innerHTML = page('somebody.else');
  expect(signinStep(document, LOGIN, ALL)).toBe('not-login');
  expect((document.getElementById('pw') as HTMLInputElement).value).toBe('');
  // a part of a longer name is not the user
  document.body.innerHTML = page(`${LOGIN.user}x`);
  expect(signinStep(document, LOGIN, ALL)).toBe('not-login');
});

test('the form counts as shown when its only input is inside a web component (ADP, seen 2026-11-30)', async () => {
  const { fieldsShown, namesUser } = await import('./signin');
  // made-up user; the user id as page text, the password field two shadow roots deep
  document.body.innerHTML = '<p>User ID</p><span>someone</span><sdf-form id="outer"></sdf-form>';
  expect(fieldsShown(document)).toBe(false);
  const outer = document.getElementById('outer')!.attachShadow({ mode: 'open' });
  outer.innerHTML = '<sdf-input id="inner"></sdf-input>';
  expect(fieldsShown(document)).toBe(false);
  (outer.getElementById('inner') as HTMLElement).attachShadow({ mode: 'open' }).innerHTML = '<input type="password" autocomplete="current-password">';
  expect(fieldsShown(document)).toBe(true);
  expect(namesUser(document, 'someone')).toBe(true);
  // a name in a nested shadow root is found too
  document.body.innerHTML = '<x-a id="a"></x-a>';
  const a = document.getElementById('a')!.attachShadow({ mode: 'open' });
  a.innerHTML = '<x-b id="b"></x-b>';
  (a.getElementById('b') as HTMLElement).attachShadow({ mode: 'open' }).innerHTML = '<span>User ID: someone</span>';
  expect(namesUser(document, 'someone')).toBe(true);
});

test('the password goes to the Sign in a person sees, not a hidden Next; a disabled one is pressed once enabled', async () => {
  const { signinStep } = await import('./signin');
  const ALL = { user: true, pass: true };
  const clicks: string[] = [];
  // made-up user; ADP keeps the Next of its user id step hidden before Sign in, which starts disabled (seen 2026-11-30)
  document.body.innerHTML = `<p>User ID</p><span>${LOGIN.user}</span><input type="password" id="pw"><div style="display:none"><button id="next">Next</button></div><button id="go" disabled>Sign in</button>`;
  document.getElementById('next')!.addEventListener('click', () => clicks.push('next'));
  const go = document.getElementById('go') as HTMLButtonElement;
  go.addEventListener('click', () => clicks.push('sign in'));
  // the page enables Sign in a moment after the password arrives
  document.getElementById('pw')!.addEventListener('input', () => setTimeout(() => { go.disabled = false; }, 150));
  expect(signinStep(document, LOGIN, ALL)).toBe('filled-pass');
  expect(clicks).toEqual([]);
  await new Promise((r) => setTimeout(r, 400));
  expect(clicks).toEqual(['sign in']);
});

test('a refusal is what the page says: an alert with the words, in a web component too, or the field marked invalid', async () => {
  const { refusalShown } = await import('./signin');
  document.body.innerHTML = '<input type="password"><div role="alert">Welcome back</div>';
  expect(refusalShown(document)).toBe(false);
  document.body.innerHTML = '<input type="password" aria-invalid="true">';
  expect(refusalShown(document)).toBe(true);
  // made-up web component like ADP's: the alert inside an open shadow root
  document.body.innerHTML = '<input type="password"><x-toaster id="t"></x-toaster>';
  document.getElementById('t')!.attachShadow({ mode: 'open' }).innerHTML = '<div role="alert">Invalid user ID or password</div>';
  expect(refusalShown(document)).toBe(true);
  // a hidden alert is not seen
  document.body.innerHTML = '<input type="password"><div style="display:none"><div role="alert">Incorrect password</div></div>';
  expect(refusalShown(document)).toBe(false);
});

test('the 401k sign-in also under an APPID with a suffix, as a session end brings it (401K_E1)', async () => {
  const { isAdpSignin } = await import('./signin');
  expect(isAdpSignin('/signin/v1/', '?APPID=401K_E1&productId=x')).toBe(true);
  expect(isAdpSignin('/signin/v1/', '?APPID=401K')).toBe(true);
  expect(isAdpSignin('/signin/v1/', '?APPID=WFNPortal')).toBe(false);
});

test('a hidden sign-in that would type now comes to the front; the viewer takes the focus back after the login', async () => {
  const { surfaceNow, focusBackDue, FOCUS_BACK_MS } = await import('./signin');
  expect(surfaceNow(true, { user: true, pass: false })).toBe(true);
  expect(surfaceNow(true, { user: false, pass: false })).toBe(false); // too soon: nothing to type, no focus taken
  expect(surfaceNow(false, { user: true, pass: true })).toBe(false); // already seen
  expect(focusBackDue({ at: 1000 }, 1000 + FOCUS_BACK_MS - 1)).toBe(true);
  expect(focusBackDue({ at: 1000 }, 1000 + FOCUS_BACK_MS)).toBe(false);
  expect(focusBackDue(null, 5)).toBe(false);
});

test('a typed password counts only when Sign in is pressed; a disabled button sends nothing', async () => {
  const { pressTyped } = await import('./signin');
  document.body.innerHTML = '<form><input type="password" value="x"><button type="submit" disabled>Sign in</button></form>';
  let sent = 0;
  expect(pressTyped(document, () => { sent += 1; })).toBe(false);
  expect(sent).toBe(0);
  document.querySelector('button')!.removeAttribute('disabled');
  let clicked = 0;
  document.querySelector('button')!.addEventListener('click', (e) => { e.preventDefault(); clicked += 1; });
  expect(pressTyped(document, () => { sent += 1; })).toBe(true);
  expect([sent, clicked]).toEqual([1, 1]);
  document.body.innerHTML = '';
});

test('two sign-in tabs on the same ticks: one claims, only that one types; a stale claim frees the sign-in', async () => {
  const { mayType, holdsClaim, FLOW_MS } = await import('./signin');
  // the shared storage and a tick of each tab as onLogin runs it: claim first, type on the next tick if still own
  let claim: unknown = null;
  const typed: string[] = [];
  // `seen`: what the tab read (two tabs may read before either writes)
  const tick = (me: string, now: number, seen: unknown = claim) => {
    if (!mayType(seen, me, now)) return;
    if (!holdsClaim(seen, me, now)) { claim = { id: me, at: now }; return; }
    typed.push(me);
  };
  const t = 1_000_000;
  // both read an empty claim on the same tick and both write it: the last writer keeps it
  tick('a', t, null); tick('b', t, null);
  tick('a', t + 1000); tick('b', t + 1000);
  tick('a', t + 2000); tick('b', t + 2000);
  expect(typed.length).toBeGreaterThan(0);
  expect(new Set(typed)).toEqual(new Set(['b']));
  // the holder never pressed (its tab went): after FLOW_MS another tab may claim
  expect(mayType({ id: 'b', at: t }, 'a', t + FLOW_MS - 1)).toBe(false);
  expect(mayType({ id: 'b', at: t }, 'a', t + FLOW_MS)).toBe(true);
  expect(mayType({ id: 'b', at: t + 60_000 }, 'a', t)).toBe(true); // a claim from the future is none
  expect(mayType('junk', 'a', t)).toBe(true);
  expect(holdsClaim({ id: 'a', at: t - FLOW_MS }, 'a', t)).toBe(false);
});

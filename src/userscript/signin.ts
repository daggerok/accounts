/// <reference lib="esnext" />
// Optional automatic login on the Fidelity login page (owner 2026-11-23: "I want to save username/password, so we
// wont need to be logined in fidelity when open the site"), the same way as mykplan-adp. The login lives only in this
// script's Tampermonkey storage (GM_setValue, visible to this script only, never in the repo, the viewer or Sheets).
// Safety: at most one attempt per 30 minutes on Fidelity and per 10 minutes on the ADP 401k (owner 2026-12-05: "не чаще
// раза в 30 минут -> не чаще раза в 10 минут" for ADP), so no lockout; a refused password stops it until a new 🔑 Save, and it
// stops at any one-time code (2FA): the owner types that. Fields are found by their meaning (autocomplete, type, id,
// label: Fidelity's #dom-username-input, #dom-pswd-input, button "Log In"), also inside open shadow roots
export interface Login { user: string; pass: string }

/** Fidelity: one new sign-in flow per 30 minutes */
export const ATTEMPT_GAP_MS = 30 * 60 * 1000;
/** the ADP 401k sign-in (APPID=401K): one per 10 minutes (owner 2026-12-05) */
export const ADP_ATTEMPT_GAP_MS = 10 * 60 * 1000;
/** the gap between two automatic sign-ins of a site */
export const attemptGap = (site: 'fidelity' | 'adp'): number => (site === 'adp' ? ADP_ATTEMPT_GAP_MS : ATTEMPT_GAP_MS);

export type SigninStep = 'mfa' | 'filled-user' | 'filled-pass' | 'nothing' | 'too-soon' | 'not-login';

function deepAll(root: Document | ShadowRoot | Element, selector: string): HTMLElement[] {
  const out: HTMLElement[] = [];
  const visit = (r: Document | ShadowRoot | Element) => {
    r.querySelectorAll<HTMLElement>(selector).forEach((el) => out.push(el));
    r.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) visit(el.shadowRoot); });
  };
  visit(root);
  return out;
}

/**
 * The login form has rendered: an input anywhere, also inside the web components of the page (ADP draws its password
 * field in a shadow root: a look at the light DOM alone waited 60 s and gave up, seen 2026-11-30)
 */
export const fieldsShown = (doc: Document): boolean => deepAll(doc, 'input').length > 0;

const visible = (el: HTMLElement) => !el.hasAttribute('hidden') && el.getAttribute('aria-hidden') !== 'true' && (el as HTMLInputElement).type !== 'hidden' && !(el as HTMLInputElement).disabled;
// laid out on the page (no display: none on it or a parent); without checkVisibility (an old browser) as before
const rendered = (el: HTMLElement) => typeof el.checkVisibility !== 'function' || el.checkVisibility();
const label = (el: HTMLElement) => `${el.id} ${el.getAttribute('name') ?? ''} ${el.getAttribute('autocomplete') ?? ''} ${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('placeholder') ?? ''}`.toLowerCase();

export function findFields(doc: Document) {
  const inputs = deepAll(doc, 'input').filter(visible) as HTMLInputElement[];
  const code = inputs.find((i) => /one-time-code|otp|passcode|verification|\bcode\b/.test(label(i)));
  const pass = inputs.find((i) => i.type === 'password');
  const user = inputs.find((i) => i !== pass && i !== code && (/username|user ?id|login|email/.test(label(i)) || i.type === 'email'));
  // only buttons a person sees: ADP keeps the Next of its user id step in the page, hidden, before Sign in (seen
  // 2026-11-30), and a click on it did nothing
  // a disabled one counts: ADP's Sign in is disabled until the password is in (pressWhenEnabled waits for it)
  const buttons = deepAll(doc, 'button, [role="button"], input[type="submit"], sdf-button').filter((b) => !b.hasAttribute('hidden') && b.getAttribute('aria-hidden') !== 'true' && rendered(b));
  const text = (b: HTMLElement) => (b.textContent || (b as HTMLInputElement).value || '').trim();
  const submitOf = (re: RegExp) => buttons.find((b) => re.test(text(b)));
  // a user name goes on with Next or Continue first, a password is sent by Sign in or Log in first
  const signIn = submitOf(/^(sign in|log in)$/i);
  const next = submitOf(/^(next|continue|submit)$/i);
  const anySubmit = buttons.find((b) => (b as HTMLButtonElement).type === 'submit');
  const submit = next ?? signIn ?? anySubmit;
  // what a person sees of the form: how many password fields, whether a user name field (loginShaped)
  const passwords = inputs.filter((i) => i.type === 'password' && rendered(i)).length;
  return { user, pass, code, submit, passSubmit: signIn ?? anySubmit ?? next, passwords, userShown: !!user && rendered(user) };
}

/**
 * The saved password goes only into the shape of a login form: exactly one password field a person sees, and a user
 * name field next to it, or the user name typed on the page before (a two-step form, `flow`). A change-password or reset
 * form that Fidelity might serve under the login path has two or three password fields and usually no user name field,
 * so the saved password is never typed into it (review 2026-11-25)
 */
export const loginShaped = (s: { passwords: number; userShown: boolean; flow: boolean }): boolean => s.passwords === 1 && (s.userShown || s.flow);

// set a value the way a person typing would: native setter + input and change events (frameworks listen to them)
export function typeInto(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set;
  if (setter) setter.call(input, value); else input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
}

const disabled = (b: HTMLElement) => (b as HTMLButtonElement).disabled === true || b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';
/**
 * Press a button now when it is enabled, else as soon as it is, for up to 3 s: ADP's Sign in stays disabled until its
 * web component has taken the typed password, which happens a moment after the input event (seen 2026-11-30)
 */
export function pressWhenEnabled(b: HTMLElement, onPressed: () => void = () => {}, waitMs = 3000, stepMs = 100): void {
  if (!disabled(b)) { b.click(); onPressed(); return; }
  const until = Date.now() + waitMs;
  const timer = setInterval(() => {
    if (!disabled(b)) { clearInterval(timer); b.click(); onPressed(); } else if (Date.now() > until) clearInterval(timer);
  }, stepMs);
}

/**
 * The password is in its field but Sign in was not pressed yet (the button stayed disabled while the page was hidden or
 * still taking the typing in): press it now if it is enabled. True when it was pressed (owner 2026-12-01: "our logins
 * aren't work": an attempt was counted for the 30 minutes although nothing was sent, so every tab then said too soon)
 */
export function pressTyped(doc: Document, onPressed: () => void): boolean {
  const f = findFields(doc);
  if (!f.pass || !f.pass.value || !f.passSubmit || disabled(f.passSubmit)) return false;
  f.passSubmit.click();
  onPressed();
  return true;
}

// allow: what this page may do now (decided by the caller from the Tampermonkey storage marks, see planSignin):
// the user name once per gap (30 minutes on Fidelity, 10 on ADP), the password once per flow, right after its user name step; `flow`: this flow typed
// the user name on the page before (inFlow)
// `onSent`: called once Sign in was really pressed after the password was typed; only then does the attempt count
export function signinStep(doc: Document, login: Login, allow: { user: boolean; pass: boolean; flow?: boolean }, onSent: () => void = () => {}): SigninStep {
  const f = findFields(doc);
  if (f.code) return 'mfa';
  if (f.pass && !f.pass.value) {
    // a sign-in that remembers the user shows only the password field and names the user in its text ("User ID:
    // maksim.k..." on ADP, seen 2026-11-30): that page asks for the saved login's own password
    const named = namesUser(doc, login.user);
    if (!loginShaped({ passwords: f.passwords, userShown: f.userShown, flow: allow.flow === true || named })) return 'not-login';
    if (!allow.pass) return 'too-soon';
    if (f.user && !f.user.value) typeInto(f.user, login.user);
    typeInto(f.pass, login.pass);
    if (f.passSubmit) pressWhenEnabled(f.passSubmit, onSent); else onSent();
    return 'filled-pass';
  }
  if (f.user && !f.user.value) {
    if (!allow.user) return 'too-soon';
    typeInto(f.user, login.user);
    if (f.submit) pressWhenEnabled(f.submit);
    return 'filled-user';
  }
  return 'nothing';
}

/**
 * one of the page's texts names this user (case aside): the sign-in of a remembered user. Each text node on its own, so
 * the words of the next element never run into the name ("someone" + "Password" is not "someonepassword")
 */
export function namesUser(doc: Document, user: string): boolean {
  const u = user.trim().toLowerCase();
  if (!u || !doc.body) return false;
  const re = new RegExp(`(^|[^a-z0-9._@-])${u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9._@-])`);
  // the page and every open shadow root in it, nested ones too (ADP draws its sign-in with web components)
  const roots: Array<Node> = [doc.body];
  const visit = (r: Element | ShadowRoot) => r.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) { roots.push(el.shadowRoot); visit(el.shadowRoot); } });
  visit(doc.body);
  for (const root of roots) {
    const walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (re.test((n.nodeValue ?? '').toLowerCase())) return true;
  }
  return false;
}

export const FLOW_MS = 2 * 60 * 1000;

// marks kept in Tampermonkey storage across the sign-in pages: when the last flow started (user name typed) and
// when a password was last sent. A flow may send one password within 2 minutes of its start; a new flow may start
// once per `gap` (attemptGap: 30 minutes on Fidelity, 10 on ADP). A page where only a password field shows (one-page
// form) counts as a new flow
// a flow typed its user name less than 2 minutes ago and has not sent a password yet
export const inFlow = (marks: { flowAt: number; passAt: number }, now: number): boolean => now - marks.flowAt < FLOW_MS && marks.passAt < marks.flowAt;

export function planSignin(marks: { flowAt: number; passAt: number }, now: number, gap = ATTEMPT_GAP_MS): { user: boolean; pass: boolean } {
  const newFlowOk = now - marks.flowAt >= gap;
  return { user: newFlowOk, pass: inFlow(marks, now) || (newFlowOk && now - marks.passAt >= gap) };
}

/** passwords sent that no signed-in page confirmed (loginWorked clears the count); at this many the page waits for the owner */
export const MAX_UNCONFIRMED = 2;
/**
 * A sign-in shown again before the gap is over (owner 2026-12-07, the ADP sign-in left alone after its session ended:
 * "page wasnt handled properly"): it signs in by itself when the gap ends, as long as fewer than MAX_UNCONFIRMED sent
 * passwords went without a signed-in page after them. A password that keeps coming back to the form without the words
 * of a refusal is so sent at most twice, never once a gap for hours. null: stop, the owner signs in
 */
export function retryAt(marks: { flowAt: number; passAt: number }, now: number, gap: number, unconfirmed: number): number | null {
  if (unconfirmed >= MAX_UNCONFIRMED) return null;
  return Math.max(now, Math.max(marks.flowAt, marks.passAt) + gap);
}

// the words of a sign-in that refused a password (Fidelity: "The username or password you entered is incorrect")
const REFUSED_WORDS = /incorrect|invalid|did ?n[o']?t match|not recogni[sz]ed|wrong|try again|unable to (sign|log) ?in|locked/i;
/**
 * The page says the password was wrong: the password field marked invalid, or an alert a person sees with the words of
 * a refusal (open shadow roots too: ADP draws its alerts in web components)
 */
export function refusalShown(doc: Document): boolean {
  const f = findFields(doc);
  if (f.pass?.getAttribute('aria-invalid') === 'true') return true;
  return deepAll(doc, '[role="alert"], [aria-live="assertive"], [aria-live="polite"], sdf-alert, sdf-inline-message')
    .some((a) => rendered(a) && REFUSED_WORDS.test(a.textContent ?? ''));
}

// a sign-in form shown again after this flow already sent its password (within 10 minutes) AND the page saying it was
// wrong means the saved password was refused: no more tries until the owner saves a login again (review 2026-11-22:
// after a password change the old one was retried every 30 minutes for hours). A form alone is not a refusal (owner
// 2026-11-30: "ADP did not accept the saved password" while it was right: a second ADP tab opened the sign-in a moment
// after the first one had signed in)
export function passwordRefused(doc: Document, marks: { flowAt: number; passAt: number }, now: number): boolean {
  const f = findFields(doc);
  const formAgain = (!!f.pass && !f.pass.value) || (!!f.user && !f.user.value);
  return formAgain && !f.code && refusalShown(doc) && marks.passAt >= marks.flowAt && marks.passAt > 0 && now - marks.passAt < 10 * 60 * 1000;
}

// the Fidelity login page of the customer site: /prgw/digital/login/full-page and its variants, and the newer
// /prgw/digital/signin/retail (seen 2026-11-30, the same form)
export const isLoginPage = (pathname: string): boolean => /^\/prgw\/digital\/(login|signin)\//.test(pathname);
// the ADP sign-in of the 401k only (online.adp.com/signin/v1/?APPID=401K...): the same page signs in to other ADP
// products, where the saved 401k login is never typed (mykplan-adp review 2026-11-22)
export const isAdpSignin = (pathname: string, search: string): boolean => /^\/signin\//.test(pathname) && /[?&]APPID=401K(_[A-Z0-9]+)?(&|$)/i.test(search);

/**
 * A sign-in in a background tab waits for nothing that ever comes: the page draws its form only while it is seen (owner
 * 2026-12-01: "as soon as I selected that tab and haven't done anything else - it did login"). So a hidden sign-in page
 * that would type the saved login now comes to the front (Tampermonkey's window.focus); `plan`: planSignin of now
 */
export const surfaceNow = (hidden: boolean, plan: Record<string, boolean>): boolean => hidden && Object.values(plan).some(Boolean);
/** how long after a sign-in came to the front the login counts as the one that took the focus away from the viewer */
export const FOCUS_BACK_MS = 5 * 60 * 1000;
/** a sign-in that came to the front (`mark`) ended in a signed-in page: the viewer that was seen last takes the focus back */
export const focusBackDue = (mark: { at: number } | null | undefined, now: number): boolean => !!mark && now - mark.at >= 0 && now - mark.at < FOCUS_BACK_MS;

/**
 * One tab types into a sign-in at a time (owner 2026-12-05: "make sure a sign-in page never gets a second login typed
 * into it by two tabs"): the attempt marks are written only once Sign in was pressed, and ADP keeps that button disabled
 * for a moment after the typing, so two sign-in tabs could both type before either mark was there. A tab that would type
 * claims the sign-in first ({ id, at } under the site's claim key) and types on its next tick only if the claim is still
 * its own; another tab's claim holds for FLOW_MS. `me`: the page's id
 */
export interface TypeClaim { id: string; at: number }
export function mayType(raw: unknown, me: string, now: number): boolean {
  const c = raw as Partial<TypeClaim> | null;
  return !c || typeof c.id !== 'string' || typeof c.at !== 'number' || c.id === me || now - c.at >= FLOW_MS || c.at > now;
}
/** this page holds the claim (a fresh one of its own) */
export const holdsClaim = (raw: unknown, me: string, now: number): boolean => {
  const c = raw as Partial<TypeClaim> | null;
  return !!c && c.id === me && typeof c.at === 'number' && now - c.at < FLOW_MS && c.at <= now;
};

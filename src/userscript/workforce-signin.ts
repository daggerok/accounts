/// <reference lib="esnext" />
// ADP's sign-in of Workforce (online.adp.com/signin/...?APPID=WFNPortal, role.ts workforceSignin): the saved login is
// never typed there (mykplan-adp review 2026-11-22: only the 401k's own sign-in gets it). Owner 2026-12-05, option b:
// "логин на Workforce не вводить, а при истёкшей сессии сначала дать войти mykplan (там логин вводится, как сейчас), и
// после его входа перезагрузить вкладку Workforce: сессия общая, вход должен пройти без формы. Если ADP всё равно покажет
// форму, вкладка ждёт тебя". So a Workforce tab that landed on that form while a read is wanted asks mykplan to sign in
// (an open mykplan tab reads, a closed one opens), waits until a signed-in mykplan page marks a time after the ask, then
// goes to the Workforce start page; landing on the form again within 10 minutes of that stops and waits for the owner

/**
 * One round of "sign in through mykplan", kept in Tampermonkey storage so the next page of the tab knows it: when mykplan
 * was asked, when the tab went to the Workforce start page after mykplan signed in, and which `wentAt` the owner was told
 * about (one notice per round)
 */
export interface SsoRound { askedAt: number; wentAt: number; told: number }

/** at most one round per 10 minutes: the form again within this long after the tab went = the session did not carry over */
export const SSO_GAP_MS = 10 * 60 * 1000;
/** how long a round waits for mykplan to sign in (the owner may have to type a one-time code there) */
export const SSO_WAIT_MS = 30 * 60 * 1000;

/** a round read back from storage: well formed or none */
export function ssoRoundOf(raw: unknown): SsoRound | null {
  const r = raw as Partial<SsoRound> | null;
  if (!r || typeof r !== 'object') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const round = { askedAt: n(r.askedAt), wentAt: n(r.wentAt), told: n(r.told) };
  return round.askedAt || round.wentAt ? round : null;
}

/**
 * What the Workforce sign-in tab does now:
 * - `owner`: it went to the start page after mykplan signed in less than SSO_GAP_MS ago and still landed here: the
 *   mykplan session did not carry over, the owner signs in (no new round until the gap is over)
 * - `go`: mykplan signed in after this round asked it: to the Workforce start page (shared session, no form expected)
 * - `wait`: mykplan was asked and has not signed in since
 * - `ask`: a read is wanted (`wanted`: the script opened the tab a moment ago, or the viewer asked): ask mykplan to sign in
 * - `idle`: nothing is wanted, the page waits for the owner as before
 * `mykplanAt`: the time of the last signed-in mykplan page (0: none); a sign-in before the round asked does not count
 */
export type SsoStep = 'owner' | 'go' | 'wait' | 'ask' | 'idle';
export function workforceSigninNext(s: { wanted: boolean; round: SsoRound | null; mykplanAt: number; now: number }): SsoStep {
  const r = s.round;
  const within = (at: number, ms: number) => at > 0 && s.now - at >= 0 && s.now - at < ms;
  if (r && within(r.wentAt, SSO_GAP_MS)) return 'owner';
  if (r && r.askedAt > r.wentAt && within(r.askedAt, SSO_WAIT_MS)) return s.mykplanAt > r.askedAt ? 'go' : 'wait';
  return s.wanted ? 'ask' : 'idle';
}

/** the round after this step: an ask starts one, a go marks it gone; other steps keep it */
export function nextRound(round: SsoRound | null, step: SsoStep, now: number): SsoRound | null {
  if (step === 'ask') return { askedAt: now, wentAt: round?.wentAt ?? 0, told: round?.told ?? 0 };
  if (step === 'go' && round) return { ...round, wentAt: now };
  return round;
}

/** the owner is told once per round: a round that went and was not told about yet */
export const ownerNoticeDue = (round: SsoRound | null): boolean => !!round && round.wentAt > 0 && round.told !== round.wentAt;

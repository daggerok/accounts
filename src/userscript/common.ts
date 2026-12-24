/// <reference lib="esnext" />
// What the roles of the script share (review TS2): the Tampermonkey keys of the sign-ins and the tabs, the tab beats and
// openings, the contract report, the notices, the login hooks and the ADP sheet writes. Imports no role
import { clock } from '../shared/dates';
import { type Badge, type PanelHooks } from './badge';
import { act } from './audit';
import { SCOPE_401K, SCOPE_ADP, SCOPE_FIDELITY, SCOPE_PAY } from '../shared/action-log';
import { livesText, parseSessionLives, sessionAlive, sessionEnded } from './session-life';
import { SHEETS_KEY, closeThisTab, gmDelete, gmGet, gmGetTab, gmGetTabs, gmOpenTab, gmSaveTab, gmSet, gmWatch } from './gm';
import { mayLead, shouldOpenTab, type Lead } from './adp-sync';
import { WORKFORCE_URL } from './header';
import { MYKPLAN_ROOT, SUMMARY_URL } from '../shared/sites';
import { clearDown, downFor, parseDown, type Down } from './adp-down';
import { beatsOf, lastBeat, withBeat, withoutBeat } from './tab-beat';
import { TAB_STUCK_MS, markOf, notePause, openedByScript, otherBeats, superseded, tabHeld, type Pause, type TabMark } from './tab-registry';
import { openWorkforceNow } from './workforce-sync';
import { mergeReport, type Finding, type Report } from '../shared/contract';
import { NOTICE_KEY, NOTICE_LOG_KEY, NOTIFY_KEY, noticeOf, type NoticeLevel, type NoticeSite } from '../shared/notice';
import { parseNoticeLog, recordNotice } from '../shared/notice-log';
import { sourceSide } from '../shared/site-trouble';
import { GOOGLE_KEY, TokenRejected, gmFetch, handoffWaitNow, storedHandoff, tellsFailure, trimNote, writeKept, type GoogleHandoff, type KeptPrints } from './sheets-gm';
import { createSheetsQueue } from './sheets-queue';
import { jobTrouble, jobFailed, sheetsFailed, type Word } from '../shared/notice-words';
import { PIN_KEY, allowPin, idTail, pinStep, readPin, type PinStep } from './pin';
import { type DataSet, type SetData } from '../shared/sheets/sync';
import { focusBackDue, type Login } from './signin';
declare const GM_xmlhttpRequest: Parameters<typeof gmFetch>[0] | undefined;

declare const __VERSION__: string;
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

// Tampermonkey storage keys (this script only)
export const LOGIN_KEY = 'accounts.login'; // { user, pass }: never leaves Tampermonkey storage
export const AUTO_KEY = 'accounts.autoLogin'; // log in whenever the login page opens (default on, owner 2026-11-23)
export const PRINTS_KEY = 'accounts.sheetsPrints'; // { id, prints, chunks }: each set's last write to that sheet (skip same content), the parts of fidelity_transactions
export const ASKED_KEY = 'accounts.sheetsAskedFor'; // the spreadsheet the last "waits for Allow" notice was about (one notice, not one per page)
export const RESUME_KEY = 'accounts.resume'; // { at }: a sync asked while logged out, go to Positions after the login
export const FLOW_KEY = 'accounts.loginFlowAt';
export const PASS_KEY = 'accounts.loginPassAt';
export const REFUSED_KEY = 'accounts.loginRefusedAt'; // the saved password was refused: no auto login until 🔑 Save
// the tab that types the saved login now, { id, at } (signin.ts mayType): one tab types into a sign-in at a time
export const LOGIN_CLAIM_KEY = 'accounts.loginClaim';
export const ADP_LOGIN_CLAIM_KEY = 'accounts.adpLoginClaim';
// passwords sent that no signed-in page confirmed yet (signin.ts retryAt), per site
export const MISSES_KEY = 'accounts.loginMisses';
export const ADP_MISSES_KEY = 'accounts.adpLoginMisses';
// the same for the ADP 401k sign-in (owner 2026-11-30: "auth for mykplan ... similarly to what we have in fidelity")
export const ADP_LOGIN_KEY = 'accounts.adpLogin'; // { user, pass }: never leaves Tampermonkey storage
export const ADP_AUTO_KEY = 'accounts.adpAutoLogin';
export const ADP_RESUME_KEY = 'accounts.adpResume'; // { at }: a 401k read stopped by the end of the session, go on after the login
export const ADP_FLOW_KEY = 'accounts.adpLoginFlowAt';
export const ADP_PASS_KEY = 'accounts.adpLoginPassAt';
export const ADP_REFUSED_KEY = 'accounts.adpLoginRefusedAt';
export const ADP_COMMAND_KEY = 'accounts.adpCommand'; // the viewer's sync for an open mykplan tab (used once, 2 minutes)
export const ADP_OPENED_KEY = 'accounts.adpOpenedAt'; // when the viewer last opened a mykplan tab in the background
export const ADP_RELOAD_KEY = 'accounts.adpReload'; // { at }: the tab reloaded for a read of the viewer, read after the load
// the script's panel on the sites: open or minimized (false, the default), one switch for every tab and the viewer
export const PANEL_KEY = 'accounts.panelOpen';
/** the language of the viewer ('en' or 'ru'), as it last handed it over: the panels speak it */
export const LANG_KEY = 'accounts.panelLang';
// an open mykplan tab says so every minute (ms of its last beat): 👀 opens one only when none is open
export const ADP_TAB_KEY = 'accounts.adpTabSeen';
// the same for Fidelity (owner 2026-12-01: after a reload only the 401k tab came back): a Fidelity tab of the script beats,
// and a reload of the viewer with 👀 on opens Positions in the background when none does
export const FIDELITY_TAB_KEY = 'accounts.fidelityTabSeen';
export const FIDELITY_OPENED_KEY = 'accounts.fidelityOpenedAt';
export const ADP_REENTER_KEY = 'accounts.adpReenterAt'; // when the tab last went through mykplan's entry for a fresh session
export const ADP_LOGOFF_KEY = 'accounts.adpLogoffAt'; // when Log Off pages went to mykplan's start page: the times in the last 10 minutes (adp-sync.ts logoffTrips)
// a hidden sign-in came to the front {at, site}; the viewer tab seen last {id, at}; a login that ended: focus back {at}
export const SURFACED_KEY = 'accounts.surfaced';
export const VIEWER_SEEN_KEY = 'accounts.viewerSeen';
export const FOCUS_BACK_KEY = 'accounts.focusBack';
export const ADP_LEAD_KEY = 'accounts.adpLead'; // { id, at }: the one ADP tab that works (adp-sync.ts mayLead)
export const FIDELITY_LEAD_KEY = 'accounts.fidelityLead'; // { id, at }: the one Fidelity tab that runs the due reads, the sheet queue and 👀 (fidelity-lead.ts)
export const FIDELITY_ASK_KEY = 'accounts.fidelityAsk'; // { at, sets, due, asked }: what another Fidelity tab asks the lead to do (fidelity-lead.ts LeadAsk)
// ADP Workforce Now (owner 2026-12-05): the pay statements and W-2 list read there (shared/adp/workforce.ts WorkforceStore),
// the tab's beat, when a tab was opened for it, the viewer's read for an open tab, a reload after the session ended
export const WORKFORCE_KEY = 'accounts.workforce';
export const WORKFORCE_TAB_KEY = 'accounts.workforceTabSeen';
export const WORKFORCE_OPENED_KEY = 'accounts.workforceOpenedAt';
export const WORKFORCE_COMMAND_KEY = 'accounts.workforceCommand';
export const WORKFORCE_RELOAD_KEY = 'accounts.workforceReload';
export const WORKFORCE_LOGOFF_KEY = 'accounts.workforceLogoffAt'; // when Workforce's logged-out page last went to its start page
export const WORKFORCE_TROUBLE_KEY = 'accounts.workforceTroubleAt'; // when a failed pay statements read last reloaded the page
export const WORKFORCE_BLANK_KEY = 'accounts.workforceBlankAt'; // when a blank Pay & Tax Statements page last loaded again
export const ADP_LIFE_KEY = 'accounts.adpSessionLife'; // mykplan: the last activity of the script and the session lifetimes (session-life.ts)
export const WORKFORCE_LIFE_KEY = 'accounts.workforceSessionLife'; // ADP Workforce: the same
// Workforce signs in through mykplan (owner 2026-12-05, option b; workforce-signin.ts): when a signed-in mykplan page last
// loaded or read (ms), and the round of the Workforce sign-in tab { askedAt, wentAt, told }
export const MYKPLAN_SIGNED_KEY = 'accounts.mykplanSignedInAt';
export const WORKFORCE_SSO_KEY = 'accounts.workforceSsoRound';
// ADP's maintenance page (owner 2026-12-05, adp-down.ts): until when each site is down { mykplan, workforce }, the window
// told last (one notice per window), when a maintenance tab last tried the site's start page (one try per 10 minutes)
export const ADP_DOWN_KEY = 'accounts.adpDownUntil';
export const ADP_DOWN_NOTICED_KEY = 'accounts.adpDownNoticed';
export const ADP_SORRY_LEFT_KEY = 'accounts.adpSorryLeftAt';
export const ADP_TAB_FRESH_MS = 150_000;
export function panelHooks(): PanelHooks { return { open: () => gmGet<boolean>(PANEL_KEY, false) === true, setOpen: (on) => gmSet(PANEL_KEY, on), russian: () => gmGet<string>(LANG_KEY, 'en') === 'ru', onLanguage: (fn) => gmWatch(LANG_KEY, fn) }; }
export function followPanel(badge: Badge): void { gmWatch(PANEL_KEY, (v) => badge.panelOpen(v === true)); }
// the keys of each sign-in: Fidelity's and ADP's never mix
export type Site = 'fidelity' | 'adp';
export const KEYS: Record<Site, { login: string; auto: string; resume: string; flowAt: string; passAt: string; refused: string; claim: string; misses: string }> = {
  fidelity: { login: LOGIN_KEY, auto: AUTO_KEY, resume: RESUME_KEY, flowAt: FLOW_KEY, passAt: PASS_KEY, refused: REFUSED_KEY, claim: LOGIN_CLAIM_KEY, misses: MISSES_KEY },
  adp: { login: ADP_LOGIN_KEY, auto: ADP_AUTO_KEY, resume: ADP_RESUME_KEY, flowAt: ADP_FLOW_KEY, passAt: ADP_PASS_KEY, refused: ADP_REFUSED_KEY, claim: ADP_LOGIN_CLAIM_KEY, misses: ADP_MISSES_KEY },
};
export const RESUME_MAX_AGE_MS = 30 * 60 * 1000;
// a page of the signed-in site: the saved login worked, so the next session end may sign in again at once. The 30
// minutes between attempts guard against a lockout by a wrong password, which never gets this far (owner 2026-11-30:
// "we must implement automation fix if we can if i enterred creds")
// the finding of a sign-in page that showed no form, per site (it was one 'login' for both, so ADP's showed as Fidelity's)
export const loginId = (site: Site): string => (site === 'adp' ? 'adp.login' : 'login');
export const loginWorked = (site: Site): void => {
  gmDelete(KEYS[site].flowAt);
  gmDelete(KEYS[site].passAt);
  gmDelete(KEYS[site].misses);
  // the sign-in had come to the front by itself: the viewer seen last takes the focus back (onViewer)
  const surfaced = gmGet<{ at: number; site: Site } | null>(SURFACED_KEY, null);
  if (surfaced && surfaced.site === site && focusBackDue(surfaced, Date.now())) gmSet(FOCUS_BACK_KEY, { at: Date.now() });
  if (surfaced && surfaced.site === site) gmDelete(SURFACED_KEY);
  // the site is open: a no-form finding of its sign-in is over
  const prev = gmGet<string>(CONTRACT_KEY, '');
  if (prev.indexOf(`"${loginId(site)}"`) >= 0) report([loginId(site)], []);
};
// a tab of the 401k is open: mykplan, its SSO pages and the ADP sign-in each beat, so the viewer does not open another
// one while the sign-in waits (owner 2026-11-30: "new windows opening for mykplan without login each time I do refresh")
// and among them one leads (owner 2026-11-30: "lets keep a single page then"): it claims the lead on load, checks it
// half a second later (two tabs that loaded together: the last writer keeps it) and every 30 s, and gives it up when
// the page goes; a waiting tab takes over once the lead is free or stale. `onLead` hears each change of this tab's role
// this page's id: its entry among the tab beats (tab-beat.ts), its ADP lead, its claim of a sign-in
export const PAGE_ID = Math.random().toString(36).slice(2);
export const ADP_ME = PAGE_ID;
/**
 * this page is a tab of a site: it beats that site's mark now and every minute, and takes only its own entry away when it
 * goes, so another live tab of the site still counts (tab-beat.ts)
 */
export function beatTab(key: string): void {
  void watchPauses();
  let mine = 0; // this page's last beat of the mark
  const beat = () => {
    const now = Date.now();
    const before = mine;
    mine = now;
    gmSet(key, withBeat(gmGet<unknown>(key, null), PAGE_ID, now));
    pageBeats[key] = now;
    void tabState(key).then((t) => {
      byScriptNow = t.byScript;
      saveMark();
      // the gap since this page's last beat, on its first beat since the tab's previous page (a discarded tab reloads)
      const last = before || t.prev[key] || 0;
      const others = Object.entries(beatsOf(gmGet<unknown>(key, null))).filter(([id]) => id !== PAGE_ID).map(([, at]) => at);
      if (closing || !superseded({ byScript: t.byScript, mine: last, others, now, fresh: ADP_TAB_FRESH_MS })) return;
      closing = true;
      act(SITE_OF[key] ?? key, SCOPE_OF[key] ?? SCOPE_ADP, 'extra tab closed', 'ok', `${SITE_OF[key] ?? key}: this tab woke after ${Math.round((now - last) / 60_000)} min (Chrome froze or discarded it) while another tab of the site works`);
      closeThisTab();
    });
  };
  beat();
  setInterval(beat, 60_000);
  // a tab Chrome froze gets 'resume' before its timers run again: the check comes before the site's own idle timer
  document.addEventListener('resume', beat);
  window.addEventListener('pagehide', () => gmSet(key, withoutBeat(gmGet<unknown>(key, null), PAGE_ID)));
}
// One tab per site (tab-registry.ts): the marks this page beats, kept in its tab's Tampermonkey object, and whether the
// script opened the tab (decided on its first page from the opener's time of that site)
const pageBeats: Record<string, number> = {};
let closing = false;
let tabReady: Promise<{ byScript: boolean; prev: Record<string, number> }> | null = null;
// the tab's object as its previous page left it, read once: whether the script opened the tab, its beats, its pauses
let firstMarkP: Promise<TabMark> | null = null;
let marked = false;
const firstMark = (): Promise<TabMark> => (firstMarkP ??= gmGetTab().then((raw) => { marked = true; return markOf(raw); }));
let byScriptNow: boolean | undefined;
// the pauses of this tab (tab-registry.ts notePause): the Mac slept or Chrome froze it. Kept in the tab's object with the
// last tick, so a page that loads after a wake (a keep-alive reload, a new sign-in) still knows the tab slept
let pauses: Pause[] = [];
let lastTick = 0;
let pausesReady: Promise<void> | null = null;
/** this tab's object in Tampermonkey: its site marks, who opened it, its pauses (never before the first read of it) */
function saveMark(): void {
  if (marked) gmSaveTab({ page: PAGE_ID, beats: { ...pageBeats }, byScript: byScriptNow, pauses, tick: lastTick });
}
function tickPause(): void {
  if (!pausesReady) return;
  const now = Date.now();
  pauses = notePause(pauses, lastTick, now);
  lastTick = now;
  saveMark();
}
/** every page of the script that beats a site or opens a tab (beatTab, the viewer) watches its tab's pauses */
export function watchPauses(): Promise<void> {
  pausesReady ??= firstMark().then((mark) => {
    byScriptNow ??= mark.byScript;
    pauses = mark.pauses ?? [];
    lastTick = mark.tick ?? Date.now(); // the time since the previous page's last tick is a pause too when long
    tickPause();
    setInterval(tickPause, 15_000);
    // a tab Chrome froze or the Mac's wake gets 'resume' before its timers run again
    document.addEventListener('resume', tickPause);
  });
  return pausesReady;
}
const SITE_OF: Record<string, string> = { [ADP_TAB_KEY]: 'mykplan', [WORKFORCE_TAB_KEY]: 'ADP Workforce', [FIDELITY_TAB_KEY]: 'Fidelity' };
const OPENED_OF: Record<string, string> = { [ADP_TAB_KEY]: ADP_OPENED_KEY, [WORKFORCE_TAB_KEY]: WORKFORCE_OPENED_KEY, [FIDELITY_TAB_KEY]: FIDELITY_OPENED_KEY };
const SCOPE_OF: Record<string, string> = { [ADP_TAB_KEY]: SCOPE_401K, [WORKFORCE_TAB_KEY]: SCOPE_PAY, [FIDELITY_TAB_KEY]: SCOPE_FIDELITY };
function tabState(key: string): Promise<{ byScript: boolean; prev: Record<string, number> }> {
  tabReady ??= firstMark().then((mark) => {
    const opened = OPENED_OF[key];
    const byScript = openedByScript({ mark, historyLength: history.length, openedAt: opened ? gmGet<number>(opened, 0) : 0, now: Date.now() });
    return { byScript, prev: mark.page === PAGE_ID ? {} : mark.beats ?? {} };
  });
  return tabReady;
}
/**
 * a tab of the site is open, also one Chrome froze (it does not beat but Tampermonkey still lists it) or one that slept
 * with the Mac (the opener's timer may run before the tab wakes: owner 2026-12-10, one more mykplan and Workforce tab
 * after the laptop was opened in the library)
 */
async function siteHeld(key: string): Promise<boolean> {
  await watchPauses();
  tickPause(); // a wake shows here first: the opener's timer may run before the 15 s tick
  const beats = otherBeats(await gmGetTabs(), key, PAGE_ID);
  const now = Date.now();
  const held = tabHeld(beats, now, TAB_STUCK_MS, pauses);
  if (held && !tabHeld(beats, now)) {
    const site = SITE_OF[key] ?? key;
    const ago = Math.round((now - Math.max(...beats)) / 60_000);
    act(site, SCOPE_OF[key] ?? SCOPE_ADP, 'tab kept after sleep', 'ok', `${site}: its tab was silent ${ago} min while this tab was paused too (the Mac slept or Chrome froze it), no new tab`);
  }
  return held;
}
/**
 * a mykplan tab the script opened that is not the lead while the lead works: it stays out of the way (closes) instead of
 * signing in again, which would end the lead's session too (owner 2026-12-10: a Log Off after a few good sign-ins)
 */
export async function spareAdpTab(): Promise<boolean> {
  const t = await tabState(ADP_TAB_KEY);
  if (!t.byScript || adpLeads() || mayLead(gmGet<unknown>(ADP_LEAD_KEY, null), ADP_ME, Date.now())) return false;
  closing = true;
  act('mykplan', SCOPE_401K, 'extra tab closed', 'ok', 'mykplan: a second mykplan tab ended its session while the lead tab works');
  closeThisTab();
  return true;
}
/** the newest beat of any live tab of a site */
export const tabSeen = (key: string): number => lastBeat(gmGet<unknown>(key, null));
export const adpLeads = (): boolean => gmGet<Lead | null>(ADP_LEAD_KEY, null)?.id === ADP_ME;
export function beatAdpTab(onLead?: (lead: boolean) => void): void {
  beatTab(ADP_TAB_KEY);
  let was: boolean | null = null;
  const claim = () => {
    const now = Date.now();
    if (mayLead(gmGet<unknown>(ADP_LEAD_KEY, null), ADP_ME, now)) gmSet(ADP_LEAD_KEY, { id: ADP_ME, at: now });
  };
  // the first check only sets the role (the page's own start does the first read); a later change is told
  const check = () => { const lead = adpLeads(); if (lead !== was) { const before = was; was = lead; if (before !== null) onLead?.(lead); } };
  claim();
  setTimeout(check, 500);
  setInterval(() => { claim(); check(); }, 30_000);
  window.addEventListener('pagehide', () => { if (adpLeads()) gmDelete(ADP_LEAD_KEY); });
}
// the viewer's 👀 or reload: a mykplan tab in the background unless one is open or one was opened a moment ago
export function beatFidelityTab(): void { beatTab(FIDELITY_TAB_KEY); }
/** ADP's maintenance of a site that still holds now (adp-down.ts): no tab of it is opened meanwhile */
export const downNow = (site: 'mykplan' | 'workforce'): Down | null => downFor(parseDown(gmGet<unknown>(ADP_DOWN_KEY, null)), site, Date.now());
/** the site works (a signed-in page of it): its maintenance and the notice told about it are over */
export function siteWorks(site: 'mykplan' | 'workforce'): void {
  const mark = parseDown(gmGet<unknown>(ADP_DOWN_KEY, null));
  const next = clearDown(mark, site);
  if (JSON.stringify(next) !== JSON.stringify(mark)) gmSet(ADP_DOWN_KEY, next);
  const told = gmGet<{ site?: unknown } | null>(ADP_DOWN_NOTICED_KEY, null);
  if (told && (told.site === site || told.site === 'both')) gmDelete(ADP_DOWN_NOTICED_KEY);
}
export async function openFidelityTab(): Promise<void> {
  const may = () => shouldOpenTab({ seen: tabSeen(FIDELITY_TAB_KEY), openedAt: gmGet<number>(FIDELITY_OPENED_KEY, 0), now: Date.now(), fresh: ADP_TAB_FRESH_MS });
  if (!may() || await siteHeld(FIDELITY_TAB_KEY) || !may()) return;
  gmSet(FIDELITY_OPENED_KEY, Date.now());
  gmOpenTab(SUMMARY_URL); // the start page first, Positions after the sign-in (entry.ts)
}
export async function openAdpTab(asked = false): Promise<boolean> {
  if (downNow('mykplan')) return false; // ADP is down for maintenance (onSorry): no new tab until then
  const may = () => shouldOpenTab({ seen: tabSeen(ADP_TAB_KEY), openedAt: gmGet<number>(ADP_OPENED_KEY, 0), now: Date.now(), fresh: ADP_TAB_FRESH_MS, asked });
  // checked again after the tab list: another call may have opened one meanwhile
  if (!may() || await siteHeld(ADP_TAB_KEY) || !may()) return false;
  gmSet(ADP_OPENED_KEY, Date.now());
  gmOpenTab(MYKPLAN_ROOT); // the start page first (entry.ts)
  return true;
}
// the Workforce tab in the background, third, from a signed-in mykplan page (onMykplan): never while one beats or one was
// opened in the last 5 minutes
export async function openWorkforceTab(s: { lead: boolean; watching: boolean; asked: boolean }): Promise<void> {
  if (downNow('workforce')) return; // ADP is down for maintenance (onSorry): no new tab until then
  // every Workforce page beats, its ADP sign-in too (role.ts workforceSignin; until 0.1.100 that page beat nothing, so
  // each signed-in mykplan page that loaded 5 minutes later opened one more: the owner's three "Sign in | WF..." tabs);
  // a Workforce tab Chrome froze beats nothing but is still listed (siteHeld)
  const may = () => openWorkforceNow({ ...s, shouldOpen: shouldOpenTab({ seen: tabSeen(WORKFORCE_TAB_KEY), openedAt: gmGet<number>(WORKFORCE_OPENED_KEY, 0), now: Date.now(), fresh: ADP_TAB_FRESH_MS }) });
  if (!may() || await siteHeld(WORKFORCE_TAB_KEY) || !may()) return;
  gmSet(WORKFORCE_OPENED_KEY, Date.now());
  gmOpenTab(WORKFORCE_URL); // the start page first, Pay & Tax Statements after the sign-in (goToPayPage)
}
// the live check of the contract with Fidelity (src/shared/contract.ts): the newest result per entry, for the panel and the viewer
export const CONTRACT_KEY = 'accounts.contract';
/** the problem the stored contract report holds for this check, '' when none (a finding told once, when it changes) */
export function lastProblem(id: string): string {
  try { return (JSON.parse(gmGet<string>(CONTRACT_KEY, '')) as Report).findings.find((f) => f.id === id)?.problem ?? ''; } catch { return ''; }
}
export function report(checked: string[], findings: Finding[]): Report {
  const prev = (() => { try { return JSON.parse(gmGet<string>(CONTRACT_KEY, '')) as Report; } catch { return null; } })();
  const next = mergeReport(prev, { at: new Date().toISOString(), checked, findings });
  gmSet(CONTRACT_KEY, JSON.stringify(next));
  return next;
}

// what the pin says about a handed-over spreadsheet (pin.ts), read only: the Fidelity tab acts on it, the viewer tab reports it
export function pinFor(id: string): PinStep {
  const pin = readPin(gmGet<unknown>(PIN_KEY, null));
  return pinStep({ pin: pin.id, declined: pin.declined, printsId: gmGet<{ id?: string } | null>(PRINTS_KEY, null)?.id ?? '', handoffId: id });
}

export const time = () => clock(Date.now());
export const onPositions = () => /\/portfolio\/positions/.test(location.pathname);

export function download(name: string, data: string): void {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function loginHooks(site: Site = 'fidelity') {
  const k = KEYS[site];
  return {
    saved: () => gmGet<Login | null>(k.login, null)?.user ?? null,
    save: (user: string, pass: string) => { gmSet(k.login, { user, pass }); gmDelete(k.refused); gmDelete(k.flowAt); gmDelete(k.passAt); gmDelete(k.misses); }, // a new Save clears the marks of earlier attempts
    forget: () => gmDelete(k.login),
    auto: () => gmGet<boolean>(k.auto, true),
    setAuto: (on: boolean) => gmSet(k.auto, on),
  };
}

// a finished job or an error: always into the log of the last notice of each kind (shared/notice-log.ts, the viewer's
// notifications map), and only while 🔔 is on left for the viewer, which shows fresh ones as a popup in its own
// language (shared/notice-words.ts). No browser notification (owner 2026-11-30: "we dont want to see chrome
// notification, we need only inside viewer app notifications"). Fidelity and mykplan tabs use it alike
export function announceNotice(level: NoticeLevel, words: Word[], site: NoticeSite): void {
  const n = noticeOf(level, words, Date.now(), site);
  gmSet(NOTICE_LOG_KEY, JSON.stringify(recordNotice(parseNoticeLog(gmGet<string | null>(NOTICE_LOG_KEY, null)), n)));
  if (gmGet<boolean>(NOTIFY_KEY, false) !== true) return;
  gmSet(NOTICE_KEY, JSON.stringify(n));
}

/** a job that threw: orange when it failed on the site's side or on the way (shared/site-trouble.ts), else red */
export function failedJob(job: Parameters<typeof jobFailed>[0], err: unknown, site: NoticeSite): void {
  if (sourceSide(err)) announceNotice('warning', jobTrouble(job, err), site);
  else announceNotice('error', jobFailed(job, err), site);
}

/**
 * A write of the sheet that failed, never told as a failed read of the site: one rejected Google token is told once for
 * every tab (sheets-gm.ts tellsFailure), and the audit keeps how long it should still have worked
 */
export function failedWrite(err: unknown, site: NoticeSite, quiet = false): void {
  if (!tellsFailure(err, quiet)) return;
  if (err instanceof TokenRejected) act(site === 'fidelity' ? 'Fidelity' : 'ADP', site === 'fidelity' ? SCOPE_FIDELITY : SCOPE_ADP, 'Google sign-in rejected', 'warning', `${err.minutesLeft} min before its own end`);
  announceNotice(sourceSide(err) ? 'warning' : 'error', sheetsFailed(err), site);
}

// the pinned spreadsheet (pin.ts) an ADP tab may use now with the fetch that reaches it, or null with the reason on the panel
export function adpSheet(badge: Badge): { g: GoogleHandoff; fetcher: ReturnType<typeof gmFetch> } | null {
  const g = storedHandoff();
  if (!g || typeof GM_xmlhttpRequest !== 'function') { badge.sheets(handoffWaitNow().note); return null; }
  let step = pinFor(g.spreadsheetId);
  if (step === 'adopt') { gmSet(PIN_KEY, allowPin(g.spreadsheetId)); step = 'write'; }
  if (step !== 'write') { badge.sheets(`sheets: spreadsheet ${idTail(g.spreadsheetId)} waits for Allow on the panel of a Fidelity tab`); return null; }
  return { g, fetcher: gmFetch(GM_xmlhttpRequest) };
}

/** the signal that the sheet has new sets: the viewer reads them from the sheet (viewer-bridge.ts) */
export const tellViewer = (sets: DataSet[]): void => { gmSet(SHEETS_KEY, JSON.stringify({ at: Date.now(), sets })); };

// a set read on an ADP tab (the 401k history, the Workforce pay) to the pinned spreadsheet only (pin.ts), like the Fidelity
// sets; `tabs` names them on the panel; `sheet`: the one adpSheet gave the caller already. True when the sheet got something new
export async function writeAdpSet(set: DataSet, data: SetData, badge: Badge, tabs: string, sheet = adpSheet(badge)): Promise<boolean> {
  if (!sheet) return false;
  const done = await writeKept([set], data, sheet.g, sheet.fetcher, { get: () => gmGet<KeptPrints | null>(PRINTS_KEY, null), set: (k) => { gmSet(PRINTS_KEY, k); }, wrote: tellViewer });
  badge.sheets(`sheets: ${done.length ? `${tabs} written` : 'nothing new'}${trimNote(sheet.g.spreadsheetId)} ${time()}`);
  return done.length > 0;
}

/**
 * The sheet writes of an ADP tab, apart from its reads: `write` saves the newest copy kept in storage with the sheet given.
 * The returned function asks for one write and resolves to whether the sheet got something new; it never throws, a failed
 * write is told by itself (failedWrite). What could not be written goes out when the viewer hands over a new sign-in or
 * the spreadsheet is allowed
 */
export function adpWriter(set: DataSet, badge: Badge, write: (sheet: NonNullable<ReturnType<typeof adpSheet>>) => Promise<boolean>): (quiet?: boolean) => Promise<boolean> {
  let saved = false;
  let silent = false;
  const queue = createSheetsQueue({
    ready: () => adpSheet(badge) !== null,
    waiting: () => { /* adpSheet said why on the panel */ },
    failed: (err) => { badge.sheets(`!sheets: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200)); failedWrite(err, 'adp', silent); },
    write: async () => {
      const sheet = adpSheet(badge);
      if (!sheet) throw new Error('no Google sign-in');
      saved = await write(sheet);
    },
  });
  const retry = () => { if (queue.pending().length) { silent = false; void queue.retry(); } };
  gmWatch(GOOGLE_KEY, retry);
  gmWatch(PIN_KEY, retry);
  return async (quiet = false) => {
    saved = false;
    silent = quiet;
    await queue.add([set]);
    return saved;
  };
}

// How long an ADP session lives (owner 2026-12-07, F29 option a: measure first): the last activity of the script on a
// site is marked; ADP's own timed-out page counts the minutes since then and writes them to the Script audit
export const markAlive = (key: string): void => { gmSet(key, JSON.stringify(sessionAlive(parseSessionLives(gmGet<string | null>(key, null)), Date.now()))); };
export function countLife(key: string, page: string, scope: string): void {
  const { next, minutes } = sessionEnded(parseSessionLives(gmGet<string | null>(key, null)), Date.now());
  gmSet(key, JSON.stringify(next));
  act(page, scope, 'session lifetime', 'warning', livesText(minutes, next.lives));
}

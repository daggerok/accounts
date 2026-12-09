/// <reference lib="esnext" />
// One bundle, three roles picked by the address: the Fidelity portfolio pages (read the positions), the Fidelity
// login page (optional automatic login) and the viewer (bridge to the page). READ ONLY on Fidelity: the script never
// clicks or submits anything there except the login form with the owner's saved login
import { buildDataset, reconcile, type GridRow } from '../shared/parse';
import { mergeDatasets, parseDataset, type Account } from '../shared/model';
import { nyDay } from '../shared/dates';
import { fromThisPage } from './bridge';
import { maskUser, mountBadge, type Badge, type PanelHooks } from './badge';
import { act, audited } from './audit';
import { livesText, parseSessionLives, sessionAlive, sessionEnded } from './session-life';
import { KEEP_ALIVE_TICK_MS, keepAliveDue, keepAliveMs, keepAliveText, keepAliveUrl, viewerOpens } from './keep-alive';
import { SCOPE_401K, SCOPE_ADP, SCOPE_FIDELITY, SCOPE_PAY, fidelityScope } from '../shared/action-log';
import { COMMAND_KEY, SYNC_AT_KEY, freshCommand, syncAllowed } from './command';
import { ACTION_LOG_KEY, ADP_KEY, DATASET_KEY, RUN_KEY, SHEETS_KEY, VIEW_NOTICE_KEY, TAX_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_KEY, TXNS_PARSER_KEY, gmDelete, gmGet, gmMigrate, gmOpenTab, gmSet, gmWatch } from './gm';
import { EARLIER_NAME, migrateStorage } from '../shared/rename';
import { ADP_FILL_GAP_MS, DAY_TRIES, NoPriceDay, SessionEnded, SiteTrouble, missingDays, parseAdpStore, readAdpDays, readAdpHistory, seedDays, type AdpStore } from '../shared/adp/mykplan';
import { LOGOFF_TRIPS, adpAsk, adpDue, authPage, logoffNext, logoffResume, mayLead, mayLeaveLogoff, mayReenter, shouldOpenTab, timeoutNext, type Lead, mykplanPost, nextResume, resumeTries } from './adp-sync';
import { MYKPLAN_HOME, POSITIONS_URL, WORKFORCE_URL } from './header';
import { MYKPLAN_ROOT, OPENED_MESSAGE, SUMMARY_URL, attemptGap } from '../shared/sites';
import { roleOf } from './role';
import { DOWN_RETRY_MS, clearDown, downFor, downNoticeDue, downSite, downUntil, parseDown, probe, sorryNext, withDown, type Down } from './adp-down';
import { lastBeat, withBeat, withoutBeat } from './tab-beat';
import { MYKPLAN_ROOT_SETTLE_MS, REACHED_POSITIONS, isMykplanRoot, toPositions } from './entry';
import { WorkforceSignedOut, parseWorkforceStore, readWorkforce, sameWorkforce, workforceNews } from '../shared/adp/workforce';
import { SSO_GAP_MS, nextRound, ownerNoticeDue, ssoRoundOf, workforceSigninNext, type SsoStep } from './workforce-signin';
import { OPENED_FRESH_MS, SIGNIN_FAILED_WATCH_MS, blankNext, payPageDrawn, redrawNext, WORKFORCE_PAY_HASH, WORKFORCE_READY_MS, adpTrouble, failedNext, goToPayPage, isPayPage, openWorkforceNow, pageFetch, pageWindow, payPageReady, signinFailed, transient, waitFor, workerIdOf, workforceDue, workforceGet } from './workforce-sync';
import { NEWEST_KEY, versionStep } from './version-sync';
import { PAGE_TAG, askGrid, injectPageReader } from './inject';
import { pagePost, readHistory } from './history-sync';
import { PERF_FLOW_URL, parsePerf, perfDue, perfRequest } from '../shared/performance';
import { TAX_SUMMARY_URL, parseTaxSummary, taxSummaryDue, taxSummaryRequest, taxYearsToRead, withTaxYear } from '../shared/tax-summary';
import { mergeHistory } from '../shared/history';
import { parseTxnStore, type TxnStore } from '../shared/transactions';
import { TAX_DETAIL_URL, markQualified, mergeMarks, parseTaxDetail, parseTaxStore, taxRequest, taxable, withYear, yearsToRead, type TaxStore } from '../shared/tax';
import { EMPTY_STORE, OVERLAP_DAYS, PARSER, RECENT_DAYS, lastTxnsRead, needRefill, parserBehind, readTransactions, refill, refilled, sameTxns } from './transactions-sync';
import { betaRequest, betasDue, readBetas } from './beta-sync';
import { rangesDue, rangesRequest, readRanges } from './ranges-sync';
import { brokenProblems, checkBalanceHistory, checkGridRows, checkPage, checkTransactions, findingsOf, mergeReport, shouldStore, type Finding, type Report } from '../shared/contract';
// what a read of the positions grid checks (contract.ts ids)
const GRID_CHECKS = ['grid.api', 'grid.rowTypes', 'grid.fields', 'grid.dates', 'grid.percents', 'grid.view', 'grid.total', 'sidebar', 'asOf', 'refresh'];
import { FORCE_READ_MS, WATCH_KEY, WATCH_REFRESH_MS, acceptRead, findRefreshButton, sheetsDue } from './watch';
import { DUE_TICK_MS, historyDue, taxDue, txnsPlan } from './schedule';
import { READS_KEY, accountsHere, markRead, oldestRead, readsOf, type ReadKind } from './here';
import { SENT_KEY, TRIP_KEY, backNow, backToSummary, handAtLoad, pageName, tripFrom, tripOfPositions } from './trip';
import { NOTICE_KEY, NOTICE_LOG_KEY, NOTIFY_KEY, noticeOf, type NoticeLevel, type NoticeSite } from '../shared/notice';
import { parseNoticeLog, recordNotice } from '../shared/notice-log';
import { outageText, sourceSide } from '../shared/site-trouble';
import { readAsOf, readSidebar } from './read';
import { GOOGLE_KEY, gmFetch, handoffSheet, readAdpDaily, usableHandoff, setsAfterRead, writeKept, type GoogleHandoff, type KeptPrints } from './sheets-gm';
import { adpGaps, NO_POSITIONS, NO_READER, OUTAGE_NOTICE_GAP_MS, VIEW_MISSING, VIEW_NOTICE_GAP_MS, jobTrouble, siteOutage, SHEETS_WAITING, balancesRead, betasFailed, betasRead, rangesFailed, rangesRead, fidelityChanged, adpDaysDone, adpDaysStart, adpLogoffLoop, adpMaintenance, adpRead, adpSiteDown, workforceSigninFailed, workforceTrouble, WORKFORCE_SSO_OWNER, perfRead, taxSummaryRead, workforceRead, codeAsked, loginNotForm, loginRefused, loginTooSoon, jobFailed, positionsRead, say, taxRead, sheetWaitsAllow, sheetsFailed, transactionsFailed, transactionsRead, type Word } from '../shared/notice-words';
import { PIN_KEY, allowPin, declinePin, idTail, pinStep, readPin, type PinStep } from './pin';
import { DATA_SETS, type DataSet, type SetData } from '../shared/sheets/sync';
import { memoByRaw } from './memo';
import { createSheetsQueue } from './sheets-queue';
import { addAsk, askOf, tabLead } from './fidelity-lead';
import { fieldsShown, focusBackDue, holdsClaim, inFlow, mayType, refusalShown, passwordRefused, planSignin, pressTyped, retryAt, signinStep, surfaceNow, type Login } from './signin';

declare const GM_xmlhttpRequest: Parameters<typeof gmFetch>[0] | undefined;
declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';

// Tampermonkey storage keys (this script only)
const LOGIN_KEY = 'accounts.login'; // { user, pass }: never leaves Tampermonkey storage
const AUTO_KEY = 'accounts.autoLogin'; // log in whenever the login page opens (default on, owner 2026-11-23)
const PRINTS_KEY = 'accounts.sheetsPrints'; // { id, prints, chunks }: each set's last write to that sheet (skip same content), the parts of fidelity_transactions
const ASKED_KEY = 'accounts.sheetsAskedFor'; // the spreadsheet the last "waits for Allow" notice was about (one notice, not one per page)
const RESUME_KEY = 'accounts.resume'; // { at }: a sync asked while logged out, go to Positions after the login
const FLOW_KEY = 'accounts.loginFlowAt';
const PASS_KEY = 'accounts.loginPassAt';
const REFUSED_KEY = 'accounts.loginRefusedAt'; // the saved password was refused: no auto login until 🔑 Save
// the tab that types the saved login now, { id, at } (signin.ts mayType): one tab types into a sign-in at a time
const LOGIN_CLAIM_KEY = 'accounts.loginClaim';
const ADP_LOGIN_CLAIM_KEY = 'accounts.adpLoginClaim';
// passwords sent that no signed-in page confirmed yet (signin.ts retryAt), per site
const MISSES_KEY = 'accounts.loginMisses';
const ADP_MISSES_KEY = 'accounts.adpLoginMisses';
// the same for the ADP 401k sign-in (owner 2026-11-30: "auth for mykplan ... similarly to what we have in fidelity")
const ADP_LOGIN_KEY = 'accounts.adpLogin'; // { user, pass }: never leaves Tampermonkey storage
const ADP_AUTO_KEY = 'accounts.adpAutoLogin';
const ADP_RESUME_KEY = 'accounts.adpResume'; // { at }: a 401k read stopped by the end of the session, go on after the login
const ADP_FLOW_KEY = 'accounts.adpLoginFlowAt';
const ADP_PASS_KEY = 'accounts.adpLoginPassAt';
const ADP_REFUSED_KEY = 'accounts.adpLoginRefusedAt';
const ADP_COMMAND_KEY = 'accounts.adpCommand'; // the viewer's sync for an open mykplan tab (used once, 2 minutes)
const ADP_OPENED_KEY = 'accounts.adpOpenedAt'; // when the viewer last opened a mykplan tab in the background
const ADP_RELOAD_KEY = 'accounts.adpReload'; // { at }: the tab reloaded for a read of the viewer, read after the load
// the script's panel on the sites: open or minimized (false, the default), one switch for every tab and the viewer
const PANEL_KEY = 'accounts.panelOpen';
// an open mykplan tab says so every minute (ms of its last beat): 👀 opens one only when none is open
const ADP_TAB_KEY = 'accounts.adpTabSeen';
// the same for Fidelity (owner 2026-12-01: after a reload only the 401k tab came back): a Fidelity tab of the script beats,
// and a reload of the viewer with 👀 on opens Positions in the background when none does
const FIDELITY_TAB_KEY = 'accounts.fidelityTabSeen';
const FIDELITY_OPENED_KEY = 'accounts.fidelityOpenedAt';
const ADP_REENTER_KEY = 'accounts.adpReenterAt'; // when the tab last went through mykplan's entry for a fresh session
const ADP_LOGOFF_KEY = 'accounts.adpLogoffAt'; // when Log Off pages went to mykplan's start page: the times in the last 10 minutes (adp-sync.ts logoffTrips)
// a hidden sign-in came to the front {at, site}; the viewer tab seen last {id, at}; a login that ended: focus back {at}
const SURFACED_KEY = 'accounts.surfaced';
const VIEWER_SEEN_KEY = 'accounts.viewerSeen';
const FOCUS_BACK_KEY = 'accounts.focusBack';
const ADP_LEAD_KEY = 'accounts.adpLead'; // { id, at }: the one ADP tab that works (adp-sync.ts mayLead)
const FIDELITY_LEAD_KEY = 'accounts.fidelityLead'; // { id, at }: the one Fidelity tab that runs the due reads, the sheet queue and 👀 (fidelity-lead.ts)
const FIDELITY_ASK_KEY = 'accounts.fidelityAsk'; // { at, sets, due, asked }: what another Fidelity tab asks the lead to do (fidelity-lead.ts LeadAsk)
// ADP Workforce Now (owner 2026-12-05): the pay statements and W-2 list read there (shared/adp/workforce.ts WorkforceStore),
// the tab's beat, when a tab was opened for it, the viewer's read for an open tab, a reload after the session ended
const WORKFORCE_KEY = 'accounts.workforce';
const WORKFORCE_TAB_KEY = 'accounts.workforceTabSeen';
const WORKFORCE_OPENED_KEY = 'accounts.workforceOpenedAt';
const WORKFORCE_COMMAND_KEY = 'accounts.workforceCommand';
const WORKFORCE_RELOAD_KEY = 'accounts.workforceReload';
const WORKFORCE_LOGOFF_KEY = 'accounts.workforceLogoffAt'; // when Workforce's logged-out page last went to its start page
const WORKFORCE_TROUBLE_KEY = 'accounts.workforceTroubleAt'; // when a failed pay statements read last reloaded the page
const WORKFORCE_BLANK_KEY = 'accounts.workforceBlankAt'; // when a blank Pay & Tax Statements page last loaded again
const ADP_LIFE_KEY = 'accounts.adpSessionLife'; // mykplan: the last activity of the script and the session lifetimes (session-life.ts)
const WORKFORCE_LIFE_KEY = 'accounts.workforceSessionLife'; // ADP Workforce: the same
// Workforce signs in through mykplan (owner 2026-12-05, option b; workforce-signin.ts): when a signed-in mykplan page last
// loaded or read (ms), and the round of the Workforce sign-in tab { askedAt, wentAt, told }
const MYKPLAN_SIGNED_KEY = 'accounts.mykplanSignedInAt';
const WORKFORCE_SSO_KEY = 'accounts.workforceSsoRound';
// ADP's maintenance page (owner 2026-12-05, adp-down.ts): until when each site is down { mykplan, workforce }, the window
// told last (one notice per window), when a maintenance tab last tried the site's start page (one try per 10 minutes)
const ADP_DOWN_KEY = 'accounts.adpDownUntil';
const ADP_DOWN_NOTICED_KEY = 'accounts.adpDownNoticed';
const ADP_SORRY_LEFT_KEY = 'accounts.adpSorryLeftAt';
const ADP_TAB_FRESH_MS = 150_000;
function panelHooks(): PanelHooks { return { open: () => gmGet<boolean>(PANEL_KEY, false) === true, setOpen: (on) => gmSet(PANEL_KEY, on) }; }
function followPanel(badge: Badge): void { gmWatch(PANEL_KEY, (v) => badge.panelOpen(v === true)); }
// the keys of each sign-in: Fidelity's and ADP's never mix
type Site = 'fidelity' | 'adp';
const KEYS: Record<Site, { login: string; auto: string; resume: string; flowAt: string; passAt: string; refused: string; claim: string; misses: string }> = {
  fidelity: { login: LOGIN_KEY, auto: AUTO_KEY, resume: RESUME_KEY, flowAt: FLOW_KEY, passAt: PASS_KEY, refused: REFUSED_KEY, claim: LOGIN_CLAIM_KEY, misses: MISSES_KEY },
  adp: { login: ADP_LOGIN_KEY, auto: ADP_AUTO_KEY, resume: ADP_RESUME_KEY, flowAt: ADP_FLOW_KEY, passAt: ADP_PASS_KEY, refused: ADP_REFUSED_KEY, claim: ADP_LOGIN_CLAIM_KEY, misses: ADP_MISSES_KEY },
};
const RESUME_MAX_AGE_MS = 30 * 60 * 1000;
// a page of the signed-in site: the saved login worked, so the next session end may sign in again at once. The 30
// minutes between attempts guard against a lockout by a wrong password, which never gets this far (owner 2026-11-30:
// "we must implement automation fix if we can if i enterred creds")
// the finding of a sign-in page that showed no form, per site (it was one 'login' for both, so ADP's showed as Fidelity's)
const loginId = (site: Site): string => (site === 'adp' ? 'adp.login' : 'login');
const loginWorked = (site: Site): void => {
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
const PAGE_ID = Math.random().toString(36).slice(2);
const ADP_ME = PAGE_ID;
/**
 * this page is a tab of a site: it beats that site's mark now and every minute, and takes only its own entry away when it
 * goes, so another live tab of the site still counts (tab-beat.ts)
 */
function beatTab(key: string): void {
  const beat = () => gmSet(key, withBeat(gmGet<unknown>(key, null), PAGE_ID, Date.now()));
  beat();
  setInterval(beat, 60_000);
  window.addEventListener('pagehide', () => gmSet(key, withoutBeat(gmGet<unknown>(key, null), PAGE_ID)));
}
/** the newest beat of any live tab of a site */
const tabSeen = (key: string): number => lastBeat(gmGet<unknown>(key, null));
const adpLeads = (): boolean => gmGet<Lead | null>(ADP_LEAD_KEY, null)?.id === ADP_ME;
function beatAdpTab(onLead?: (lead: boolean) => void): void {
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
function beatFidelityTab(): void { beatTab(FIDELITY_TAB_KEY); }
/** ADP's maintenance of a site that still holds now (adp-down.ts): no tab of it is opened meanwhile */
const downNow = (site: 'mykplan' | 'workforce'): Down | null => downFor(parseDown(gmGet<unknown>(ADP_DOWN_KEY, null)), site, Date.now());
/** the site works (a signed-in page of it): its maintenance and the notice told about it are over */
function siteWorks(site: 'mykplan' | 'workforce'): void {
  const mark = parseDown(gmGet<unknown>(ADP_DOWN_KEY, null));
  const next = clearDown(mark, site);
  if (JSON.stringify(next) !== JSON.stringify(mark)) gmSet(ADP_DOWN_KEY, next);
  const told = gmGet<{ site?: unknown } | null>(ADP_DOWN_NOTICED_KEY, null);
  if (told && (told.site === site || told.site === 'both')) gmDelete(ADP_DOWN_NOTICED_KEY);
}
function openFidelityTab(): void {
  const now = Date.now();
  if (!shouldOpenTab({ seen: tabSeen(FIDELITY_TAB_KEY), openedAt: gmGet<number>(FIDELITY_OPENED_KEY, 0), now, fresh: ADP_TAB_FRESH_MS })) return;
  gmSet(FIDELITY_OPENED_KEY, now);
  gmOpenTab(SUMMARY_URL); // the start page first, Positions after the sign-in (entry.ts)
}
function openAdpTab(asked = false): boolean {
  const now = Date.now();
  if (downNow('mykplan')) return false; // ADP is down for maintenance (onSorry): no new tab until then
  if (!shouldOpenTab({ seen: tabSeen(ADP_TAB_KEY), openedAt: gmGet<number>(ADP_OPENED_KEY, 0), now, fresh: ADP_TAB_FRESH_MS, asked })) return false;
  gmSet(ADP_OPENED_KEY, now);
  gmOpenTab(MYKPLAN_ROOT); // the start page first (entry.ts)
  return true;
}
// the Workforce tab in the background, third, from a signed-in mykplan page (onMykplan): never while one beats or one was
// opened in the last 5 minutes
function openWorkforceTab(s: { lead: boolean; watching: boolean; asked: boolean }): void {
  const now = Date.now();
  if (downNow('workforce')) return; // ADP is down for maintenance (onSorry): no new tab until then
  // every Workforce page beats, its ADP sign-in too (role.ts workforceSignin; until 0.1.100 that page beat nothing, so
  // each signed-in mykplan page that loaded 5 minutes later opened one more: the owner's three "Sign in | WF..." tabs)
  const shouldOpen = shouldOpenTab({ seen: tabSeen(WORKFORCE_TAB_KEY), openedAt: gmGet<number>(WORKFORCE_OPENED_KEY, 0), now, fresh: ADP_TAB_FRESH_MS });
  if (!openWorkforceNow({ ...s, shouldOpen })) return;
  gmSet(WORKFORCE_OPENED_KEY, now);
  gmOpenTab(WORKFORCE_URL); // the start page first, Pay & Tax Statements after the sign-in (goToPayPage)
}
// the live check of the contract with Fidelity (src/shared/contract.ts): the newest result per entry, for the panel and the viewer
const CONTRACT_KEY = 'accounts.contract';
/** the problem the stored contract report holds for this check, '' when none (a finding told once, when it changes) */
function lastProblem(id: string): string {
  try { return (JSON.parse(gmGet<string>(CONTRACT_KEY, '')) as Report).findings.find((f) => f.id === id)?.problem ?? ''; } catch { return ''; }
}
function report(checked: string[], findings: Finding[]): Report {
  const prev = (() => { try { return JSON.parse(gmGet<string>(CONTRACT_KEY, '')) as Report; } catch { return null; } })();
  const next = mergeReport(prev, { at: new Date().toISOString(), checked, findings });
  gmSet(CONTRACT_KEY, JSON.stringify(next));
  return next;
}

// what the pin says about a handed-over spreadsheet (pin.ts), read only: the Fidelity tab acts on it, the viewer tab reports it
function pinFor(id: string): PinStep {
  const pin = readPin(gmGet<unknown>(PIN_KEY, null));
  return pinStep({ pin: pin.id, declined: pin.declined, printsId: gmGet<{ id?: string } | null>(PRINTS_KEY, null)?.id ?? '', handoffId: id });
}

const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const onPositions = () => /\/portfolio\/positions/.test(location.pathname);

function download(name: string, data: string): void {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function loginHooks(site: Site = 'fidelity') {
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
function announceNotice(level: NoticeLevel, words: Word[], site: NoticeSite): void {
  const n = noticeOf(level, words, Date.now(), site);
  gmSet(NOTICE_LOG_KEY, JSON.stringify(recordNotice(parseNoticeLog(gmGet<string | null>(NOTICE_LOG_KEY, null)), n)));
  if (gmGet<boolean>(NOTIFY_KEY, false) !== true) return;
  gmSet(NOTICE_KEY, JSON.stringify(n));
}

/** a job that threw: orange when it failed on the site's side or on the way (shared/site-trouble.ts), else red */
function failedJob(job: Parameters<typeof jobFailed>[0], err: unknown, site: NoticeSite): void {
  if (sourceSide(err)) announceNotice('warning', jobTrouble(job, err), site);
  else announceNotice('error', jobFailed(job, err), site);
}

function onPortfolio(): void {
  beatFidelityTab();
  // a tab opened at Summary (the start page, entry.ts) goes on to Positions once it is signed in; Positions marks the tab
  let reachedAt = 0;
  try { reachedAt = Number(sessionStorage.getItem(REACHED_POSITIONS)) || 0; if (onPositions()) sessionStorage.setItem(REACHED_POSITIONS, String(Date.now())); } catch { /* no session storage */ }
  if (toPositions({ onPositions: onPositions(), reachedAt, openedAt: gmGet<number>(FIDELITY_OPENED_KEY, 0), now: Date.now() })) {
    gmSet(SENT_KEY, { at: Date.now() });
    location.href = POSITIONS_URL;
    return;
  }
  // one Fidelity tab leads (review FT8, fidelity-lead.ts): only it runs the due reads, the sheet queue and 👀; another tab
  // reads the grid it shows, keeps the copy and asks the lead for the rest
  const lead = tabLead({ get: (k) => gmGet<unknown>(k, null), set: (k, v) => { gmSet(k, v); }, del: gmDelete }, FIDELITY_LEAD_KEY, PAGE_ID, Date.now);
  lead.claim();
  window.addEventListener('pagehide', lead.release);
  const askLead = (more: { sets?: DataSet[]; due?: boolean; asked?: boolean }) => gmSet(FIDELITY_ASK_KEY, addAsk(gmGet<unknown>(FIDELITY_ASK_KEY, null), more, Date.now()));
  let lastRead = 0;
  let lastWrite = 0;
  let asked = false; // the next copy of the grid was asked for (a command of the viewer): taken at once, the sheet written at once
  let readDone = false; // a copy of the grid was taken on this page (the round trip goes back after it)
  const watching = () => gmGet<boolean>(WATCH_KEY, false) === true;
  // the stored copies, parsed once per stored string (memo.ts): read only for everyone below
  const datasetMemo = memoByRaw(parseDataset);
  const txnsMemo = memoByRaw(parseTxnStore);
  const storedDataset = () => datasetMemo.get(gmGet<string>(DATASET_KEY, ''));
  const storedTxns = () => txnsMemo.get(gmGet<string>(TXNS_KEY, ''));
  const taxMemo = memoByRaw(parseTaxStore);
  const storedTax = () => taxMemo.get(gmGet<string>(TAX_KEY, ''));
  // the transactions with the qualified marks of the stored tax info put on (shared/tax.ts): every fresh read comes
  // without them, so they are put on again after each one
  const withMarks = (store: TxnStore): TxnStore => {
    const tax = storedTax();
    const rows = tax ? markQualified(store.rows, tax.marks, tax.years) : store.rows;
    return rows === store.rows ? store : { ...store, rows };
  };
  // when the transactions were last read: the store's time or a later read that changed nothing (transactions-sync.ts)
  const txnsAt = () => lastTxnsRead(storedTxns(), gmGet<unknown>(TXNS_CHECKED_KEY, null));
  const notifying = () => gmGet<boolean>(NOTIFY_KEY, false) === true;
  const announce = (level: NoticeLevel, words: Word[]) => announceNotice(level, words, 'fidelity');
  const failJob = (job: Parameters<typeof jobFailed>[0], err: unknown) => failedJob(job, err, 'fidelity');
  // a finished job or an error, only while 🔔 is on: left for the viewer, a popup there (announceNotice). The words are
  // plain sentences with their values (shared/notice-words.ts; owner 2026-11-25: the glued panel lines were "very low
  // quality", and the popups "should support i18n"): the viewer says them in its language
  // the page to come back to after this visit of Positions (trip.ts)
  // right after the script's own login (its mark, used below): read and go on to the Summary
  const resumeMark = gmGet<{ at: number } | null>(RESUME_KEY, null);
  const resumed = !!resumeMark && Date.now() - resumeMark.at < RESUME_MAX_AGE_MS;
  const trip = onPositions() ? tripOfPositions(gmGet<unknown>(TRIP_KEY, null), resumed, Date.now()) : null;
  if (!trip) gmDelete(TRIP_KEY);
  const back = trip ? ` · back to ${pageName(trip.from)}` : '';

  // after a press of Refresh Positions the copy is asked for anyway: the page reader posts only a changed copy
  const refreshAndRead = () => {
    asked = true;
    const b = findRefreshButton(document);
    if (b) b.click(); else askGrid();
    setTimeout(() => { if (asked) askGrid(); }, FORCE_READ_MS);
  };
  // elsewhere: keep this page for the way back, open Positions (a fresh page reads by itself)
  const goPositions = () => {
    if (onPositions()) { asked = true; askGrid(); return; }
    const from = tripFrom(location.href);
    if (from) gmSet(TRIP_KEY, { from, at: Date.now() }); else gmDelete(TRIP_KEY);
    gmSet(SENT_KEY, { at: Date.now() });
    location.href = POSITIONS_URL;
  };
  // a sync (the viewer, 👀 every 10 minutes): on Positions its own refresh and a read, elsewhere the round trip
  const syncNow = () => { if (onPositions()) refreshAndRead(); else goPositions(); };

  const badge: Badge = audited(mountBadge(VERSION, (a) => {
    if (a === 'watch') gmSet(WATCH_KEY, !watching());
    if (a === 'notify') gmSet(NOTIFY_KEY, !notifying());
    if (a === 'json') { const saved = gmGet<string | null>(DATASET_KEY, null); if (saved) download(`accounts-${new Date().toISOString().slice(0, 10)}.json`, saved); }
    // Allow pins the spreadsheet that was shown, and only while the viewer still hands it over (a swap in between asks
    // again); every stored set is then written to it, so a new sheet fills without waiting for the next reads
    if (a === 'sheet-allow') {
      if (askedId && askedId === handoffSheet(gmGet<string | null>(GOOGLE_KEY, null))) {
        gmSet(PIN_KEY, allowPin(askedId));
        sheetsNote = `sheets: spreadsheet ${idTail(askedId)} allowed`;
        badge.sheets(sheetsNote);
        checkPin();
        void saveSets(DATA_SETS.slice());
      } else checkPin();
    }
    if (a === 'sheet-keep' && askedId) { gmSet(PIN_KEY, declinePin(readPin(gmGet<unknown>(PIN_KEY, null)), askedId)); checkPin(); }
  }, loginHooks(), 'fidelity', panelHooks()), () => `Fidelity ${pageName(location.href)}`, SCOPE_FIDELITY);
  followPanel(badge);
  badge.notifying(notifying());
  gmWatch(NOTIFY_KEY, () => badge.notifying(notifying()));
  const how = injectPageReader();
  if (how === 'failed') announce('warning', NO_READER);
  badge.status(how === 'failed' ? '!could not start the page reader (Tampermonkey: allow GM_addElement)' : onPositions() ? `waiting for the positions table…${back}` : 'open Positions, turn 👀 on or reload the viewer: the script reads by itself');

  // the fidelity_* tabs are written only from here (one way data flow, shared/sheets/sync.ts), by data set: summary and
  // positions after a read of the grid, summary after the daily values, transactions after their read. Each write
  // marks fidelity_updates and leaves a signal for the viewer, which then reads those sets back from the sheet. Without
  // a Google token the sets wait until the viewer hands one over
  let sheetsNote = '';
  // the last run of the queue put something new into the sheet: a notice then says so (notice-text.ts)
  let sheetsSaved = false;
  // the spreadsheet of the handoff against the pinned one (pin.ts): writes go only to the pinned id. The first handoff
  // after the update to the pin pins the sheet this script has been writing to (its prints) with no click; any other id
  // waits for Allow on this panel, and while it waits nothing is written at all: the token belongs to that handoff, and
  // writing on to the old sheet with it is not what the viewer asked for
  const sheetStep = (id: string): PinStep => {
    const step = pinFor(id);
    if (step !== 'adopt') return step;
    gmSet(PIN_KEY, allowPin(id));
    return 'write';
  };
  let askedId = ''; // the spreadsheet the panel asks about now
  const checkPin = (): PinStep => {
    const id = handoffSheet(gmGet<string | null>(GOOGLE_KEY, null));
    const step = id ? sheetStep(id) : 'idle';
    if (step !== 'ask' && step !== 'declined') {
      if (askedId) { askedId = ''; badge.askSheet(null); }
      return step;
    }
    askedId = id;
    const current = readPin(gmGet<unknown>(PIN_KEY, null)).id;
    badge.askSheet({ tail: idTail(id), current: current ? idTail(current) : '', declined: step === 'declined' });
    sheetsNote = step === 'ask'
      ? `sheets: the viewer hands over spreadsheet ${idTail(id)}: nothing is written until Allow on this panel`
      : `sheets: spreadsheet ${idTail(id)} was declined here: nothing is written`;
    badge.sheets(sheetsNote);
    // one notice per asked spreadsheet, kept in storage: the pages of a round trip and the other Fidelity tabs ask again
    // on the panel but do not ring again
    if (step === 'ask' && gmGet<string>(ASKED_KEY, '') !== id) {
      gmSet(ASKED_KEY, id);
      announce('warning', sheetWaitsAllow(idTail(id)));
    }
    return step;
  };
  const sheetsQueue = createSheetsQueue({
    ready: () => {
      const g = usableHandoff(gmGet<string | null>(GOOGLE_KEY, null), Date.now());
      return !!g && typeof GM_xmlhttpRequest === 'function' && sheetStep(g.spreadsheetId) === 'write';
    },
    waiting: () => {
      const step = checkPin();
      if (step === 'ask' || step === 'declined') return;
      sheetsNote = 'sheets: waiting for ☁️ in the viewer (it hands over the Google sign-in)'; badge.sheets(sheetsNote); announce('warning', SHEETS_WAITING);
    },
    failed: (err) => { sheetsNote = `sheets: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200); badge.sheets(sheetsNote); announce(sourceSide(err) ? 'warning' : 'error', sheetsFailed(err)); },
    write: async (sets) => {
      const g = usableHandoff(gmGet<string | null>(GOOGLE_KEY, null), Date.now());
      if (!g || typeof GM_xmlhttpRequest !== 'function') throw new Error('no Google sign-in');
      if (sheetStep(g.spreadsheetId) !== 'write') throw new Error(`spreadsheet ${idTail(g.spreadsheetId)} waits for Allow on this panel`);
      // the store goes out with the time of the last read, as it did when every read stored the whole store again
      const store = storedTxns();
      const at = txnsAt();
      const data = { ds: storedDataset(), store: store && at !== store.at ? { ...store, at } : store };
      // prints belong to one spreadsheet: a new one gets every set (writeKept)
      const done = await writeKept(sets, data, g, gmFetch(GM_xmlhttpRequest), { get: () => gmGet<KeptPrints | null>(PRINTS_KEY, null), set: (k) => { gmSet(PRINTS_KEY, k); } }, VERSION);
      // the viewer is told only when something new is in the sheet
      if (done.length) gmSet(SHEETS_KEY, JSON.stringify({ at: Date.now(), sets: done }));
      sheetsSaved = done.length > 0;
      sheetsNote = done.length ? `sheets: ${done.join(', ')} written` : 'sheets: nothing new';
      badge.sheets(`${sheetsNote} ${time()}`);
    },
  });
  // queue these sets and tell whether this run saved something new to the sheet (a notice is then titled "Google Sheets updated")
  // a tab that does not lead hands the sets to the lead and reports nothing saved (the lead's own notice says it)
  const saveSets = async (sets: DataSet[]): Promise<boolean> => {
    if (!lead.leads()) { askLead({ sets }); badge.sheets(`sheets: ${sets.join(', ')} handed to the Fidelity tab that leads ${time()}`); return false; }
    sheetsSaved = false;
    await sheetsQueue.add(sets);
    return sheetsSaved;
  };
  checkPin();
  gmWatch(GOOGLE_KEY, () => { checkPin(); void sheetsQueue.retry(); });
  // Allow or decline in another Fidelity tab
  gmWatch(PIN_KEY, () => { checkPin(); void sheetsQueue.retry(); });

  // the accounts of the login that is signed in on this page (here.ts): the API reads ask only for these
  const here = () => accountsHere(storedDataset()?.accounts ?? [], readSidebar(document));
  const readAt = (kind: ReadKind) => oldestRead(readsOf(gmGet<unknown>(READS_KEY, null)), here(), kind);
  // each account read is a line of its own in the audit (owner 2026-12-07: "accounts row which will be specifying what
  // acount data is related to"), a failed one with its reason; its number stays in this browser, the viewer names it
  const READ_ACTIONS: Partial<Record<ReadKind, string>> = { history: 'daily values', txns: 'transactions', tax: 'qualified dividends', taxSummary: 'tax summary' };
  const wasRead = (accounts: Account[], kind: ReadKind, failed: Record<string, string> = {}) => {
    gmSet(READS_KEY, markRead(readsOf(gmGet<unknown>(READS_KEY, null)), accounts, kind, new Date().toISOString()));
    const action = READ_ACTIONS[kind];
    if (action) accounts.forEach((a) => act(`Fidelity ${pageName(location.href)}`, fidelityScope(a.number), action, a.number in failed ? 'failed' : 'ok', failed[a.number] ?? ''));
  };

  // the daily values for the chart (BalanceHistory): 3Y the first time, then 1M
  const syncHistory = async () => {
    try {
      const stored = storedDataset();
      const mine = here();
      if (!stored || !mine.length) return;
      const seen: Finding[] = [];
      const fresh = await readHistory(mine, stored.history, async (url, body) => { const json = await pagePost(url, body); seen.push(...checkBalanceHistory(json)); return json; });
      report(['balanceHistory'], seen.slice(0, 1));
      const latest = storedDataset() ?? stored;
      gmSet(DATASET_KEY, JSON.stringify({ ...latest, history: mergeHistory(latest.history, fresh), historyAt: new Date().toISOString() }));
      wasRead(mine, 'history');
      const line = `daily values: ${Object.keys(fresh).length} of ${mine.length} accounts`;
      badge.status(`${line} · ${time()}`);
      const saved = await saveSets(['summary']);
      announce(seen.length ? 'error' : 'ok', seen.length ? fidelityChanged([seen[0]!.problem]) : balancesRead(Object.keys(fresh).length, mine.length, saved));
    } catch (err) {
      const line = `daily values: ${err instanceof Error ? err.message : String(err)}`;
      badge.status(`!${line}`);
      failJob('balances', err);
    }
  };

  // the transactions history: `full` (10 days again) or `recent` (yesterday and today, 👀 in the session)
  const syncTransactions = async (plan: 'full' | 'recent') => {
    try {
      const stored = storedDataset();
      const mine = here();
      if (!stored || !mine.length) return;
      badge.status(`transactions: reading${plan === 'recent' ? ' the last days' : ''}…`);
      const now = new Date();
      const today = nyDay(now);
      const kept = storedTxns();
      const before = kept ?? EMPTY_STORE;
      // an account whose rows lack the fields added later is read once more from its first day (transactions-sync.ts)
      const fieldsDone = gmGet<unknown>(TXNS_FIELDS_KEY, null);
      const again = needRefill(mine, fieldsDone);
      // every answer is checked against the contract (shared/contract.ts transactions.posted) on its way
      const seen: Finding[] = [];
      const read = await readTransactions(mine, refill(before, again), stored.history, today, async (url, body) => { const json = await pagePost(url, body); seen.push(...checkTransactions(json)); return json; }, plan === 'recent' ? RECENT_DAYS : OVERLAP_DAYS);
      report(['transactions.posted'], seen.slice(0, 1));
      if (seen.length) announce('error', fidelityChanged([seen[0]!.problem]));
      if (again.length) gmSet(TXNS_FIELDS_KEY, refilled(fieldsDone, again, read.failed));
      const store = withMarks(read.store);
      const failed = read.failed;
      // why each account failed, the number masked to its last 4 (a notice can be seen over the shoulder)
      const why = failed.map((n) => `…${n.slice(-4)}: ${read.reasons[n] ?? 'unknown'}`);
      // nothing new (the usual 👀 read): only its time is kept, not the whole store again (sameTxns). A changed store is
      // stored, and its object stands for the stored string (it is plain JSON data, a parse of the string equals it)
      if (kept && sameTxns(kept, store)) gmSet(TXNS_CHECKED_KEY, store.at);
      else {
        const raw = JSON.stringify(store);
        gmSet(TXNS_KEY, raw);
        txnsMemo.prime(raw, store);
      }
      const failedWhy: Record<string, string> = {};
      failed.forEach((n) => { failedWhy[n] = read.reasons[n] ?? 'unknown'; });
      wasRead(mine, 'txns', failedWhy);
      if (plan === 'full') { wasRead(mine, 'txnsFull', failedWhy); gmSet(TXNS_PARSER_KEY, PARSER); }
      const added = store.rows.length - before.rows.length;
      const line = `transactions: ${store.rows.length} rows${added > 0 ? `, ${added} new` : ''}${failed.length ? `, ${failed.length} accounts failed` : ''}`;
      badge.status(`${failed.length ? '!' : ''}${line} · ${time()}${why.length ? `\n${why.join('\n')}` : ''}`);
      // the sheet gets a copy only when its content changed (the prints in writeSets)
      const saved = await saveSets(['transactions']);
      // a recent read speaks only when something came or failed, so 👀 does not ring every 10 minutes for nothing
      if (failed.length) announce(why.every((w) => sourceSide(w)) ? 'warning' : 'error', transactionsFailed(failed.length, why));
      else if (plan === 'full' || added > 0) announce('ok', transactionsRead(store.rows.length, added));
    } catch (err) {
      const line = `transactions: ${err instanceof Error ? err.message : String(err)}`;
      badge.status(`!${line}`);
      failJob('transactions', err);
    }
  };

  // which dividends are qualified (shared/tax.ts): Fidelity's tax info of every account on this page, once a day: the
  // current year each time, an earlier year once (yearsToRead). The marks are kept and put on the stored transactions;
  // the sheet gets them with that set
  const syncTax = async () => {
    try {
      const mine = here();
      if (!mine.length) return;
      const today = nyDay(new Date());
      const txns = storedTxns();
      // the first year with a transaction of these accounts; with no history yet, this year alone
      const numbers = new Set(mine.map((a) => a.number));
      const firstRow = txns?.rows.find((r) => numbers.has(r.account));
      let tax: TaxStore = storedTax() ?? { version: 2, at: '', years: {}, marks: {} };
      const years = yearsToRead(firstRow ? Number(firstRow.date.slice(0, 4)) : Number(today.slice(0, 4)), today, mine, tax.years);
      let listed = 0;
      for (const year of years) {
        const fresh = parseTaxDetail(await pagePost(TAX_DETAIL_URL, taxRequest(mine, year)));
        listed += Object.keys(fresh).length;
        tax = { version: 2, at: new Date().toISOString(), years: withYear(tax.years, mine, year), marks: mergeMarks(tax.marks, fresh, mine, year) };
      }
      const raw = JSON.stringify(tax);
      gmSet(TAX_KEY, raw);
      taxMemo.prime(raw, tax);
      wasRead(mine, 'tax');
      const kept = storedTxns();
      const marked = kept ? withMarks(kept) : null;
      const changed = !!kept && !!marked && marked !== kept;
      if (changed) {
        const rawTxns = JSON.stringify(marked);
        gmSet(TXNS_KEY, rawTxns);
        txnsMemo.prime(rawTxns, marked);
      }
      badge.status(`qualified dividends: ${listed} payments of ${years.join(', ')} · ${time()}`);
      // it speaks only when a mark changed, so the daily read does not ring for nothing
      if (changed) announce('ok', taxRead(listed, await saveSets(['transactions'])));
    } catch (err) {
      badge.status(`!qualified dividends: ${err instanceof Error ? err.message : String(err)}`);
      failJob('tax', err);
    }
  };

  // the beta of every held symbol once a day (beta-sync.ts: Fidelity's screeners and price history, reads only). A run
  // that found nothing is tried again at most once an hour in this tab
  let betasTried = 0;
  const syncBetas = async () => {
    if (Date.now() - betasTried < 60 * 60 * 1000 || typeof GM_xmlhttpRequest !== 'function') return;
    betasTried = Date.now();
    try {
      const stored = storedDataset();
      if (!stored || !stored.positions.length) return;
      badge.status('beta: reading…');
      const run = await readBetas(stored, stored.betas, betaRequest(gmFetch(GM_xmlhttpRequest)), new Date());
      report(['betas.stock', 'betas.etf', 'betas.chart'], run.problems);
      // saved when today brought something (or there is nothing to ask): a run that found nothing tries again later
      let saved = false;
      if (run.today || !run.asked) {
        const latest = storedDataset() ?? stored;
        gmSet(DATASET_KEY, JSON.stringify({ ...latest, betas: run.betas, betasAt: new Date().toISOString() }));
        saved = await saveSets(['betas']);
      }
      const line = `beta: ${run.found} of ${run.held}${run.problems.length ? ` (${run.problems.map((p) => p.id).join(', ')} failed)` : ''}`;
      badge.status(`${run.problems.length ? '!' : ''}${line} · ${time()}`);
      announce(run.problems.length ? 'error' : 'ok', run.problems.length ? betasFailed(run.found, run.held, run.problems.map((p) => p.id)) : betasRead(run.found, run.held, saved));
    } catch (err) {
      const line = `beta: ${err instanceof Error ? err.message : String(err)}`;
      badge.status(`!${line}`);
      failJob('betas', err);
    }
  };

  // the price ranges 1W to 10Y of held funds once a day (ranges-sync.ts: Fidelity's price history, a GET per 5 funds,
  // reads only). A run that found nothing is tried again at most once an hour in this tab
  let rangesTried = 0;
  const syncRanges = async () => {
    if (Date.now() - rangesTried < 60 * 60 * 1000 || typeof GM_xmlhttpRequest !== 'function') return;
    rangesTried = Date.now();
    try {
      const stored = storedDataset();
      if (!stored || !stored.positions.length) return;
      badge.status('price ranges: reading…');
      const run = await readRanges(stored, stored.ranges, rangesRequest(gmFetch(GM_xmlhttpRequest)), new Date());
      report(['ranges.chart'], run.problems);
      // saved when today brought something or every request was answered (a fund with no history at all is not asked
      // again every hour); a run whose every request failed tries again in an hour
      let saved = false;
      if (run.today || !run.problems.length) {
        const latest = storedDataset() ?? stored;
        gmSet(DATASET_KEY, JSON.stringify({ ...latest, ranges: run.ranges, rangesAt: new Date().toISOString() }));
        saved = await saveSets(['ranges']);
      }
      const line = `price ranges: ${run.found} of ${run.asked} funds${run.problems.length ? ` (${run.problems.map((p) => p.id).join(', ')} failed)` : ''}`;
      badge.status(`${run.problems.length ? '!' : ''}${line} · ${time()}`);
      announce(run.problems.length ? 'error' : 'ok', run.problems.length ? rangesFailed(run.found, run.asked, run.problems.map((p) => p.id)) : rangesRead(run.found, run.asked, saved));
    } catch (err) {
      const line = `price ranges: ${err instanceof Error ? err.message : String(err)}`;
      badge.status(`!${line}`);
      failJob('ranges', err);
    }
  };

  // Fidelity's investment results (shared/performance.ts): once a day, per account, the Performance page's own request
  let perfTried = 0;
  const syncPerformance = async () => {
    if (Date.now() - perfTried < 60 * 60 * 1000) return;
    perfTried = Date.now();
    try {
      const stored = storedDataset();
      const mine = here();
      if (!stored || !mine.length) return;
      badge.status('investment results: reading…');
      const fresh = parsePerf(await pagePost(PERF_FLOW_URL, perfRequest(mine)));
      const n = Object.keys(fresh.accounts).length;
      if (!n) throw new Error('the answer named no account');
      const latest = storedDataset() ?? stored;
      gmSet(DATASET_KEY, JSON.stringify({ ...latest, performance: { asOf: fresh.asOf, accounts: { ...(latest.performance?.accounts ?? {}), ...fresh.accounts } }, performanceAt: new Date().toISOString() }));
      const saved = await saveSets(['performance']);
      badge.status(`investment results: ${n} accounts, as of ${fresh.asOf} · ${time()}`);
      announce('ok', perfRead(n, fresh.asOf, saved));
    } catch (err) {
      badge.status(`!investment results: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200));
      failJob('performance', err);
    }
  };

  // Fidelity's Tax Info YTD summary (shared/tax-summary.ts): the 1099 boxes and the gains of the taxable accounts on
  // this page (a Roth or another retirement account gets no 1099), one request a year for all of them (taxYearsToRead).
  // Due every hour and after a read of Positions, never within 5 minutes of the last read or try (taxSummaryDue)
  let taxSummaryTried = 0;
  const taxSummaryMine = () => here().filter(taxable);
  const taxSummaryNext = (): boolean => {
    // the oldest last read among the taxable accounts of this page (the others are never read, so never marked)
    const at = oldestRead(readsOf(gmGet<unknown>(READS_KEY, null)), taxSummaryMine(), 'taxSummary');
    const stored = at ? Date.parse(at) : NaN;
    const last = Math.max(Number.isNaN(stored) ? 0 : stored, taxSummaryTried);
    const grid = Date.parse(storedDataset()?.builtAt ?? '');
    return taxSummaryDue(last || null, Number.isNaN(grid) ? null : grid, Date.now());
  };
  const syncTaxSummary = async () => {
    const mine = taxSummaryMine();
    if (!mine.length) return;
    taxSummaryTried = Date.now();
    try {
      const stored = storedDataset();
      if (!stored) return;
      badge.status('tax summary: reading…');
      const years = taxYearsToRead(nyDay(new Date()));
      let summary = stored.taxSummary;
      let n = 0;
      for (const y of years) {
        const fresh = parseTaxSummary(await pagePost(TAX_SUMMARY_URL, taxSummaryRequest(mine, y)));
        const read = Object.keys(fresh.accounts).length;
        if (!read) throw new Error(`the answer of ${y} named no account`);
        n = Math.max(n, read);
        summary = withTaxYear(summary, fresh.year || String(y), fresh.accounts);
      }
      const latest = storedDataset() ?? stored;
      gmSet(DATASET_KEY, JSON.stringify({ ...latest, taxSummary: summary, taxSummaryAt: new Date().toISOString() }));
      wasRead(mine, 'taxSummary');
      const saved = await saveSets(['taxes']);
      badge.status(`tax summary: ${n} accounts, ${years.join(', ')} · ${time()}`);
      // it speaks the first time and when the sheet got new numbers, so a read every hour or after each read of
      // Positions does not ring for nothing
      if (saved || !stored.taxSummary) announce('ok', taxSummaryRead(n, years.join(', '), saved));
    } catch (err) {
      badge.status(`!tax summary: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200));
      failJob('taxSummary', err);
    }
  };

  // the API reads, one after the other when schedule.ts says they are due: on any portfolio page (they need no grid),
  // a few seconds after it opens, after each read of the grid and every 5 minutes while the page stays open
  let dueBusy = false;
  const runDue = async (asked = false) => {
    if (dueBusy || !lead.leads()) return;
    // nothing to ask while the page shows no account of the stored copy (another login before its first Positions read)
    if (!here().length) return;
    dueBusy = true;
    try {
      if (historyDue(readAt('history'), new Date())) await syncHistory();
      // a full read also when an account still waits for its one read from the first day (the fields added later), and
      // when the stored rows were read by an older parser (transactions-sync.ts PARSER)
      const plan = txnsPlan(readAt('txns'), readAt('txnsFull'), new Date(), watching(), asked) ?? (needRefill(here(), gmGet<unknown>(TXNS_FIELDS_KEY, null)).length || parserBehind(gmGet<unknown>(TXNS_PARSER_KEY, null)) ? 'full' : null);
      if (plan) await syncTransactions(plan);
      // after the transactions: the marks go on rows that have their CUSIP
      if (taxDue(readAt('tax'), new Date())) await syncTax();
      if (betasDue(storedDataset(), new Date())) await syncBetas();
      if (rangesDue(storedDataset(), new Date())) await syncRanges();
      if (perfDue(storedDataset(), new Date())) await syncPerformance();
      if (taxSummaryMine().length && taxSummaryNext()) await syncTaxSummary();
    } finally {
      dueBusy = false;
    }
  };
  setTimeout(() => void runDue(), 3000);
  setInterval(() => void runDue(), DUE_TICK_MS);
  // the lead takes what another tab asked: at once when asked, when it becomes the lead, and at its 30 s beat
  const takeAsk = () => {
    if (!lead.leads()) return;
    const raw = gmGet<unknown>(FIDELITY_ASK_KEY, null);
    if (raw === null) return;
    gmDelete(FIDELITY_ASK_KEY);
    const ask = askOf(raw, Date.now());
    if (!ask) return;
    if (ask.sets.length) void saveSets(ask.sets);
    if (ask.due) void runDue(ask.asked);
  };
  gmWatch(FIDELITY_ASK_KEY, takeAsk);
  setTimeout(takeAsk, 500);
  setInterval(() => { lead.claim(); takeAsk(); }, 30_000);

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.source !== PAGE_TAG) return;
    if (e.data.type === 'error') {
      badge.status(`!page reader: ${String(e.data.message)}`);
      report(['grid.api'], [{ id: 'grid.api', level: 'error', problem: String(e.data.message).slice(0, 200) }]);
      announce('error', jobFailed('page', String(e.data.message)));
      return;
    }
    if (e.data.type !== 'grid' || typeof e.data.json !== 'string') return;
    const now = Date.now();
    const wasAsked = asked || e.data.forced === true;
    const first = lastRead === 0;
    if (!acceptRead({ asked: wasAsked, watching: watching(), now, lastRead })) return;
    lastRead = now;
    asked = false;
    if (first) loginWorked('fidelity');
    try {
      const rows = JSON.parse(e.data.json) as GridRow[];
      const ds = buildDataset({ rows, sidebar: readSidebar(document), asOf: readAsOf(document), builtAt: new Date().toISOString() });
      // the rows of each account against its total (review FT5): a warning, the read is still stored
      const gaps = reconcile(ds);
      ds.warnings.push(...gaps);
      const r = report(GRID_CHECKS, checkGridRows(rows).concat(checkPage(document, onPositions()), gaps.map((problem): Finding => ({ id: 'grid.total', level: 'warning', problem }))));
      // only what this read checked: a finding of another page (an old sign-in one) is not a change of the grid
      const mine = findingsOf(r.findings, GRID_CHECKS);
      // Fidelity's own outage banner on the page: a temporary problem of the source, never "Fidelity changed"
      const outage = outageText(document.body ? document.body.innerText : '');
      const broken = outage ? [] : mine.filter((f) => f.level === 'error');
      // a read whose rows cannot be trusted (a field gone, percents in other units) is kept out of the stored copy and the sheet
      const store = shouldStore(mine);
      if (outage) badge.sheets(`Fidelity: ${outage}`);
      if (broken.length) badge.sheets(`!Fidelity changed: ${broken.map((f) => f.id).join(', ')} (details in ⚙️ of the viewer)`);
      if (store) {
        const merged = mergeDatasets(storedDataset(), ds);
        gmSet(DATASET_KEY, JSON.stringify(merged));
        gmSet(RUN_KEY, JSON.stringify({ status: 'done', at: Date.now(), accounts: merged.accounts.length, positions: merged.positions.length, message: ds.asOf }));
      } else {
        gmSet(RUN_KEY, JSON.stringify({ status: 'failed', at: Date.now(), message: `Fidelity changed: ${mine.filter((f) => f.level === 'error').map((f) => f.id).join(', ')}` }));
      }
      const line = `read: ${ds.accounts.length} accounts, ${ds.positions.length} positions`;
      badge.status(`${line} · ${time()}${watching() ? ' · watching' : ''}${back}${ds.asOf ? `\n${ds.asOf}` : ''}`);
      const write = store && sheetsDue({ asked: wasAsked, watching: watching(), now, lastWrite });
      if (write) lastWrite = now;
      // a sync or the first read of a page is a job worth a notice; the reads of 👀 between them (every 30 s) are not
      const told = wasAsked || first;
      void (async () => {
        const saved = write ? await saveSets(setsAfterRead(told)) : false;
        if (outage) {
          if (Date.now() - gmGet<number>(VIEW_NOTICE_KEY, 0) >= OUTAGE_NOTICE_GAP_MS) { gmSet(VIEW_NOTICE_KEY, Date.now()); announce('warning', siteOutage('Fidelity', outage)); }
        } else if (broken.length) announce('error', fidelityChanged(brokenProblems(mine)));
        else if (mine.some((f) => f.id === 'grid.view') && Date.now() - gmGet<number>(VIEW_NOTICE_KEY, 0) >= VIEW_NOTICE_GAP_MS) {
          gmSet(VIEW_NOTICE_KEY, Date.now());
          announce('warning', VIEW_MISSING);
        }
        else if (told) announce('ok', positionsRead(ds.accounts.length, ds.positions.length, saved));
        readDone = true;
      })();
      if (lead.leads()) void runDue(told); else askLead({ due: true, asked: told });
    } catch (err) {
      const line = `read failed: ${err instanceof Error ? err.message : String(err)}`;
      badge.status(`!${line}`);
      failJob('positions', err);
      readDone = true;
    }
  });

  // the way back (trip.ts): after the read, once the sheet write and the due reads are done, or after 3 minutes anyway
  if (trip) {
    const timer = setInterval(() => {
      if (!backNow({ trip, now: Date.now(), read: readDone, busy: dueBusy || sheetsQueue.busy() })) return;
      clearInterval(timer);
      gmDelete(TRIP_KEY);
      if (!readDone) announce('error', NO_POSITIONS);
      location.href = trip.from;
    }, 1000);
  } else if (onPositions()) {
    // no trip: after a read the Summary, unless the owner opened or used this page by hand in the last 10 minutes
    let handAt = handAtLoad(gmGet<unknown>(SENT_KEY, null), Date.now());
    gmDelete(SENT_KEY);
    const byHand = (e: Event) => { if (e.isTrusted) handAt = Date.now(); };
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, byHand, { capture: true, passive: true }));
    const timer = setInterval(() => {
      if (!backToSummary({ now: Date.now(), handAt, read: readDone, busy: dueBusy || sheetsQueue.busy() })) return;
      clearInterval(timer);
      location.href = SUMMARY_URL;
    }, 1000);
  }

  // 👀 Watch: every 10 minutes a sync, the same as the viewer's (owner 2026-11-25: "each 10 minutes
  // switch, do and go back"): on Positions the page's own Refresh Positions and a read, elsewhere the round trip
  let refreshTimer: ReturnType<typeof setInterval> | null = null;
  const applyWatch = () => {
    const on = watching();
    badge.watching(on);
    // no jump to Positions and no refresh when a page opens or reloads (owner 2026-11-24); the first sync comes 10
    // minutes after the page opened, then every 10 minutes at any hour (owner 2026-12-02: no market hours in the logic)
    if (on && !refreshTimer) refreshTimer = setInterval(() => { if (lead.leads()) syncNow(); }, WATCH_REFRESH_MS);
    if (!on && refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
  };
  applyWatch();
  gmWatch(WATCH_KEY, applyWatch);

  // ⬇ Sync in the viewer (and each viewer reload): this tab was opened (or is reused) for it
  const takeCommand = (raw: unknown) => {
    const now = Date.now();
    if (!freshCommand(raw, now)) return;
    gmDelete(COMMAND_KEY);
    // sync commands at least 10 seconds apart (command.ts: a page of the viewer's origin could post them in a loop)
    if (!syncAllowed(gmGet<unknown>(SYNC_AT_KEY, null), now)) { badge.status('sync asked again within 10 seconds: skipped, reload the viewer once more'); return; }
    gmSet(SYNC_AT_KEY, now);
    badge.status('sync asked from the viewer: reading the positions…');
    syncNow();
  };
  takeCommand(gmGet<string | null>(COMMAND_KEY, null));
  gmWatch(COMMAND_KEY, takeCommand);
  // back after the script's login (or a login with a sync waiting): read Positions, then the Summary
  if (resumeMark) {
    gmDelete(RESUME_KEY);
    if (resumed) goPositions();
  }
}

// the login page renders its form a little after load: wait until a field shows before judging it
const fieldsReady = (): boolean => fieldsShown(document);

// the sign-in page of Fidelity or of the ADP 401k: the saved login of that site is typed when it is allowed
function onLogin(site: Site = 'fidelity'): void {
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

// Viewer page (GitHub Pages or the dev server): mark the page and hand over the data, now and on every change
function onViewer(): void {
  document.documentElement.dataset.accountsUserscript = VERSION;
  // the viewer tab seen last takes the focus back after a sign-in that came to the front by itself (onLogin, loginWorked)
  const me = Math.random().toString(36).slice(2);
  const seen = () => { if (!document.hidden) gmSet(VIEWER_SEEN_KEY, { id: me, at: Date.now() }); };
  seen();
  document.addEventListener('visibilitychange', seen);
  window.addEventListener('focus', seen);
  // a viewer that closes drops its mark, so another open viewer takes over the timer below
  window.addEventListener('pagehide', () => { if (gmGet<{ id?: string } | null>(VIEWER_SEEN_KEY, null)?.id === me) gmDelete(VIEWER_SEEN_KEY); });
  // 👀 on keeps a mykplan tab open (owner 2026-12-07: "you must always do refreshes and keep it open active"): a tab
  // closed meanwhile opens again in the background once no ADP tab beat for ADP_TAB_FRESH_MS and none was opened in the
  // last ADP_OPEN_GAP_MS (openAdpTab, adp-sync.ts shouldOpenTab); until then only the viewer's 👀 or reload opened it
  setInterval(() => {
    if (gmGet<boolean>(WATCH_KEY, false) !== true || !viewerOpens(gmGet<unknown>(VIEWER_SEEN_KEY, null), me)) return;
    const seenAt = tabSeen(ADP_TAB_KEY);
    if (!openAdpTab()) return;
    const ago = seenAt ? `the last mykplan tab beat ${Math.round((Date.now() - seenAt) / 60_000)} min ago` : 'no mykplan tab was open';
    act('viewer', SCOPE_401K, 'mykplan tab opened again', 'ok', `${ago}: opened in the background (👀 on)`);
  }, 60_000);
  gmWatch(FOCUS_BACK_KEY, (raw) => {
    const last = gmGet<{ id: string } | null>(VIEWER_SEEN_KEY, null);
    if (focusBackDue(raw as { at: number } | null, Date.now()) && last?.id === me) { try { window.focus(); } catch { /* no grant */ } }
  });
  const post = (type: string, json: unknown) => { if (typeof json === 'string') window.postMessage({ type, json }, location.origin); };
  // `chosen`: the owner switched 👀 on or off at least once (here, on the Fidelity badge or in the viewer); the viewer
  // then never switches it on by itself (owner 2026-11-24: "do not want if it was disabled previously")
  const postWatch = () => post('accounts:watch', JSON.stringify({ on: gmGet<boolean>(WATCH_KEY, false) === true, chosen: gmGet<boolean | null>(WATCH_KEY, null) !== null }));
  // 🔔 on or off (shared/notice.ts), and each new notice of the Fidelity tab for the popup
  const postNotify = () => post('accounts:notify', JSON.stringify({ on: gmGet<boolean>(NOTIFY_KEY, false) === true }));
  // each saved login as the viewer may know it: saved or not, the user name masked, auto login on or off, refused or not
  const postLogins = () => post('accounts:logins', JSON.stringify(Object.fromEntries((['fidelity', 'adp'] as const).map((s) => {
    const h = loginHooks(s);
    const u = h.saved();
    return [s, { saved: !!u, user: u ? maskUser(u) : null, auto: h.auto(), refused: !!gmGet<number>(KEYS[s].refused, 0) }];
  }))));
  // the last notice of each kind for the notifications map (shared/notice-log.ts): status of the jobs, no data; a log
  // dropped (Clear map, Full reset) goes over as an empty one
  const postNoticeLog = () => post('accounts:notice-log', gmGet<string | null>(NOTICE_LOG_KEY, null) ?? '{}');
  // the audit of the script's actions (shared/action-log.ts) for ⚙️ Settings, again at every change (in real time)
  const postActionLog = () => post('accounts:action-log', gmGet<string | null>(ACTION_LOG_KEY, null) ?? '{}');
  // a handed-over spreadsheet that waits for Allow (or was declined) on the Fidelity panel (pin.ts): status only, the tail
  // of the id, so the viewer can say where to confirm. A sheet the Fidelity tab will pin by itself (adopt) does not wait
  const postPin = () => {
    const id = handoffSheet(gmGet<string | null>(GOOGLE_KEY, null));
    const step = pinFor(id);
    post('accounts:sheet-pin', JSON.stringify(step === 'ask' || step === 'declined' ? { waiting: step, tail: idTail(id) } : { waiting: null }));
  };
  window.addEventListener('message', (e) => {
    // a message the browser delivered (postMessage), never an event a page script built and dispatched itself
    if (!e.isTrusted) return;
    if (e.origin !== location.origin || !e.data) return;
    // the Google token after ☁️ and each silent renew: the Fidelity tab writes the fidelity_* tabs with it, to the pinned
    // spreadsheet only (a page of this origin may post another id: it waits for Allow on Fidelity, pin.ts)
    if (e.data.type === 'accounts:google' && typeof e.data.json === 'string') { gmSet(GOOGLE_KEY, e.data.json); postPin(); }
    if (e.data.type === 'accounts:command' && e.data.mode === 'sync') {
      gmSet(COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      gmSet(ADP_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      // an open Workforce tab reads at the same time (owner 2026-12-03: "refresh will be done for all 3 sites
      // simultaneously"); a closed one opens again only after mykplan signed in (onMykplan)
      gmSet(WORKFORCE_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: Date.now() }));
      // a reload while 👀 is on and no mykplan tab is open opens one in the background: it takes the command on load
      // (owner 2026-11-30: "why we dont do a refresh for adp site on viewer refresh?")
      if (fromThisPage(e) && gmGet<boolean>(WATCH_KEY, false) === true) { openAdpTab(); openFidelityTab(); }
    }
    // the viewer opens a site tab at its start page (entry.ts): the same mark as the script's own openings
    if (e.data.type === OPENED_MESSAGE && fromThisPage(e)) {
      if (e.data.site === 'fidelity') gmSet(FIDELITY_OPENED_KEY, Date.now());
      if (e.data.site === 'adp') gmSet(ADP_OPENED_KEY, Date.now());
    }
    if (e.data.type === 'accounts:watch-set' && typeof e.data.on === 'boolean') {
      gmSet(WATCH_KEY, e.data.on);
      // 👀 on opens both sources (owner 2026-11-30: "by clicking on eyes I want to open both tabs"): the viewer opens
      // Fidelity, the script opens mykplan in the background when no mykplan tab is open
      if (e.data.on && fromThisPage(e)) openAdpTab(true);
    }
    if (e.data.type === 'accounts:notify-set' && typeof e.data.on === 'boolean') gmSet(NOTIFY_KEY, e.data.on);
    if (e.data.type === 'accounts:request') { post('accounts:run', gmGet(RUN_KEY, null)); post('accounts:contract', gmGet(CONTRACT_KEY, null)); }
    // Full reset in the viewer: the script forgets its copy of the data, the last read and the Google token (the
    // Fidelity login stays: 🔑 on Fidelity manages it). The spreadsheet pin (PIN_KEY) and the time of the last sync command
    // stay too: any page of this origin can post this message, so a reset must not open the way to another sheet. With
    // the prints gone the next handoff cannot be adopted either: the same sheet as the pin writes on, another one asks
    if (e.data.type === 'accounts:forget') [DATASET_KEY, RUN_KEY, GOOGLE_KEY, COMMAND_KEY, RESUME_KEY, WATCH_KEY, CONTRACT_KEY, TXNS_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_PARSER_KEY, TAX_KEY, SHEETS_KEY, PRINTS_KEY, TRIP_KEY, SENT_KEY, NOTIFY_KEY, NOTICE_KEY, NOTICE_LOG_KEY, ACTION_LOG_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY, READS_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY].forEach(gmDelete);
    if (e.data.type === 'accounts:hello') { post('accounts:login', JSON.stringify({ saved: !!gmGet<Login | null>(LOGIN_KEY, null) })); postLogins(); postWatch(); postNotify(); postPin(); postNoticeLog(); postActionLog(); }
    // Clear map on the notifications map: the log alone goes, from this page only (any page of this origin can post)
    if (e.data.type === 'accounts:notice-log-clear' && fromThisPage(e)) gmDelete(NOTICE_LOG_KEY);
    // the logins are set up in the viewer (owner 2026-11-30: "setup everything inside our viewer and not spread different
    // settings between different sites") and kept here, in Tampermonkey storage: the viewer hands one over once and keeps
    // nothing; it gets back only "saved or not" and a masked user name. Only this page itself may hand one over: a page of
    // another app on this origin that frames the viewer posts from another window and is not listened to
    const site: Site | null = e.data.site === 'fidelity' || e.data.site === 'adp' ? e.data.site : null;
    if (site && fromThisPage(e)) {
      const hooks = loginHooks(site);
      if (e.data.type === 'accounts:login-set' && typeof e.data.user === 'string' && typeof e.data.pass === 'string' && e.data.user && e.data.pass) hooks.save(e.data.user, e.data.pass);
      if (e.data.type === 'accounts:login-forget') hooks.forget();
      if (e.data.type === 'accounts:login-auto' && typeof e.data.on === 'boolean') hooks.setAuto(e.data.on);
      // answer each change at once: a login saved again with the same values changes no stored value, so no watcher
      // fires, and the viewer would never see its Save confirmed
      if (/^accounts:login-(set|forget|auto)$/.test(String(e.data.type))) postLogins();
    }
    if (e.data.type === 'accounts:panel-set' && typeof e.data.on === 'boolean') gmSet(PANEL_KEY, e.data.on);
  });
  // no data crosses this bridge (one way data flow): only the signal that the sheet has new sets, the viewer reads them
  // from the sheet; the run state, the login yes or no, 👀 and the contract report are status, not data
  gmWatch(SHEETS_KEY, (v) => post('accounts:sheets', v));
  post('accounts:run', gmGet(RUN_KEY, null));
  post('accounts:login', JSON.stringify({ saved: !!gmGet<Login | null>(LOGIN_KEY, null) }));
  gmWatch(RUN_KEY, (v) => post('accounts:run', v));
  gmWatch(LOGIN_KEY, (v) => post('accounts:login', JSON.stringify({ saved: !!v })));
  const postPanel = () => post('accounts:panel', JSON.stringify({ open: gmGet<boolean>(PANEL_KEY, false) === true }));
  postPanel();
  gmWatch(PANEL_KEY, postPanel);
  postLogins();
  [LOGIN_KEY, ADP_LOGIN_KEY, AUTO_KEY, ADP_AUTO_KEY, REFUSED_KEY, ADP_REFUSED_KEY].forEach((key) => gmWatch(key, postLogins));
  postWatch();
  gmWatch(WATCH_KEY, postWatch);
  postNotify();
  gmWatch(NOTIFY_KEY, postNotify);
  gmWatch(NOTICE_KEY, (v) => post('accounts:notice', v));
  postNoticeLog();
  gmWatch(NOTICE_LOG_KEY, postNoticeLog);
  postActionLog();
  gmWatch(ACTION_LOG_KEY, postActionLog);
  post('accounts:contract', gmGet(CONTRACT_KEY, null));
  gmWatch(CONTRACT_KEY, (v) => post('accounts:contract', v));
  postPin();
  gmWatch(PIN_KEY, postPin);
  gmWatch(GOOGLE_KEY, postPin);
}

// The Tampermonkey keys this script keeps: what stands under the app's earlier name moves to these once, before any
// page code reads it (shared/rename.ts). A new key goes into this list (main-keys.test.ts checks it). The saved login
// is the one key that is NOT moved: the password is never read outside the login form (login-guard.test.ts), so its
// earlier copy is only dropped, unread, and the owner saves the login once more under 🔑
export const STORED_KEYS: readonly string[] = [ADP_KEY, DATASET_KEY, VIEW_NOTICE_KEY, RUN_KEY, TXNS_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_PARSER_KEY, TAX_KEY, SHEETS_KEY, GOOGLE_KEY, PIN_KEY, PRINTS_KEY, ASKED_KEY, COMMAND_KEY, SYNC_AT_KEY, RESUME_KEY, WATCH_KEY, NOTIFY_KEY, NOTICE_KEY, NOTICE_LOG_KEY, READS_KEY, TRIP_KEY, SENT_KEY, CONTRACT_KEY, AUTO_KEY, FLOW_KEY, PASS_KEY, REFUSED_KEY, ADP_AUTO_KEY, ADP_RESUME_KEY, ADP_FLOW_KEY, ADP_PASS_KEY, ADP_REFUSED_KEY, ADP_COMMAND_KEY, PANEL_KEY, ADP_TAB_KEY, ADP_RELOAD_KEY, ADP_OPENED_KEY, ADP_LEAD_KEY, FIDELITY_LEAD_KEY, FIDELITY_ASK_KEY, ADP_REENTER_KEY, ADP_LOGOFF_KEY, SURFACED_KEY, VIEWER_SEEN_KEY, FOCUS_BACK_KEY, FIDELITY_TAB_KEY, FIDELITY_OPENED_KEY, NEWEST_KEY, WORKFORCE_KEY, WORKFORCE_TAB_KEY, WORKFORCE_OPENED_KEY, WORKFORCE_COMMAND_KEY, WORKFORCE_RELOAD_KEY, WORKFORCE_LOGOFF_KEY, WORKFORCE_TROUBLE_KEY, LOGIN_CLAIM_KEY, ADP_LOGIN_CLAIM_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, ADP_SORRY_LEFT_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, MISSES_KEY, ADP_MISSES_KEY, ACTION_LOG_KEY, WORKFORCE_BLANK_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY];
gmMigrate(STORED_KEYS);
gmDelete(`${EARLIER_NAME}.login`);
// the panel's own "minimized" mark in the Fidelity page's localStorage
if (location.hostname === 'digital.fidelity.com') { try { migrateStorage(localStorage); } catch { /* not kept */ } }

// the pinned spreadsheet (pin.ts) an ADP tab may use now with the fetch that reaches it, or null with the reason on the panel
function adpSheet(badge: Badge): { g: GoogleHandoff; fetcher: ReturnType<typeof gmFetch> } | null {
  const g = usableHandoff(gmGet<string | null>(GOOGLE_KEY, null), Date.now());
  if (!g || typeof GM_xmlhttpRequest !== 'function') { badge.sheets('sheets: waiting for ☁️ in the viewer (it hands over the Google sign-in)'); return null; }
  let step = pinFor(g.spreadsheetId);
  if (step === 'adopt') { gmSet(PIN_KEY, allowPin(g.spreadsheetId)); step = 'write'; }
  if (step !== 'write') { badge.sheets(`sheets: spreadsheet ${idTail(g.spreadsheetId)} waits for Allow on the panel of a Fidelity tab`); return null; }
  return { g, fetcher: gmFetch(GM_xmlhttpRequest) };
}

// a set read on an ADP tab (the 401k history, the Workforce pay) to the pinned spreadsheet only (pin.ts), like the Fidelity
// sets; `tabs` names them on the panel; `sheet`: the one adpSheet gave the caller already. True when the sheet got something new
async function writeAdpSet(set: DataSet, data: SetData, badge: Badge, tabs: string, sheet = adpSheet(badge)): Promise<boolean> {
  if (!sheet) return false;
  const done = await writeKept([set], data, sheet.g, sheet.fetcher, { get: () => gmGet<KeptPrints | null>(PRINTS_KEY, null), set: (k) => { gmSet(PRINTS_KEY, k); } }, VERSION);
  if (done.length) gmSet(SHEETS_KEY, JSON.stringify({ at: Date.now(), sets: done }));
  badge.sheets(`sheets: ${done.length ? `${tabs} written` : 'nothing new'} ${time()}`);
  return done.length > 0;
}

// the ADP 401k history on mykplan (owner 2026-11-30): read month by month, kept here, written to adp_mykplan_* tabs.
// Writes go to the pinned spreadsheet only (pin.ts), like the Fidelity sets
function onMykplan(): void {
  // ADP's SSO pages on the way in (and a sign-in or timeout page) are under this host too: wait for the page after them,
  // keep the mark of a stopped read for it (it was used up here, so the read gave up after one sign-in)
  if (authPage(location.href, document.documentElement.outerHTML)) {
    const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan sign-in', SCOPE_401K);
    followPanel(badge);
    badge.status('signing in to mykplan: the 401k read goes on after it');
    beatAdpTab();
    return;
  }
  loginWorked('adp');
  siteWorks('mykplan'); // a maintenance kept for mykplan is over (onSorry)
  // a signed-in mykplan page: a Workforce sign-in tab that waits for it goes to the Workforce start page (onWorkforceSignin)
  gmSet(MYKPLAN_SIGNED_KEY, Date.now());
  markAlive(ADP_LIFE_KEY); // a signed-in page loaded: the session was active now
  // this tab is open (👀 in the viewer does not open another one) and, if no other ADP tab works, the working one; a tab
  // that takes over later reads at once and takes an ask left waiting
  beatAdpTab((lead) => { if (lead) { void run(false); takeAdpCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), true); } });
  let busy = false;
  let again = false; // a read asked while one runs: one more right after it, so the newest ask is never lost
  const watching = () => gmGet<boolean>(WATCH_KEY, false) === true;
  const notifying = () => gmGet<boolean>(NOTIFY_KEY, false) === true;
  // the same buttons as the viewer and the Fidelity panel (owner 2026-11-30: "same icons like viewer"): 👀 and 🔔 are
  // the one switch each that the viewer shows; 👀 on: this tab reads the 401k history again every hour while it is open
  const badge = audited(mountBadge(VERSION, (a) => {
    if (a === 'watch') gmSet(WATCH_KEY, !watching());
    if (a === 'notify') gmSet(NOTIFY_KEY, !notifying());
    if (a === 'json') { const saved = gmGet<string | null>(ADP_KEY, null); if (saved) download(`accounts-adp-401k-${new Date().toISOString().slice(0, 10)}.json`, saved); }
  }, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan', SCOPE_401K);
  followPanel(badge);
  badge.watching(watching());
  badge.notifying(notifying());
  gmWatch(WATCH_KEY, () => badge.watching(watching()));
  gmWatch(NOTIFY_KEY, () => badge.notifying(notifying()));
  // The store to the adp_mykplan_* tabs. A store without its daily rows (a reinstall, a reset) first reads them back from
  // the tab once (seedDays), with the same spreadsheet and token as the write: the whole-tab write never replaces the
  // tab's days with fewer. Returns the store as written (seeded) and whether the sheet got something new
  const write = async (adp: AdpStore): Promise<{ store: AdpStore; saved: boolean }> => {
    const sheet = adpSheet(badge);
    if (!sheet) return { store: adp, saved: false };
    let store = adp;
    if (!store.fill?.seeded) {
      store = seedDays(store, await readAdpDaily(sheet.g, sheet.fetcher));
      gmSet(ADP_KEY, JSON.stringify(store));
    }
    return { store, saved: await writeAdpSet('adp', { ds: null, store: null, adp: store }, badge, 'adp_mykplan_transactions', sheet) };
  };
  // The past days of the 401k (owner 2026-12-07: every trading day since the first money, on autopilot): one part of
  // the missing days after each run, at most one part per 10 minutes (shared/adp/mykplan.ts readAdpDays); the store is
  // kept every 5 days, the sheet written once per part. A sign-in page or the empty price day throw as in the history read
  const fillDays = async (from: AdpStore): Promise<void> => {
    // only after the tab's days were read back (write): mykplan is never asked for a day the sheet already holds
    if (!from.fill?.seeded) return;
    const days = await readAdpDays(from, mykplanPost(fetch), {
      save: (s) => { gmSet(ADP_KEY, JSON.stringify(s)); },
      seen: (day, done, total) => badge.status(`401k daily balances: reading ${day}, ${done} of ${total} days…`),
      notice: (kind, n, since) => announceNotice('ok', kind === 'start' ? adpDaysStart(n, since) : adpDaysDone(n, since), 'adp'),
    });
    days.gaveUp.forEach((d) => act('mykplan', SCOPE_401K, '401k day left out', 'warning', `${d}: no usable answer in ${DAY_TRIES} runs, left out of the daily table`));
    if (days.asked) {
      markAlive(ADP_LIFE_KEY);
      badge.status(days.stopped
        ? `~401k daily balances: ${days.done} of ${days.total} days\n${days.stopped}: asked again on the next run`
        : `401k daily balances: ${days.done} of ${days.total} days · ${time()}`);
      await write(days.store);
    } else if (days.waited) {
      const next = new Date(Date.parse(days.store.fill?.at ?? '') + ADP_FILL_GAP_MS).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      badge.status(`401k daily balances: ${days.done} of ${days.total} days, the next part after ${next}`);
    }
  };
  const run = async (asked: boolean) => {
    if (!adpLeads()) { badge.status('another mykplan tab reads the 401k: this one waits'); return; }
    if (busy) { if (asked) again = true; return; }
    const kept = parseAdpStore(gmGet<string>(ADP_KEY, ''));
    busy = true;
    try {
      // every ask of the viewer (each reload) reads: a read goes on from the last month kept, a few requests (owner
      // 2026-11-30: "its fine to re read something")
      if (!asked && kept && !adpDue(kept.at, Date.now())) {
        badge.status(`401k history: ${kept.rows.length} rows through ${kept.through}, read ${new Date(kept.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (👀 or a reload of the viewer reads again)`);
        let store = kept;
        try { store = (await write(kept)).store; } catch (err) { badge.sheets(`!sheets: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200)); return; }
        await fillDays(store);
        return;
      }
      const post = mykplanPost(fetch, undefined, (from) => badge.status(`401k history: reading ${from.slice(0, 7)}…`));
      const read = await readAdpHistory(kept, nyDay(new Date()), post);
      const months = read.months;
      let store = read.store;
      gmSet(ADP_KEY, JSON.stringify(store));
      markAlive(ADP_LIFE_KEY);
      gmSet(MYKPLAN_SIGNED_KEY, Date.now()); // the read went through: the session is alive (a queued ask reloads nothing)
      // the check line of each fund and window (review FIN10, contract adp.balance): a gap is told once, when it is new
      const gaps = read.gaps.map((g) => ({ fund: g.fund, from: g.from, to: g.to, gap: `${g.gap < 0 ? '-' : ''}$${Math.abs(g.gap).toFixed(2)}` }));
      const gapProblem = gaps.length ? `${gaps.length} fund windows do not add up: ${gaps.slice(0, 3).map((g) => `${g.fund} ${g.from}..${g.to} ${g.gap}`).join('; ')}` : '';
      const gapBefore = lastProblem('adp.balance');
      report(['adp.balance'], gapProblem ? [{ id: 'adp.balance', level: 'warning', problem: gapProblem }] : []);
      if (gapProblem && gapProblem !== gapBefore) announceNotice('warning', adpGaps(gaps), 'adp');
      badge.status(`401k history: ${store.rows.length} rows through ${store.through} (${months} months read) · ${time()}${gapProblem ? `\n!${gapProblem}` : ''}`);
      store = (await write(store)).store;
      const added = store.rows.length - (kept?.rows.length ?? 0);
      if (!kept || added !== 0 || asked) announceNotice('ok', adpRead(store.rows.length, added), 'adp');
      await fillDays(store);
    } catch (err) {
      const trip = err instanceof SessionEnded ? nextResume(tries, Date.now()) : null;
      if (trip) {
        // a page load passes ADP's SSO pages that fetch cannot, and signs in with the saved login when there is one:
        // mykplan opens again and the read goes on from where it stopped. A few trips in 30 minutes, then the owner
        gmSet(ADP_RESUME_KEY, trip);
        badge.status('!the mykplan session ended: opening mykplan again, the read goes on by itself');
        location.href = MYKPLAN_ROOT; // the start page: it sends to the sign-in, then back (entry.ts)
      } else if ((err instanceof NoPriceDay || err instanceof SiteTrouble) && mayReenter(gmGet<unknown>(ADP_REENTER_KEY, null), Date.now())) {
        // a half-dead session looks like this: mykplan's entry builds a fresh one (or sends to the sign-in, which the saved
        // login passes), and the read goes on after it; once an hour at most (adp-sync.ts mayReenter)
        gmSet(ADP_REENTER_KEY, Date.now());
        gmSet(ADP_RESUME_KEY, nextResume(0, Date.now()));
        badge.status('401k history: mykplan answers as if its session were gone: opening it again for a fresh session…');
        location.href = MYKPLAN_ROOT;
      } else if (err instanceof NoPriceDay || err instanceof SiteTrouble) {
        // the site's side, not an error of the read: said on the panel only, the kept history stays, the next ask or the
        // hourly read tries again (owner 2026-11-30: "we must fix that", the red notice came on every ask)
        badge.status(`401k history: ${err.message} · ${time()}`);
        announceNotice('warning', adpSiteDown(err instanceof NoPriceDay ? 'noPrice' : 'trouble'), 'adp');
      } else if (err instanceof SessionEnded) { badge.status('!the mykplan session keeps ending: log in to mykplan, then reload the viewer'); announceNotice('warning', jobFailed('adp', err), 'adp'); } else { badge.status(`!401k history: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200)); failedJob('adp', err, 'adp'); }
    } finally {
      busy = false;
      if (again) { again = false; void run(true); }
    }
  };
  // back from a sign-in that a stopped read asked for: read at once
  const tries = resumeTries(gmGet<unknown>(ADP_RESUME_KEY, null), Date.now(), RESUME_MAX_AGE_MS);
  gmDelete(ADP_RESUME_KEY);
  // reloaded for a read of the viewer (below); a sign-in on the way keeps the mark, so it counts for 30 minutes
  const reloaded = resumeTries(gmGet<unknown>(ADP_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) > 0;
  gmDelete(ADP_RELOAD_KEY);
  setTimeout(() => void run(tries > 0 || reloaded), 1500);
  // the mykplan sign-in succeeded (this page is signed in): ADP Workforce opens third, from the working tab, when a read
  // is wanted (owner 2026-12-03: "workforce needs to be opened only after mykplan login success"); same ADP sign-in, so
  // it lands signed in. Never in parallel with the sign-in: the tabs that wait on it never get here
  const askedAtLoad = tries > 0 || reloaded || !!freshCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), Date.now());
  setTimeout(() => openWorkforceTab({ lead: adpLeads(), watching: watching(), asked: askedAtLoad }), 2000);
  // a reload of the viewer asks this tab to read too (owner 2026-11-30: "will we login if logouted on my viewer refresh
  // to read the data"): an open tab reloads first, like Fidelity, and reads after the load; a session that ended opens
  // mykplan again, which signs in with the saved login and reads on
  const takeAdpCommand = (raw: unknown, justLoaded: boolean) => {
    // the working tab takes the ask; a waiting one leaves it for that tab
    if (!freshCommand(raw, Date.now()) || !adpLeads()) return;
    gmDelete(ADP_COMMAND_KEY);
    const next = adpAsk({ justLoaded, busy });
    if (next === 'read') void run(true);
    else if (next === 'queue') again = true;
    else { gmSet(ADP_RELOAD_KEY, { at: Date.now() }); badge.status('read asked from the viewer: reloading mykplan…'); location.reload(); }
  };
  takeAdpCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), true);
  gmWatch(ADP_COMMAND_KEY, (raw) => takeAdpCommand(raw, false));
  // 👀 on: the history again every hour while this tab is open
  setInterval(() => { if (watching()) void run(false); }, DUE_TICK_MS);
  // 👀 on: the working tab loads its page again before the session would time out (keep-alive.ts; owner 2026-12-07:
  // "you must always do refreshes and keep it open active"), never while a read or a part of days runs; the load reads
  // what is due and goes on with the daily table, as any load does
  const loadedAt = Date.now();
  let usedAt = 0;
  const used = () => { usedAt = Date.now(); };
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, used, true));
  setInterval(() => {
    const lives = parseSessionLives(gmGet<string | null>(ADP_LIFE_KEY, null)).lives;
    if (!keepAliveDue({ watching: watching(), lead: adpLeads(), busy, loadedAt, usedAt, now: Date.now(), period: keepAliveMs(lives) })) return;
    act('mykplan', SCOPE_401K, 'keep-alive reload', 'ok', keepAliveText(lives));
    location.replace(keepAliveUrl(location.href)); // a GET of the same page, never a form sent again
  }, KEEP_ALIVE_TICK_MS);
}

// How long an ADP session lives (owner 2026-12-07, F29 option a: measure first): the last activity of the script on a
// site is marked; ADP's own timed-out page counts the minutes since then and writes them to the Script audit
const markAlive = (key: string): void => { gmSet(key, JSON.stringify(sessionAlive(parseSessionLives(gmGet<string | null>(key, null)), Date.now()))); };
function countLife(key: string, page: string, scope: string): void {
  const { next, minutes } = sessionEnded(parseSessionLives(gmGet<string | null>(key, null)), Date.now());
  gmSet(key, JSON.stringify(next));
  act(page, scope, 'session lifetime', 'warning', livesText(minutes, next.lives));
}

// mykplan's Log Off page (owner 2026-12-07, F29: "after login we saw that page on a screen and nothing else has
// happened ... we must fix it!"): the tab goes to mykplan's start page at once, also when a sign-in itself landed here;
// the start page signs in with the saved login when the session is gone (onLogin keeps its own limits on passwords).
// At most LOGOFF_TRIPS trips in 10 minutes (adp-sync.ts logoffNext): then the tab stays, says why, and only a read
// wanted later (a reload of the viewer, 👀 and the hourly read due) moves it again once the window is free
function onAdpTimeout(): void {
  countLife(ADP_LIFE_KEY, 'mykplan session ended', SCOPE_401K);
  const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'mykplan session ended', SCOPE_401K);
  followPanel(badge);
  badge.status('mykplan ended the session: going to its start page…');
  // an ADP tab is open: the viewer does not open another one, and this one takes the asks
  beatAdpTab();
  const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  let gone = false;
  let held = false; // the loop guard stopped this page: only a read wanted moves it again
  const leave = (asked: boolean) => {
    if (gone) return;
    const now = Date.now();
    const kept = parseAdpStore(gmGet<string>(ADP_KEY, ''));
    const watching = gmGet<boolean>(WATCH_KEY, false) === true;
    const due = !kept || adpDue(kept.at, now);
    // the daily table still lacks days: with 👀 on the backfill counts as due, it never waits for the hourly read
    const filling = missingDays(kept).length > 0;
    if (held && timeoutNext({ asked, watching, due, filling }) !== 'enter') return;
    const down = downNow('mykplan');
    const step = logoffNext({ trips: gmGet<unknown>(ADP_LOGOFF_KEY, null), now, downUntil: down ? down.until : null });
    if (step.next === 'wait') {
      if (step.why === 'down') { badge.status(`~mykplan ended the session and ADP is down for maintenance: the tab goes to its start page after ${at(step.at)}`); return; }
      badge.status(`!mykplan logged off again after ${LOGOFF_TRIPS} trips to its start page in 10 minutes: the tab stays here; sign in at ${MYKPLAN_ROOT} yourself, or the next read tries again after ${at(step.at)}`);
      if (!held) { held = true; announceNotice('warning', adpLogoffLoop(at(step.at)), 'adp'); }
      return;
    }
    gone = true;
    gmSet(ADP_LOGOFF_KEY, step.trips);
    // the ask stays for the signed-in page (takeAdpCommand on load); a stopped read keeps its own mark and its trips
    const resume = logoffResume({ kept: resumeTries(gmGet<unknown>(ADP_RESUME_KEY, null), now, RESUME_MAX_AGE_MS) > 0, asked, watching, due, filling });
    if (resume === 'mark') gmSet(ADP_RESUME_KEY, nextResume(0, now));
    const why = asked ? 'a read asked by the viewer' : resume === 'keep' ? 'a stopped read goes on' : resume === 'mark' ? 'the hourly read is due' : filling && watching ? 'the daily table still misses days' : 'the session ended';
    act('mykplan session ended', SCOPE_401K, 're-entry', 'ok', `to the start page, trip ${step.trips.length} of ${LOGOFF_TRIPS} in 10 min (${why}); it signs in with the saved login when needed`);
    badge.status('mykplan ended the session: going to its start page now (it signs in with the saved login when needed)…');
    // the start page, not the entry: after a Log Off it is the way that gives a fresh session (owner 2026-12-05)
    location.href = MYKPLAN_ROOT;
  };
  leave(!!freshCommand(gmGet<string | null>(ADP_COMMAND_KEY, null), Date.now()));
  gmWatch(ADP_COMMAND_KEY, (raw) => leave(!!freshCommand(raw, Date.now())));
  setInterval(() => leave(false), DUE_TICK_MS);
}

// Workforce's logged-out page (owner 2026-12-05): to the start page (the sign-in, then Pay & Tax Statements) on a fresh
// ask of the viewer or with 👀 on and the hourly read due, at most once in 10 minutes; otherwise it waits and says so
function onWorkforceLogout(): void {
  countLife(WORKFORCE_LIFE_KEY, 'ADP Workforce logout', SCOPE_PAY);
  beatTab(WORKFORCE_TAB_KEY);
  const badge = audited(mountBadge(VERSION, () => {}, loginHooks('adp'), 'adp', panelHooks()), () => 'ADP Workforce logout', SCOPE_PAY);
  followPanel(badge);
  badge.status('ADP Workforce ended the session: signing in again on the next read (a reload of the viewer, or 👀 hourly)');
  let gone = false;
  const check = (asked: boolean) => {
    if (gone) return;
    const kept = parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''));
    const watching = gmGet<boolean>(WATCH_KEY, false) === true;
    if (timeoutNext({ asked, watching, due: !kept || workforceDue(kept.at, Date.now()) }) !== 'enter') return;
    if (!mayLeaveLogoff(gmGet<unknown>(WORKFORCE_LOGOFF_KEY, null), Date.now())) {
      badge.status(`!ADP Workforce logged out again right after the sign-in: open ${WORKFORCE_URL} and sign in, or wait 10 minutes for the next try`);
      return;
    }
    gone = true;
    gmSet(WORKFORCE_LOGOFF_KEY, Date.now());
    act('ADP Workforce logout', SCOPE_PAY, 're-entry', 'ok', `to the start page (${asked ? 'a read asked by the viewer' : 'the hourly read is due'}); the sign-in goes through mykplan`);
    // the ask is taken here; the fresh opening mark sends the signed-in tab to Pay & Tax Statements and reads at once
    gmDelete(WORKFORCE_COMMAND_KEY);
    gmSet(WORKFORCE_OPENED_KEY, Date.now());
    badge.status('signing in to ADP Workforce again for a read…');
    location.href = WORKFORCE_URL;
  };
  check(!!freshCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null), Date.now()));
  gmWatch(WORKFORCE_COMMAND_KEY, (raw) => check(!!freshCommand(raw, Date.now())));
  setInterval(() => check(false), DUE_TICK_MS);
}

// ADP Workforce Now (owner 2026-12-05): on Myself -> Pay -> Pay & Tax Statements the pay statements list, the newest
// statement of each year and the W-2 list, three GETs of the page's own API with its session, READ ONLY
// (shared/adp/workforce.ts, workforce-sync.ts); kept here, written to adp_workforce_pay and adp_workforce_w2
function onWorkforce(): void {
  markAlive(WORKFORCE_LIFE_KEY); // a signed-in Workforce page loaded: the session was active now
  beatTab(WORKFORCE_TAB_KEY);
  const watching = () => gmGet<boolean>(WATCH_KEY, false) === true;
  const notifying = () => gmGet<boolean>(NOTIFY_KEY, false) === true;
  const badge = audited(mountBadge(VERSION, (a) => {
    if (a === 'watch') gmSet(WATCH_KEY, !watching());
    if (a === 'notify') gmSet(NOTIFY_KEY, !notifying());
    if (a === 'json') { const saved = gmGet<string | null>(WORKFORCE_KEY, null); if (saved) download(`accounts-adp-pay-${new Date().toISOString().slice(0, 10)}.json`, saved); }
  }, loginHooks('adp'), 'adp', panelHooks()), () => 'ADP Workforce', SCOPE_PAY);
  followPanel(badge);
  badge.watching(watching());
  badge.notifying(notifying());
  gmWatch(WATCH_KEY, () => badge.watching(watching()));
  gmWatch(NOTIFY_KEY, () => badge.notifying(notifying()));
  // Workforce's "Sign In Failed" box (owner 2026-12-05, /theme/index.html: "We could not retrieve your information"): to
  // the start page at once, which goes to the sign-in, then back to Pay & Tax Statements (the fresh opening mark), at
  // most once in 10 minutes (the gap key of the logged-out page) and never while ADP is down for maintenance
  const failedShown = (): boolean => signinFailed(document.body ? document.body.innerText : '');
  let failTold = false;
  let failGone = false;
  const signInAgain = () => {
    if (failGone || !failedShown()) return;
    const now = Date.now();
    const down = downNow('workforce');
    const step = failedNext({ lastAt: gmGet<unknown>(WORKFORCE_LOGOFF_KEY, null), now, downUntil: down ? down.until : null });
    const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (step.next === 'wait') {
      badge.status(step.why === 'down'
        ? `~ADP Workforce says "Sign In Failed" and ADP is down for maintenance: the next try at ${at(step.at)}`
        : `~ADP Workforce says "Sign In Failed" again right after a sign-in: the next try at ${at(step.at)} (once in 10 minutes)`);
      if (!failTold) { failTold = true; announceNotice('warning', workforceSigninFailed(at(step.at)), 'adp'); }
      setTimeout(signInAgain, Math.max(1000, step.at - now + 1000));
      return;
    }
    failGone = true;
    gmSet(WORKFORCE_LOGOFF_KEY, now);
    gmSet(WORKFORCE_OPENED_KEY, now); // back on Pay & Tax Statements after the sign-in (goToPayPage), read at once
    if (!failTold) { failTold = true; announceNotice('warning', workforceSigninFailed(null), 'adp'); }
    badge.status('~ADP Workforce says "Sign In Failed": going to its start page to sign in again…');
    location.href = WORKFORCE_URL;
  };
  // the app draws the box late: looked for during the first minute after the load
  void waitFor(failedShown, SIGNIN_FAILED_WATCH_MS).then((seen) => { if (seen) signInAgain(); });
  // a tab the script opened a moment ago that landed on another Workforce page goes to Pay & Tax Statements once
  if (goToPayPage({ hash: location.hash, openedAt: gmGet<number>(WORKFORCE_OPENED_KEY, 0), now: Date.now() })) location.hash = WORKFORCE_PAY_HASH;
  // the page keeps the worker id once its app started, and its title names Pay & Tax Statements once it loaded: wait
  // for both (a slow connection, owner 2026-12-05), at most WORKFORCE_READY_MS, then read with what is there
  const worker = async (): Promise<string> => {
    badge.status('pay statements: waiting for the page to load…');
    await waitFor(() => (workerIdOf(pageWindow()) !== '' && payPageReady(document.title) && document.readyState === 'complete') || failedShown(), WORKFORCE_READY_MS);
    return workerIdOf(pageWindow());
  };
  // a read that failed on the connection or ADP's side (owner 2026-12-05: a blank half loaded page said "Failed to fetch";
  // a full reload showed ADP's own "Something went wrong"): the whole page loads again and the read follows by itself,
  // at once the first time, then at most once in 10 minutes and never during a maintenance (workforce-sync.ts adpTrouble)
  const troubleShown = (): boolean => adpTrouble(document.body ? document.body.innerText : '');
  let troubleTold = false;
  const reloadLater = (err: unknown) => {
    const now = Date.now();
    const down = downNow('workforce');
    const step = failedNext({ lastAt: gmGet<unknown>(WORKFORCE_TROUBLE_KEY, null), now, downUntil: down ? down.until : null });
    const side = troubleShown();
    const why = side ? 'ADP Workforce says "Something went wrong" on its side' : `pay statements: ${err instanceof Error ? err.message : String(err)}`.slice(0, 120);
    if (step.next === 'go') {
      gmSet(WORKFORCE_TROUBLE_KEY, now);
      gmSet(WORKFORCE_OPENED_KEY, now); // the reloaded page reads at once
      badge.status(`~${why}: reloading the whole page, the read goes on by itself`);
      location.reload();
      return;
    }
    const next = new Date(step.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    badge.status(`~${why}: the page reloads at ${next} and reads again (once in 10 minutes)`);
    if (!troubleTold) { troubleTold = true; announceNotice('warning', workforceTrouble(side, next), 'adp'); }
    setTimeout(() => reloadLater(err), Math.max(1000, step.at - now + 1000));
  };
  let busy = false;
  let again = false;
  // a page that read fine but drew nothing (owner 2026-12-07: only the title, a reload showed My Pay and Tax Statements)
  // loads again without a new read: after the read, and when the owner switches to the tab (workforce-sync.ts redrawNext)
  const loadedAt = Date.now();
  const drawn = (): boolean => payPageDrawn(document.body ? document.body.innerText : '');
  const redraw = (seen: boolean) => {
    if (busy || !isPayPage(location.hash) || failedShown()) return;
    const down = downNow('workforce');
    if (redrawNext({ drawn: drawn(), seen, lastAt: gmGet<unknown>(WORKFORCE_BLANK_KEY, null), now: Date.now(), downUntil: down ? down.until : null }) !== 'reload') return;
    gmSet(WORKFORCE_BLANK_KEY, Date.now());
    badge.status('~pay statements: the page drew nothing: loading it again (the read is done, no new read)');
    location.reload();
  };
  const checkDrawn = () => void waitFor(drawn, WORKFORCE_READY_MS).then((ok) => { if (!ok) redraw(false); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - loadedAt > WORKFORCE_READY_MS) redraw(true);
  });
  const run = async (asked: boolean) => {
    if (!isPayPage(location.hash)) { badge.status('open Myself -> Pay -> Pay & Tax Statements: the pay statements are read there'); return; }
    if (busy) { if (asked) again = true; return; }
    const kept = parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''));
    if (!asked && kept && !workforceDue(kept.at, Date.now())) {
      badge.status(`pay statements: ${kept.years.length} years, read ${new Date(kept.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (👀 or a reload of the viewer reads again)`);
      try { await writeAdpSet('workforce', { ds: null, store: null, workforce: kept }, badge, 'adp_workforce_pay, adp_workforce_w2'); } catch (err) { badge.sheets(`!sheets: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200)); }
      checkDrawn();
      return;
    }
    busy = true;
    try {
      const id = await worker();
      // the "Sign In Failed" box: no read and no "changed" notice, signInAgain takes the page
      if (failedShown()) { badge.status('~ADP Workforce says "Sign In Failed": signing in again from its start page'); return; }
      // a page that stayed blank loads again by itself (workforce-sync.ts blankNext), the read follows at once
      const down = downNow('workforce');
      if (blankNext({ id, failed: false, lastAt: gmGet<unknown>(WORKFORCE_BLANK_KEY, null), now: Date.now(), downUntil: down ? down.until : null }) === 'reload') {
        gmSet(WORKFORCE_BLANK_KEY, Date.now());
        gmSet(WORKFORCE_OPENED_KEY, Date.now());
        badge.status('~pay statements: the page stayed blank for 30 seconds: loading it again, the read goes on by itself');
        location.reload();
        return;
      }
      if (!id) throw new Error('ADP Workforce changed: the page gives no worker id (globalContextObject)');
      const { store, statements } = await readWorkforce(workforceGet(pageFetch()), id, kept, new Date().toISOString(), (step) => badge.status(`pay statements: reading the ${step}…`));
      const raw = JSON.stringify(store);
      const changed = !kept || !sameWorkforce(kept, store);
      gmSet(WORKFORCE_KEY, raw);
      markAlive(WORKFORCE_LIFE_KEY);
      gmDelete(WORKFORCE_RELOAD_KEY);
      siteWorks('workforce'); // a maintenance kept for Workforce is over (onSorry)
      badge.status(`pay statements: ${store.years.length} years (${statements} statements read), W-2: ${store.w2.length} · ${time()}`);
      const saved = await writeAdpSet('workforce', { ds: null, store: null, workforce: store }, badge, 'adp_workforce_pay, adp_workforce_w2');
      if (asked || saved || changed) announceNotice('ok', workforceRead(workforceNews(kept, store), store.years.length, store.w2.length), 'adp');
      checkDrawn();
    } catch (err) {
      if (err instanceof WorkforceSignedOut && resumeTries(gmGet<unknown>(WORKFORCE_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) === 0) {
        // a load of the page passes ADP's sign-in (shared session; a form there asks mykplan to sign in first,
        // onWorkforceSignin) and comes back: once per 30 minutes
        gmSet(WORKFORCE_RELOAD_KEY, { at: Date.now(), n: 1 });
        badge.status('!the Workforce session ended: loading the page again, the read goes on by itself');
        gmSet(WORKFORCE_OPENED_KEY, Date.now()); // back on Pay & Tax Statements after the start page and the sign-in
        location.href = WORKFORCE_URL;
        return;
      }
      if (transient(err)) { reloadLater(err); return; }
      badge.status(`!pay statements: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200));
      if (err instanceof WorkforceSignedOut) announceNotice('warning', jobFailed('workforce', err), 'adp');
      else failedJob('workforce', err, 'adp');
    } finally {
      busy = false;
      if (again) { again = false; void run(true); }
    }
  };
  // back after a reload for an ended session, or opened for a read of the viewer: read at once
  const reloaded = resumeTries(gmGet<unknown>(WORKFORCE_RELOAD_KEY, null), Date.now(), RESUME_MAX_AGE_MS) > 0;
  const takeCommand = (raw: unknown): boolean => {
    if (!freshCommand(raw, Date.now())) return false;
    gmDelete(WORKFORCE_COMMAND_KEY);
    return true;
  };
  const askedAtLoad = takeCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null));
  setTimeout(() => void run(reloaded || askedAtLoad || Date.now() - gmGet<number>(WORKFORCE_OPENED_KEY, 0) < OPENED_FRESH_MS), 3000);
  gmWatch(WORKFORCE_COMMAND_KEY, (raw) => { if (takeCommand(raw)) void run(true); });
  // the app changes pages without a reload: arriving on Pay & Tax Statements reads when due
  window.addEventListener('hashchange', () => { if (isPayPage(location.hash)) void run(false); });
  // 👀 on: again every hour while this tab is open
  setInterval(() => { if (watching()) void run(false); }, DUE_TICK_MS);
  // 👀 on: the page loads again before the Workforce session would time out (keep-alive.ts), never while it reads
  let usedAt = 0;
  const used = () => { usedAt = Date.now(); };
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, used, true));
  setInterval(() => {
    const lives = parseSessionLives(gmGet<string | null>(WORKFORCE_LIFE_KEY, null)).lives;
    if (!keepAliveDue({ watching: watching(), lead: true, busy, loadedAt, usedAt, now: Date.now(), period: keepAliveMs(lives) })) return;
    act('ADP Workforce', SCOPE_PAY, 'keep-alive reload', 'ok', keepAliveText(lives));
    location.reload();
  }, KEEP_ALIVE_TICK_MS);
}

// ADP's sign-in of Workforce (role.ts workforceSignin): the Workforce tab of the script waits here for a sign-in. It beats
// the Workforce mark, so no other Workforce tab opens while it is open (owner 2026-12-05: three "Sign in | WF..." tabs).
// The saved login of the 401k is never typed here (mykplan-adp review 2026-11-22: only the 401k's own sign-in). When a read
// is wanted (the script opened the tab a moment ago: the start page, Sign In Failed or the logged-out page; or the viewer
// asked), mykplan signs in first and this tab then goes to the Workforce start page: the session is shared (owner
// 2026-12-05, option b; workforce-signin.ts). The form again right after that: the owner signs in
function onWorkforceSignin(): void {
  beatTab(WORKFORCE_TAB_KEY);
  const badge = audited(mountBadge(VERSION, () => {}, null, 'adp', panelHooks()), () => 'ADP Workforce sign-in', SCOPE_PAY);
  followPanel(badge);
  const IDLE = '~ADP Workforce asks to sign in: the pay statements are read after it (the saved login is typed only on the 401k sign-in)';
  badge.status(IDLE);
  let shown: SsoStep | null = null;
  let gone = false;
  const check = () => {
    if (gone) return;
    const now = Date.now();
    const round = ssoRoundOf(gmGet<unknown>(WORKFORCE_SSO_KEY, null));
    const asked = !!freshCommand(gmGet<string | null>(WORKFORCE_COMMAND_KEY, null), now);
    const wanted = asked || now - gmGet<number>(WORKFORCE_OPENED_KEY, 0) < OPENED_FRESH_MS;
    const step = workforceSigninNext({ wanted, round, mykplanAt: gmGet<number>(MYKPLAN_SIGNED_KEY, 0), now });
    if (step === 'ask') {
      // mykplan signs in with the saved login on its own 401k sign-in: an open mykplan tab takes the ask (it reloads and
      // reads), and with none open one opens at mykplan's start page (one tab per site, never during a maintenance)
      gmSet(WORKFORCE_SSO_KEY, nextRound(round, step, now));
      if (asked) gmDelete(WORKFORCE_COMMAND_KEY); // taken here: the read follows once the tab is on Workforce
      gmSet(ADP_COMMAND_KEY, JSON.stringify({ mode: 'sync', at: now }));
      openAdpTab(true);
      badge.status('~ADP Workforce asks to sign in: mykplan signs in first (the saved login is typed there), then this tab goes on to Workforce');
      shown = 'wait';
      return;
    }
    if (step === 'go') {
      gone = true;
      gmSet(WORKFORCE_SSO_KEY, nextRound(round, step, now));
      gmSet(WORKFORCE_OPENED_KEY, now); // on to Pay & Tax Statements after the start page, read at once (goToPayPage)
      badge.status('mykplan signed in: going to the ADP Workforce start page (the session is shared, no form expected)…');
      location.href = WORKFORCE_URL;
      return;
    }
    if (step === shown) return;
    // after a stop for the owner the page keeps saying so, also once that round is over
    if (step === 'idle' && shown === 'owner') return;
    shown = step;
    if (step === 'wait') badge.status('~ADP Workforce asks to sign in: waiting for mykplan to sign in (the saved login is typed there), then this tab goes on to Workforce');
    if (step === 'idle') badge.status(IDLE);
    if (step === 'owner') {
      badge.status(`~sign in to ADP Workforce yourself: the mykplan session did not carry over (the next try through mykplan in ${Math.round(SSO_GAP_MS / 60_000)} minutes at the earliest)`);
      if (round && ownerNoticeDue(round)) {
        gmSet(WORKFORCE_SSO_KEY, { ...round, told: round.wentAt });
        announceNotice('warning', WORKFORCE_SSO_OWNER, 'adp');
      }
    }
  };
  check();
  gmWatch(MYKPLAN_SIGNED_KEY, () => check());
  gmWatch(WORKFORCE_COMMAND_KEY, () => check());
  setInterval(check, 5000);
}

// ADP's maintenance page (owner 2026-12-05: mykplan sent its tab to sorry.adp.com, "We expect to be available after
// December 5, 2026 6:00 AM Eastern"; adp-down.ts): it beats the ADP tab mark (and Workforce's when the page does not say
// which site), keeps until when the site is down, so neither the viewer nor a mykplan page opens another tab meanwhile,
// says it once per maintenance window, and by itself goes to the site's start page after the time, one try per 10
// minutes (owner: "check if time is passed ... and retry"). The page's own Refresh link is never used (owner: "do not
// click on page u see in the text - its wrong: https://mykplan.origin.adp.com/")
function onSorry(): void {
  const loadedAt = Date.now();
  const site = downSite(Array.from(document.querySelectorAll('a[href]')).map((a) => (a as HTMLAnchorElement).href));
  const workforce = site === 'workforce';
  if (site !== 'workforce') beatTab(ADP_TAB_KEY);
  if (site !== 'mykplan') beatTab(WORKFORCE_TAB_KEY);
  const name = workforce ? 'ADP Workforce' : site === 'mykplan' ? 'mykplan' : 'ADP';
  const startUrl = workforce ? WORKFORCE_URL : MYKPLAN_ROOT;
  const badge = audited(mountBadge(VERSION, () => {}, null, 'adp', panelHooks()), () => `${name} unavailable`, workforce ? SCOPE_PAY : site === 'mykplan' ? SCOPE_401K : SCOPE_ADP);
  followPanel(badge);
  const when = (ms: number) => new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  // the time on the page, kept for the openers (with no time: down for the next try's gap, renewed while the page is open)
  const read = (): Down => {
    const until = downUntil(document.body ? document.body.innerText : '');
    const down: Down = until !== null ? { until, known: true } : { until: Date.now() + DOWN_RETRY_MS, known: false };
    gmSet(ADP_DOWN_KEY, withDown(parseDown(gmGet<unknown>(ADP_DOWN_KEY, null)), site, down.until, down.known));
    return down;
  };
  let down = read();
  if (downNoticeDue(gmGet<unknown>(ADP_DOWN_NOTICED_KEY, null), site, down.known ? down.until : null)) {
    gmSet(ADP_DOWN_NOTICED_KEY, { site, until: down.known ? down.until : null });
    announceNotice('warning', adpMaintenance(name, down.known ? when(down.until) : null), 'adp');
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  // looked at again at the time asked, and at least every minute (the kept mark stays fresh)
  const later = (ms: number) => { if (timer) clearTimeout(timer); timer = setTimeout(() => void check(), Math.max(1000, Math.min(ms + 500, 60_000))); };
  let going = false;
  const check = async () => {
    if (going) return;
    down = read();
    const now = Date.now();
    const head = down.known ? `~${name} is down for maintenance until ${when(down.until)}` : `~${name} is down for maintenance for now`;
    const step = sorryNext({ down, loadedAt, leftAt: gmGet<unknown>(ADP_SORRY_LEFT_KEY, null), now });
    if (step.next === 'wait') {
      badge.status(`${head}\nno new ADP tab opens meanwhile; this tab tries ${startUrl} by itself at ${when(step.at)}`);
      later(step.at - now);
      return;
    }
    going = true;
    gmSet(ADP_SORRY_LEFT_KEY, now); // one try per 10 minutes, whatever comes of it
    badge.status(`${head}\ntrying ${startUrl}…`);
    // a start page that does not respond keeps the tab here (no script runs on a browser error page): the next try later
    if ((await probe(startUrl)) === 'timeout') {
      going = false;
      badge.status(`${head}\n~${startUrl} did not respond: the next try at ${when(Date.now() + DOWN_RETRY_MS)}`);
      later(DOWN_RETRY_MS);
      return;
    }
    // after the sign-in: Workforce goes on to Pay & Tax Statements, mykplan reads at once
    if (workforce) gmSet(WORKFORCE_OPENED_KEY, Date.now()); else gmSet(ADP_RESUME_KEY, nextResume(0, Date.now()));
    location.href = startUrl;
  };
  void check();
}

// an older copy of the script in an open tab reloads once a newer one runs anywhere (version-sync.ts); a sign-in page
// never reloads (it would lose the login it is typing)
function followNewestScript(): void {
  const signin = ROLE === 'adpSignin' || ROLE === 'workforceSignin' || ROLE === 'fidelityLogin';
  const RELOADED = 'accounts.reloadedForScript';
  const reloadedFor = (): string | null => { try { return sessionStorage.getItem(RELOADED); } catch { return null; } };
  const act = () => {
    const step = versionStep({ mine: VERSION, seen: gmGet<string | null>(NEWEST_KEY, null), reloadable: !signin, reloadedFor: reloadedFor() });
    if (step === 'write') gmSet(NEWEST_KEY, VERSION);
    if (step === 'reload') {
      try { sessionStorage.setItem(RELOADED, gmGet<string>(NEWEST_KEY, '')); } catch { /* no session storage: one reload anyway */ }
      location.reload();
    }
  };
  act();
  gmWatch(NEWEST_KEY, () => act());
}
// the role of this page by its address (role.ts); a page of ADP or Fidelity with no role does nothing, and only the
// viewer gets the viewer's bridge (until 0.1.100 the ADP sign-in of Workforce fell through to it)
const ROLE = roleOf(location.hostname, location.pathname, location.search);
if (ROLE !== 'none') followNewestScript();

if (ROLE === 'adpTimeout') onAdpTimeout();
// the start page that stayed signed in (it did not go on to the sign-in or to a 401k page): on to the 401k home; it is an
// ADP tab meanwhile, so no other one opens
else if (ROLE === 'mykplanRoot') { beatTab(ADP_TAB_KEY); setTimeout(() => { if (isMykplanRoot(location.pathname) && !authPage(location.href, document.documentElement.outerHTML)) location.href = MYKPLAN_HOME; }, MYKPLAN_ROOT_SETTLE_MS); }
else if (ROLE === 'mykplan') onMykplan();
else if (ROLE === 'workforceLogout') onWorkforceLogout();
else if (ROLE === 'workforce') onWorkforce();
else if (ROLE === 'adpSignin') onLogin('adp');
else if (ROLE === 'workforceSignin') onWorkforceSignin();
else if (ROLE === 'sorry') onSorry();
else if (ROLE === 'fidelityLogin') onLogin('fidelity');
else if (ROLE === 'portfolio') onPortfolio();
else if (ROLE === 'viewer') onViewer();

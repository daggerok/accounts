/// <reference lib="esnext" />
// The Fidelity portfolio pages (role portfolio): read the positions grid and run the due API reads, write the fidelity_*
// sets to the pinned spreadsheet. READ ONLY on Fidelity: the only clicks are the page's own Refresh Positions
import { buildDataset, reconcile, type GridRow } from '../shared/parse';
import { mergeDatasets, parseDataset, type Account, type Dataset } from '../shared/model';
import { runJob, type JobDeps } from './jobs';
import { nyDay, localToday } from '../shared/dates';
import { mountBadge, type Badge } from './badge';
import { act, audited } from './audit';
import { SCOPE_FIDELITY, fidelityScope } from '../shared/action-log';
import { COMMAND_KEY, SYNC_AT_KEY, freshCommand, syncAllowed } from './command';
import { DATASET_KEY, FEEDLESS_KEY, RUN_KEY, VIEW_NOTICE_KEY, TAX_KEY, TAX_YEARS_ASKED_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_KEY, TXNS_PARSER_KEY, CLOSES_CHECKED_KEY, CLOSES_KEY, DIVIDEND_HISTORY_KEY, REALIZED_KEY, gmDelete, gmGet, gmSet, gmWatch } from './gm';
import { POSITIONS_URL } from './header';
import { SUMMARY_URL } from '../shared/sites';
import { type RunState } from '../shared/bridge';
import { REACHED_POSITIONS, toPositions } from './entry';
import { PAGE_TAG, askGrid, injectPageReader } from './inject';
import { pageGet, pagePost, pagePostText, readHistory } from './history-sync';
import { readRealized } from './realized-sync';
import { contextReady, lotsToRead, parseRealizedStore, realizedDue, sameRealized, type PageContext } from '../shared/realized';
import { PERF_FLOW_URL, parsePerf, perfDue, perfRequest } from '../shared/performance';
import { cleanTaxYearsAsked, taxSummaryDue } from '../shared/tax-summary';
import { parseWorkforceStore } from '../shared/adp/workforce';
import { readTaxSummary, type TaxSummaryRun } from './tax-summary-sync';
import { mergeHistory } from '../shared/history';
import { parseTxnStore, type TxnStore } from '../shared/transactions';
import { TAX_DETAIL_URL, markQualified, mergeMarks, parseTaxDetail, parseTaxStore, taxRequest, taxable, withYear, yearsToRead, type TaxStore } from '../shared/tax';
import { EMPTY_STORE, OVERLAP_DAYS, PARSER, RECENT_DAYS, lastTxnsRead, needRefill, parserBehind, readTransactions, refill, refilled, sameTxns } from './transactions-sync';
import { betaRequest, betasDue, readBetas } from './beta-sync';
import { feedlessOf, rangesDue, rangesRequest, readRanges } from './ranges-sync';
import { readDividendHistory } from './dividend-history-sync';
import { dividendSymbols, dividendsToRead, parseDividendStore } from '../shared/dividend-history';
import { closesDue, closesRequest, readCloses } from './closes-sync';
import { parseClosesStore, sameCloses, trackedSymbols } from '../shared/closes';
import { brokenProblems, checkBalanceHistory, checkGridRows, checkPage, checkTransactions, findingsOf, leftOutFindings, shouldStore, type Finding } from '../shared/contract';
import { FORCE_READ_MS, WATCH_KEY, WATCH_REFRESH_MS, acceptRead, findRefreshButton, sheetsDue } from './watch';
import { DUE_TICK_MS, historyDue, taxDue, txnsPlan } from './schedule';
import { READS_KEY, accountsHere, markRead, oldestRead, readsOf, type ReadKind } from './here';
import { SENT_KEY, TRIP_KEY, backNow, backToSummary, handAtLoad, pageName, tripFrom, tripOfPositions } from './trip';
import { NOTIFY_KEY, type NoticeLevel } from '../shared/notice';
import { outageText, sourceSide } from '../shared/site-trouble';
import { readAsOf, readSidebar } from './read';
import { GOOGLE_KEY, gmFetch, handoffSheet, handoffWaitNow, storedHandoff, setsAfterRead, trimNote, writeKept, fillStores, type KeptPrints } from './sheets-gm';
import { afterRead, seedCloses, seedDividends, seedRealized, seedTaxes, seedTxns } from '../shared/sheets/seed';
import { NO_POSITIONS, NO_READER, OUTAGE_NOTICE_GAP_MS, VIEW_MISSING, VIEW_NOTICE_GAP_MS, siteOutage, SHEETS_WAITING, balancesRead, betasFailed, betasRead, rangesFailed, rangesRead, closesFailed, closesRead, payoutsRead, fidelityChanged, perfRead, taxSummaryRead, realizedRead, REALIZED_NO_TOKEN, REALIZED_WAITING, say, jobFailed, positionsRead, taxRead, sheetWaitsAllow, transactionsFailed, transactionsRead, type Word } from '../shared/notice-words';
import { PIN_KEY, allowPin, declinePin, idTail, readPin, type PinStep } from './pin';
import { DATA_SETS, type DataSet, type SetData } from '../shared/sheets/sync';
import { memoByRaw } from './memo';
import { createSheetsQueue } from './sheets-queue';
import { addAsk, askOf, tabLead } from './fidelity-lead';
import { VERSION, WORKFORCE_KEY, PRINTS_KEY, tellViewer, ASKED_KEY, RESUME_KEY, FIDELITY_OPENED_KEY, FIDELITY_LEAD_KEY, FIDELITY_ASK_KEY, panelHooks, followPanel, RESUME_MAX_AGE_MS, loginWorked, PAGE_ID, beatFidelityTab, report, pinFor, time, onPositions, download, loginHooks, announceNotice, failedJob, failedWrite } from './common';
declare const GM_xmlhttpRequest: Parameters<typeof gmFetch>[0] | undefined;

// what a read of the positions grid checks (contract.ts ids)
const GRID_CHECKS = ['grid.api', 'grid.rowTypes', 'grid.fields', 'grid.dates', 'grid.percents', 'grid.view', 'grid.total', 'sidebar', 'asOf', 'refresh'];

/** what a read of the grid leaves: the stored copy or a failure, the sets offered to the sheet, what the viewer is told */
export interface ReadPlan {
  /** the rows are trusted and go to the stored copy and the sheet */
  store: boolean;
  /** this read writes the sheet (a sync, the first read or a watched read, and the rows are trusted) */
  write: boolean;
  /** the viewer and the panel hear about this read (a sync or the first one, not the watched reads between them) */
  told: boolean;
  /** the data sets offered to the sheet, in the order of DATA_SETS */
  sets: DataSet[];
  /** the run state the viewer shows */
  run: RunState;
}

/**
 * The decision after a positions copy came in, pure so it can be tested (the handler keeps the same order: the stored
 * copy first, then the write, then the notice). `broken` are the error findings of this read, their ids in the message
 */
export function planRead(o: {
  store: boolean; wasAsked: boolean; first: boolean; watching: boolean; now: number; lastWrite: number;
  accounts: number; positions: number; asOf: string | null; broken: readonly string[];
}): ReadPlan {
  const write = o.store && sheetsDue({ asked: o.wasAsked, watching: o.watching, now: o.now, lastWrite: o.lastWrite });
  const told = o.wasAsked || o.first;
  return {
    store: o.store,
    write,
    told,
    sets: write ? setsAfterRead(told) : [],
    run: o.store
      ? { status: 'done', at: o.now, accounts: o.accounts, positions: o.positions, message: o.asOf }
      : { status: 'failed', at: o.now, message: `Fidelity changed: ${o.broken.join(', ')}` },
  };
}

/** the notice of one read, or none; a read with no problem and no reason to speak is silent */
export type ReadNotice = { level: NoticeLevel; words: Word[] } | null;
/**
 * What the viewer is told about a read: the site's own outage first (never "Fidelity changed"), then a broken read,
 * then the missing columns of the view (once a day), else the numbers when the read was worth a notice. `outageDue` and
 * `viewDue` are the once-a-day marks the caller reads from storage
 */
export function readNotice(o: {
  outage: string | null; problems: readonly string[]; viewMissing: boolean; told: boolean; saved: boolean;
  accounts: number; positions: number; outageDue: boolean; viewDue: boolean;
}): ReadNotice {
  if (o.outage) return o.outageDue ? { level: 'warning', words: siteOutage('Fidelity', o.outage) } : null;
  if (o.problems.length) return { level: 'error', words: fidelityChanged(o.problems) };
  if (o.viewMissing) return o.viewDue ? { level: 'warning', words: VIEW_MISSING } : null;
  return o.told ? { level: 'ok', words: positionsRead(o.accounts, o.positions, o.saved) } : null;
}



export function onPortfolio(): void {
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
  const closesMemo = memoByRaw(parseClosesStore);
  const storedCloses = () => closesMemo.get(gmGet<string>(CLOSES_KEY, ''));
  // the positions closed in a tax year and their lots (shared/realized.ts), kept under their own key like the closes
  const realizedMemo = memoByRaw((raw: string) => parseRealizedStore(raw || null));
  const storedRealized = () => realizedMemo.get(gmGet<string>(REALIZED_KEY, ''));
  // the dividend history of the tickers (shared/dividend-history.ts), under its own key too
  const payoutsMemo = memoByRaw(parseDividendStore);
  const storedPayouts = () => payoutsMemo.get(gmGet<string>(DIVIDEND_HISTORY_KEY, ''));
  // the pico, externalCustId and request token of the page's own poswebex requests (inject.ts contextWatcher): this
  // tab's memory only, never stored, logged, shown or sent anywhere but the two closed positions reads
  let pageContext: PageContext | null = null;
  // the stored closes with the time of their last run: the store's or a later run that changed nothing (as txnsAt)
  const closesNow = () => { const c = storedCloses(); const at = c ? lastTxnsRead(c, gmGet<unknown>(CLOSES_CHECKED_KEY, null)) : ''; return c && at !== c.at ? { ...c, at } : c; };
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
    if (a === 'json') { const saved = gmGet<string | null>(DATASET_KEY, null); if (saved) download(`accounts-${localToday()}.json`, saved); }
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
  // the stores as filled from the sheet: only a changed one is stored
  const keepStores = (d: SetData) => {
    if (d.ds && d.ds !== storedDataset()) gmSet(DATASET_KEY, JSON.stringify(d.ds));
    if (d.store && d.store !== storedTxns()) gmSet(TXNS_KEY, JSON.stringify(d.store));
    if (d.closes && d.closes !== storedCloses()) gmSet(CLOSES_KEY, JSON.stringify(d.closes));
    if (d.realized && d.realized !== storedRealized()) gmSet(REALIZED_KEY, JSON.stringify(d.realized));
    if (d.payouts && d.payouts !== storedPayouts()) gmSet(DIVIDEND_HISTORY_KEY, JSON.stringify(d.payouts));
  };
  const sheetsQueue = createSheetsQueue({
    ready: () => {
      const g = storedHandoff();
      return !!g && typeof GM_xmlhttpRequest === 'function' && sheetStep(g.spreadsheetId) === 'write';
    },
    waiting: () => {
      const step = checkPin();
      if (step === 'ask' || step === 'declined') return;
      const wait = handoffWaitNow();
      sheetsNote = wait.note; badge.sheets(sheetsNote);
      // a rejected sign-in was told once by the write that saw it (failedWrite), and there is no ☁️ to press for it
      if (!wait.rejected) announce('warning', SHEETS_WAITING);
    },
    failed: (err) => { sheetsNote = `sheets: ${err instanceof Error ? err.message : String(err)}`.slice(0, 200); badge.sheets(sheetsNote); failedWrite(err, 'fidelity'); },
    write: async (sets) => {
      const g = storedHandoff();
      if (!g || typeof GM_xmlhttpRequest !== 'function') throw new Error('no Google sign-in');
      if (sheetStep(g.spreadsheetId) !== 'write') throw new Error(`spreadsheet ${idTail(g.spreadsheetId)} waits for Allow on this panel`);
      const fetcher = gmFetch(GM_xmlhttpRequest);
      // a store that never wrote this spreadsheet takes back first what only the sheet still has (fillStores)
      await fillStores(sets, gmGet<KeptPrints | null>(PRINTS_KEY, null), g, fetcher, { get: () => ({ ds: storedDataset(), store: storedTxns(), closes: storedCloses(), realized: storedRealized(), payouts: storedPayouts() }), set: keepStores });
      // the store goes out with the time of the last read, as it did when every read stored the whole store again
      const store = storedTxns();
      const at = txnsAt();
      const data = { ds: storedDataset(), store: store && at !== store.at ? { ...store, at } : store, closes: storedCloses(), realized: storedRealized(), payouts: storedPayouts() };
      // prints belong to one spreadsheet: a new one gets every set (writeKept). The viewer is told only when something new is in the sheet
      const done = await writeKept(sets, data, g, fetcher, { get: () => gmGet<KeptPrints | null>(PRINTS_KEY, null), set: (k) => { gmSet(PRINTS_KEY, k); }, wrote: tellViewer });
      sheetsSaved = done.length > 0;
      sheetsNote = (done.length ? `sheets: ${done.join(', ')} written` : 'sheets: nothing new') + trimNote(g.spreadsheetId);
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
  const READ_ACTIONS: Partial<Record<ReadKind, string>> = { history: 'daily values', txns: 'transactions', tax: 'qualified dividends', taxSummary: 'tax summary', realized: 'closed positions' };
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
      // Fidelity's day is a New York day: the last day the transactions read asks for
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
      const store = withMarks(afterRead(read.store, kept, storedTxns(), seedTxns));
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

  // the tickers of the stored transactions and positions whose daily closes are kept (shared/closes.ts), by the New York day
  const closesTracked = () => trackedSymbols(storedTxns()?.rows ?? [], storedDataset()?.positions ?? [], nyDay(new Date()));
  // the daily closes of every ticker of the transactions, once a day (closes-sync.ts: Fidelity's price history, a GET per
  // 5 tickers, reads only), in the shape of syncTransactions: a run that changed nothing keeps only its time
  let closesTried = 0;
  const syncCloses = async () => {
    try {
      if (typeof GM_xmlhttpRequest !== 'function') return;
      const tracked = closesTracked();
      if (!tracked.length) return;
      badge.status('daily closes: reading…');
      const kept = storedCloses();
      const run = await readCloses(closesNow(), tracked, closesRequest(gmFetch(GM_xmlhttpRequest)), new Date());
      report(['closes.chart'], run.problems);
      const store = afterRead(run.store, kept, storedCloses(), seedCloses);
      if (sameCloses(kept, store)) gmSet(CLOSES_CHECKED_KEY, store.at);
      else {
        const raw = JSON.stringify(store);
        gmSet(CLOSES_KEY, raw);
        closesMemo.prime(raw, store);
      }
      const failed = run.problems.length > 0;
      badge.status(`${failed ? '!' : ''}daily closes: ${run.found} of ${tracked.length} tickers, ${run.today} read${failedIds(run.problems)} · ${time()}`);
      const saved = await saveSets(['closes']);
      if (failed) announce('error', closesFailed(run.found, tracked.length, run.problems.map((p) => p.id)));
      else if (run.today > 0) announce('ok', closesRead(run.found, tracked.length, saved));
    } catch (err) {
      badge.status(`!daily closes: ${err instanceof Error ? err.message : String(err)}`);
      failJob('closes', err);
    }
  };

  // the dividend history of the tickers held or paid, each once a week (dividend-history-sync.ts, reads only)
  const payoutSymbols = () => dividendSymbols(storedTxns()?.rows ?? [], storedDataset()?.positions ?? []);
  const payoutsDue = () => dividendsToRead(storedPayouts(), payoutSymbols(), nyDay(new Date())).length > 0;
  const syncPayouts = async () => {
    try {
      badge.status('dividend history: reading…');
      const prev = storedPayouts();
      const run = await readDividendHistory(prev, payoutSymbols(), { get: pageGet, post: pagePost, wait: (ms) => new Promise<void>((r) => setTimeout(r, ms)) }, new Date());
      report(['dividend-history-token', 'dividend-history-shape'], run.problems);
      const store = afterRead(run.store, prev, storedPayouts(), seedDividends);
      const raw = JSON.stringify(store);
      gmSet(DIVIDEND_HISTORY_KEY, raw);
      payoutsMemo.prime(raw, store);
      const failed = run.problems.length > 0;
      badge.status(`${failed ? '!' : ''}dividend history: ${run.read} tickers read${run.left ? `, ${run.left} left` : ''}${failedIds(run.problems)} · ${time()}`);
      const saved = await saveSets(['payouts']);
      if (failed) announce('error', jobFailed('payouts', run.problems[0]!.problem));
      // one notice when the last ticker is in, not one for every part
      else if (run.left === 0 && saved) announce('ok', payoutsRead(Object.keys(store.symbols).length, saved));
    } catch (err) {
      badge.status(`!dividend history: ${err instanceof Error ? err.message : String(err)}`);
      failJob('payouts', err);
    }
  };

  // which dividends are qualified (shared/tax.ts): Fidelity's tax info of every account on this page, once a day: the
  // current year each time, an earlier year once (yearsToRead). The marks are kept and put on the stored transactions;
  // the sheet gets them with that set
  const syncTax = async () => {
    try {
      const mine = here();
      if (!mine.length) return;
      // the New York day (Fidelity's): this year's tax info and the years still to read
      const today = nyDay(new Date());
      const txns = storedTxns();
      // the first year with a transaction of these accounts; with no history yet, this year alone
      const numbers = new Set(mine.map((a) => a.number));
      const firstRow = txns?.rows.find((r) => numbers.has(r.account));
      let tax: TaxStore = storedTax() ?? { version: 2, at: '', years: {}, marks: {} };
      const years = yearsToRead(firstRow ? Number(firstRow.date.slice(0, 4)) : Number(today.slice(0, 4)), today, mine, tax.years);
      let listed = 0;
      let both = 0;
      for (const year of years) {
        const { marks: fresh, conflicts } = parseTaxDetail(await pagePost(TAX_DETAIL_URL, taxRequest(mine, year)));
        listed += Object.keys(fresh).length;
        both += conflicts;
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
      // a payment in both 1B and 1C carries the mark of the bigger part (shared/tax.ts); the viewer checks box 1B
      badge.status(`qualified dividends: ${listed} payments of ${years.join(', ')}${both ? `, ${both} in both 1B and 1C` : ''} · ${time()}`);
      // it speaks only when a mark changed, so the daily read does not ring for nothing
      if (changed) announce('ok', taxRead(listed, await saveSets(['transactions'])));
    } catch (err) {
      badge.status(`!qualified dividends: ${err instanceof Error ? err.message : String(err)}`);
      failJob('tax', err);
    }
  };

  // the jobs that read something once in a while into the stored dataset share one runner (jobs.ts): the retry gap of
  // this tab, the dataset read again right before the write, the sheet, the panel line and the notice
  const jobDeps: JobDeps = {
    storedDataset,
    setDataset: (ds) => gmSet(DATASET_KEY, JSON.stringify(ds)),
    saveSets,
    status: (line) => badge.status(line),
    announce,
    failJob,
    now: Date.now,
  };
  const failedIds = (problems: Finding[]) => (problems.length ? ` (${problems.map((p) => p.id).join(', ')} failed)` : '');
  const HOUR_MS = 60 * 60 * 1000;

  // the beta of every held symbol once a day (beta-sync.ts: Fidelity's screeners and price history, reads only). A run
  // that found nothing is tried again at most once an hour in this tab
  const betasJob = runJob<Awaited<ReturnType<typeof readBetas>>>({
    name: 'betas',
    label: 'beta',
    gapMs: HOUR_MS,
    canRun: () => typeof GM_xmlhttpRequest === 'function',
    ready: (stored) => stored.positions.length > 0,
    read: async (stored) => {
      const run = await readBetas(stored, stored.betas, betaRequest(gmFetch(GM_xmlhttpRequest!)), new Date());
      report(['betas.stock', 'betas.etf', 'betas.chart'], run.problems);
      return run;
    },
    // saved when today brought something (or there is nothing to ask): a run that found nothing tries again later
    keep: (run) => !!run.today || !run.asked,
    merge: (latest, run) => ({ ...latest, betas: run.betas, betasAt: new Date().toISOString() }),
    set: 'betas',
    done: (run, saved) => ({
      status: `${run.problems.length ? '!' : ''}beta: ${run.found} of ${run.held}${failedIds(run.problems)} · ${time()}`,
      notice: run.problems.length
        ? { level: 'error', words: betasFailed(run.found, run.held, run.problems.map((p) => p.id)) }
        : { level: 'ok', words: betasRead(run.found, run.held, saved) },
    }),
  }, jobDeps);

  // the price ranges 1W to 10Y of held funds once a day (ranges-sync.ts: Fidelity's price history, a GET per 5 funds,
  // reads only). A run that found nothing is tried again at most once an hour in this tab
  const rangesJob = runJob<Awaited<ReturnType<typeof readRanges>>>({
    name: 'ranges',
    label: 'price ranges',
    gapMs: HOUR_MS,
    canRun: () => typeof GM_xmlhttpRequest === 'function',
    ready: (stored) => stored.positions.length > 0,
    read: async (stored) => {
      const run = await readRanges(stored, stored.ranges, rangesRequest(gmFetch(GM_xmlhttpRequest!)), new Date(), feedlessOf(gmGet<unknown>(FEEDLESS_KEY, null)), stored.candles);
      report(['ranges.chart'], run.problems);
      return run;
    },
    // saved when today brought something or every request was answered (a fund with no history at all is not asked
    // again every hour); a run whose every request failed tries again in an hour
    keep: (run) => !!run.today || !run.problems.length,
    merge: (latest, run) => ({ ...latest, ranges: run.ranges, rangesAt: new Date().toISOString(), candles: run.candles, rangesAsked: run.symbols }),
    set: 'ranges',
    done: (run, saved) => ({
      status: `${run.problems.length ? '!' : ''}price ranges: ${run.found} of ${run.asked} funds${failedIds(run.problems)} · ${time()}`,
      notice: run.problems.length
        ? { level: 'error', words: rangesFailed(run.found, run.asked, run.problems.map((p) => p.id)) }
        : { level: 'ok', words: rangesRead(run.found, run.asked, saved) },
    }),
  }, jobDeps);

  // Fidelity's investment results (shared/performance.ts): once a day, per account, the Performance page's own request
  const perfJob = runJob<{ fresh: ReturnType<typeof parsePerf>; n: number }>({
    name: 'performance',
    label: 'investment results',
    gapMs: HOUR_MS,
    ready: () => here().length > 0,
    read: async () => {
      const fresh = parsePerf(await pagePost(PERF_FLOW_URL, perfRequest(here())));
      const n = Object.keys(fresh.accounts).length;
      if (!n) throw new Error('the answer named no account');
      return { fresh, n };
    },
    merge: (latest, { fresh }) => ({ ...latest, performance: { asOf: fresh.asOf, accounts: { ...(latest.performance?.accounts ?? {}), ...fresh.accounts } }, performanceAt: new Date().toISOString() }),
    set: 'performance',
    done: ({ fresh, n }, saved) => ({ status: `investment results: ${n} accounts, as of ${fresh.asOf} · ${time()}`, notice: { level: 'ok', words: perfRead(n, fresh.asOf, saved) } }),
    failMax: 200,
  }, jobDeps);

  // Fidelity's Tax Info YTD summary (shared/tax-summary.ts): the 1099 boxes and the gains of the taxable accounts on
  // this page (a Roth or another retirement account gets no 1099), one request a year for all of them: the
  // current year each time, the past years ADP has pay of once (tax-summary-sync.ts).
  // Due every hour and after a read of Positions, never within 5 minutes of the last read or try (taxSummaryDue)
  const taxSummaryMine = () => here().filter(taxable);
  const taxSummaryJob = runJob<TaxSummaryRun & { mine: Account[] }>({
    name: 'taxSummary',
    label: 'tax summary',
    gapMs: 0,
    canRun: () => taxSummaryMine().length > 0,
    read: async (stored) => {
      const mine = taxSummaryMine();
      const payYears = (parseWorkforceStore(gmGet<string>(WORKFORCE_KEY, ''))?.years ?? []).map((y) => y.year);
      // the New York day (Fidelity's) picks the tax years to read
      return { mine, ...await readTaxSummary(stored.taxSummary, mine, payYears, cleanTaxYearsAsked(gmGet<unknown>(TAX_YEARS_ASKED_KEY, null)), nyDay(new Date()), pagePost) };
    },
    merge: (latest, { summary }) => ({ ...latest, taxSummary: seedTaxes(summary, latest.taxSummary), taxSummaryAt: new Date().toISOString() }),
    kept: ({ mine, asked }) => { wasRead(mine, 'taxSummary'); gmSet(TAX_YEARS_ASKED_KEY, asked); },
    set: 'taxes',
    // it speaks the first time and when the sheet got new numbers, so a read every hour or after each read of
    // Positions does not ring for nothing
    done: ({ years, n, failed }, saved, stored) => ({
      status: `${failed.length ? '!' : ''}tax summary: ${n} accounts, ${years.join(', ')}${failed.length ? `, not read: ${failed.join(', ')}` : ''} · ${time()}`,
      notice: saved || !stored.taxSummary ? { level: 'ok', words: taxSummaryRead(n, years.join(', '), saved) } : undefined,
    }),
    failMax: 200,
  }, jobDeps);
  const taxSummaryNext = (): boolean => {
    // the oldest last read among the taxable accounts of this page (the others are never read, so never marked)
    const at = oldestRead(readsOf(gmGet<unknown>(READS_KEY, null)), taxSummaryMine(), 'taxSummary');
    const stored = at ? Date.parse(at) : NaN;
    const last = Math.max(Number.isNaN(stored) ? 0 : stored, taxSummaryJob.tried());
    const grid = Date.parse(storedDataset()?.builtAt ?? '');
    return taxSummaryDue(last || null, Number.isNaN(grid) ? null : grid, Date.now());
  };

  // the positions closed in each tax year and their lots (realized-sync.ts): every account of this login, protected ones
  // too, with the context the page's own requests carried. Due like the tax summary, and every 5 minutes while lots
  // are left for the next run (realizedDue). Without a context nothing is asked and nothing is marked read
  const realizedMine = () => here().map((a) => a.number);
  const REALIZED_CHECKS = ['closed-positions-shape', 'closed-positions-money', 'closed-account-sum', 'closed-lots-shape', 'closed-lots-sum', 'closed-context-token'];
  let tokenReported = false; // closed-context-token: once a page load
  const realizedNext = (): boolean => {
    const at = oldestRead(readsOf(gmGet<unknown>(READS_KEY, null)), here(), 'realized');
    const last = at ? Date.parse(at) : NaN;
    const grid = Date.parse(storedDataset()?.builtAt ?? '');
    const stored = storedRealized();
    const mine = realizedMine();
    const pending = contextReady(pageContext) && !!stored && Object.keys(stored.years).some((y) => lotsToRead(stored, y, mine).length > 0);
    return realizedDue(Number.isNaN(last) ? null : last, Number.isNaN(grid) ? null : grid, pending, Date.now());
  };
  const syncRealized = async () => {
    const ctx = pageContext;
    // the page sent its pico and customer id but no request token (step 0 of the plan: both reads answer 403 without it)
    const noToken = !!ctx && !!ctx.pico && !!ctx.externalCustId && !ctx.csrf;
    if (!contextReady(ctx)) {
      if (noToken && !tokenReported) {
        tokenReported = true;
        report(['closed-context-token'], [{ id: 'closed-context-token', level: 'warning', problem: 'the page sent no x-csrf-token and keeps no window.ap126216PWE.ctoken' }]);
      }
      badge.status(say(noToken ? REALIZED_NO_TOKEN : REALIZED_WAITING));
      return;
    }
    try {
      badge.status('closed positions: reading…');
      const prev = storedRealized();
      const mine = here();
      const run = await readRealized(prev, mine.map((a) => a.number), ctx, nyDay(new Date()), new Date().toISOString(), { postJson: pagePost, postText: pagePostText, wait: (ms) => new Promise<void>((r) => setTimeout(r, ms)) });
      report(REALIZED_CHECKS, run.problems);
      const store = afterRead(run.store, prev, storedRealized(), seedRealized);
      const changed = !sameRealized(prev, store);
      if (changed) {
        const raw = JSON.stringify(store);
        gmSet(REALIZED_KEY, raw);
        realizedMemo.prime(raw, store);
      }
      wasRead(mine, 'realized');
      const failed = run.problems.some((p) => p.level === 'error');
      badge.status(`${failed ? '!' : ''}closed positions: ${run.positions} of ${run.years.join(', ')}, lots of ${run.lotsRead}${run.lotsLeft ? `, ${run.lotsLeft} left` : ''}${failedIds(run.problems)} · ${time()}`);
      const saved = await saveSets(['realized']);
      if (changed || !prev) announce('ok', realizedRead(run.positions, run.lotsRead, run.lotsLeft, saved));
    } catch (err) {
      // a refused token (closedpositions 403) is not sent again: the next request of the page brings a fresh context
      pageContext = null;
      badge.status(`!closed positions: ${err instanceof Error ? err.message : String(err)}`);
      failJob('realized', err);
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
      if (betasDue(storedDataset(), new Date())) await betasJob.run();
      if (rangesDue(storedDataset(), new Date(), feedlessOf(gmGet<unknown>(FEEDLESS_KEY, null)))) await rangesJob.run();
      // a run that failed is tried again at most once an hour in this tab (as the jobs' gapMs)
      if (Date.now() - closesTried >= HOUR_MS && closesDue(closesNow(), closesTracked(), new Date())) { closesTried = Date.now(); await syncCloses(); }
      if (perfDue(storedDataset(), new Date())) await perfJob.run();
      if (taxSummaryMine().length && taxSummaryNext()) await taxSummaryJob.run();
      if (realizedNext()) await syncRealized();
      // the last one: a run of 40 tickers takes some seconds, the rest waits for the next tick
      if (payoutsDue()) await syncPayouts();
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
    // a message the browser delivered (postMessage), never an event a page script built and dispatched itself:
    // anything else could hand this tab a made-up positions copy and have it written to the spreadsheet
    if (!e.isTrusted) return;
    if (e.origin !== location.origin || !e.data || e.data.source !== PAGE_TAG) return;
    if (e.data.type === 'error') {
      badge.status(`!page reader: ${String(e.data.message)}`);
      report(['grid.api'], [{ id: 'grid.api', level: 'error', problem: String(e.data.message).slice(0, 200) }]);
      announce('error', jobFailed('page', String(e.data.message)));
      return;
    }
    // the Closed positions view of the page (inject.ts): realized gains, not holdings, so nothing is read, checked or written
    // the context of the page's own poswebex requests (inject.ts contextWatcher): kept in memory only, nothing else here
    if (e.data.type === 'context') {
      const { pico, externalCustId, csrf } = e.data as { pico?: unknown; externalCustId?: unknown; csrf?: unknown };
      if (typeof pico !== 'string' || !pico || typeof externalCustId !== 'string' || typeof csrf !== 'string') return;
      pageContext = { pico, externalCustId: externalCustId || pageContext?.externalCustId || '', csrf: csrf || pageContext?.csrf || '' };
      return;
    }
    if (e.data.type === 'view' && e.data.view === 'closed') {
      badge.status(`Fidelity shows Closed positions: nothing read, open the Positions view to read${back}`);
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
      const r = report(GRID_CHECKS, checkGridRows(rows).concat(leftOutFindings(e.data.left), checkPage(document, onPositions()), gaps.map((problem): Finding => ({ id: 'grid.total', level: 'warning', problem }))));
      // only what this read checked: a finding of another page (an old sign-in one) is not a change of the grid
      const mine = findingsOf(r.findings, GRID_CHECKS);
      // Fidelity's own outage banner on the page: a temporary problem of the source, never "Fidelity changed"
      const outage = outageText(document.body ? document.body.innerText : '');
      const broken = outage ? [] : mine.filter((f) => f.level === 'error');
      // a read whose rows cannot be trusted (a field gone, percents in other units) is kept out of the stored copy and the sheet
      const store = shouldStore(mine);
      if (outage) badge.sheets(`Fidelity: ${outage}`);
      if (broken.length) badge.sheets(`!Fidelity changed: ${broken.map((f) => f.id).join(', ')} (details in ⚙️ of the viewer)`);
      const merged = store ? mergeDatasets(storedDataset(), ds) : null;
      const plan = planRead({
        store, wasAsked, first, watching: watching(), now, lastWrite,
        accounts: merged ? merged.accounts.length : ds.accounts.length,
        positions: merged ? merged.positions.length : ds.positions.length,
        asOf: ds.asOf, broken: mine.filter((f) => f.level === 'error').map((f) => f.id),
      });
      if (merged) gmSet(DATASET_KEY, JSON.stringify(merged));
      gmSet(RUN_KEY, JSON.stringify(plan.run));
      const line = `read: ${ds.accounts.length} accounts, ${ds.positions.length} positions`;
      badge.status(`${line} · ${time()}${watching() ? ' · watching' : ''}${back}${ds.asOf ? `\n${ds.asOf}` : ''}`);
      const write = plan.write;
      if (write) lastWrite = now;
      // a sync or the first read of a page is a job worth a notice; the reads of 👀 between them (every 30 s) are not
      const told = plan.told;
      void (async () => {
        const saved = write ? await saveSets(plan.sets) : false;
        const outageDue = Date.now() - gmGet<number>(VIEW_NOTICE_KEY, 0) >= OUTAGE_NOTICE_GAP_MS;
        const viewMissing = mine.some((f) => f.id === 'grid.view');
        const viewDue = !outage && !broken.length && viewMissing && Date.now() - gmGet<number>(VIEW_NOTICE_KEY, 0) >= VIEW_NOTICE_GAP_MS;
        if (outage && outageDue) gmSet(VIEW_NOTICE_KEY, Date.now());
        if (viewDue) gmSet(VIEW_NOTICE_KEY, Date.now());
        const notice = readNotice({ outage, problems: brokenProblems(mine), viewMissing, told, saved, accounts: ds.accounts.length, positions: ds.positions.length, outageDue, viewDue });
        if (notice) announce(notice.level, notice.words);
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

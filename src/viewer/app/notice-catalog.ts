/// <reference lib="esnext" />
// Every kind of notice there is, for the notifications map at #notices (owner 2026-12-05: "collect all out possible
// different kinds of notifications ... as a map"; shared/notice-log.ts): one entry a kind with a sample made by the real
// builders of shared/notice-words.ts with made-up values, so the map shows the kinds that never happened yet too. Each
// entry is a call the script or the viewer really makes (userscript/common.ts announceNotice, app/data.ts autoWatch,
// app/pulse-notice.ts); notice-catalog.test.ts checks that every sentence key is in a sample and every kind is unique.
// A new notice in the code gets its entry here
import { noticeOf, type Notice, type NoticeLevel, type NoticeSite } from '../../shared/notice';
import { groupOfKind, noticeKind, type NoticeGroup, type NoticeLog } from '../../shared/notice-log';
import {
  NO_POSITIONS, NO_READER, SHEETS_WAITING, VIEW_MISSING, adpDaysDone, adpGaps, adpDaysStart, adpLogoffLoop, adpMaintenance, adpRead, adpSiteDown, balancesRead, betasFailed, betasRead, rangesFailed, rangesRead, closesFailed, closesRead, codeAsked, sweepSell, fidelityChanged, jobFailed,
  WORKFORCE_SSO_OWNER, jobTrouble, loginNotForm, loginRefused, loginTooSoon, payoutsRead, perfRead, positionsRead, realizedRead, REALIZED_NO_TOKEN, REALIZED_WAITING, sheetWaitsAllow, sheetsFailed, siteOutage, taxRead, taxSummaryRead,
  transactionsFailed, transactionsRead, workforceRead, workforceSigninFailed, workforceTrouble, type Word,
} from '../../shared/notice-words';
import { BLOCKED_WINDOW } from './data';
import { attemptGap } from '../../shared/sites';
import type { NoticeFilter } from './notice-filter';
import { updateWords } from './pulse-notice';
import { sectorPeFailed, sectorPeSame, sectorPeUnreadable, sectorPeUpdated } from './sector-pe-notice';

/** one kind: its group and level, the sample the map shows until it happens, `also` its other forms (the same kind) */
interface CatalogEntry { kind: string; group: NoticeGroup; level: NoticeLevel; sample: Notice; also: Notice[] }

const entry = (group: NoticeGroup, level: NoticeLevel, site: NoticeSite | undefined, words: readonly Word[], also: (readonly Word[])[]): CatalogEntry => {
  const sample = noticeOf(level, words, 0, site);
  return { kind: noticeKind(sample, group === 'app'), group, level, sample, also: also.map((w) => noticeOf(level, w, 0, site)) };
};
/** a notice of a site tab of the script */
const of = (group: NoticeSite, level: NoticeLevel, words: readonly Word[], ...also: (readonly Word[])[]): CatalogEntry => entry(group, level, group, words, also);
/** a notice of the viewer itself: about a site's page (a pulse) or none */
const own = (level: NoticeLevel, words: readonly Word[], site?: NoticeSite): CatalogEntry => entry('app', level, site, words, []);

// made-up values only (public repo): an error as the script would tell it
const oops = new Error('Unexpected answer: HTTP 500');
const down = new Error('HTTP 503');
const FIDELITY_JOBS = ['positions', 'balances', 'transactions', 'tax', 'betas', 'ranges', 'closes', 'performance', 'taxSummary', 'realized', 'payouts'] as const;
const logins = (group: 'fidelity' | 'adp', site: string): CatalogEntry[] => [
  of(group, 'warning', codeAsked(site)), of(group, 'warning', loginRefused(site)), of(group, 'warning', loginTooSoon(site, attemptGap(group) / 60_000)), of(group, 'error', loginNotForm(site)),
];

export const NOTICE_CATALOG: readonly CatalogEntry[] = [
  // Fidelity: each read that worked, saved to the sheet or not
  of('fidelity', 'ok', positionsRead(6, 120, true)), of('fidelity', 'ok', positionsRead(6, 120, false)),
  of('fidelity', 'ok', balancesRead(5, 6, true)), of('fidelity', 'ok', balancesRead(5, 6, false)),
  of('fidelity', 'ok', transactionsRead(800, 12)), of('fidelity', 'ok', transactionsRead(800, 0)),
  of('fidelity', 'ok', taxRead(40, true)), of('fidelity', 'ok', taxRead(40, false)),
  of('fidelity', 'ok', betasRead(30, 32, true)), of('fidelity', 'ok', betasRead(30, 32, false)),
  of('fidelity', 'ok', rangesRead(4, 5, true)), of('fidelity', 'ok', rangesRead(4, 5, false)),
  of('fidelity', 'ok', closesRead(4, 5, true)), of('fidelity', 'ok', closesRead(4, 5, false)),
  of('fidelity', 'ok', perfRead(6, '2026-01-02', true)), of('fidelity', 'ok', perfRead(6, '2026-01-02', false)),
  of('fidelity', 'ok', taxSummaryRead(3, '2025, 2026', true)), of('fidelity', 'ok', taxSummaryRead(3, '2025, 2026', false)),
  of('fidelity', 'ok', realizedRead(12, 9, 3, true)), of('fidelity', 'ok', realizedRead(12, 9, 3, false)), of('fidelity', 'ok', realizedRead(12, 0, 0, false)),
  // what stands in the way: the site, the browser, a step of the owner (orange)
  of('fidelity', 'warning', siteOutage('Fidelity', 'We are experiencing technical difficulties')),
  of('fidelity', 'warning', VIEW_MISSING),
  of('fidelity', 'ok', payoutsRead(4, true)), of('fidelity', 'ok', payoutsRead(4, false)),
  of('fidelity', 'warning', REALIZED_WAITING),
  of('fidelity', 'warning', REALIZED_NO_TOKEN),
  of('fidelity', 'warning', NO_READER),
  of('fidelity', 'warning', SHEETS_WAITING),
  of('fidelity', 'warning', sheetWaitsAllow('abc1234')),
  of('fidelity', 'warning', sheetsFailed(down)),
  of('fidelity', 'warning', transactionsFailed(1, ['...1234: HTTP 503'])),
  ...FIDELITY_JOBS.map((job) => of('fidelity', 'warning', jobTrouble(job, down))),
  // something of ours broke (red)
  of('fidelity', 'error', fidelityChanged(['grid.rowTypes: no POSITION rows'])),
  of('fidelity', 'error', sheetsFailed(oops)),
  of('fidelity', 'error', transactionsFailed(1, ['...1234: Unexpected answer'])),
  of('fidelity', 'error', betasFailed(28, 32, ['beta.screener'])),
  of('fidelity', 'error', rangesFailed(3, 5, ['ranges.chart'])),
  of('fidelity', 'error', closesFailed(3, 5, ['closes.chart'])),
  of('fidelity', 'error', jobFailed('page', 'grid api is not ready')),
  of('fidelity', 'error', NO_POSITIONS),
  ...FIDELITY_JOBS.map((job) => of('fidelity', 'error', jobFailed(job, oops))),
  ...logins('fidelity', 'Fidelity'),
  // the ADP 401k on mykplan and the ADP Workforce pay statements
  of('adp', 'ok', adpRead(90, 3), adpRead(90, -2)), of('adp', 'ok', adpRead(90, 0)),
  // the read of the past 401k days: its first part and its end
  of('adp', 'ok', adpDaysStart(880, '2023-07-05')), of('adp', 'ok', adpDaysDone(860, '2023-07-05')),
  of('adp', 'ok', workforceRead({ payDates: 1, lastPayDate: '2026-12-05', w2: 0, years: [] }, 2, 2), workforceRead({ payDates: 0, lastPayDate: '', w2: 1, years: ['2025'] }, 2, 2)), of('adp', 'ok', workforceRead({ payDates: 0, lastPayDate: '', w2: 0, years: [] }, 2, 2)),
  of('adp', 'warning', adpSiteDown('noPrice'), adpSiteDown('trouble')),
  // ADP's maintenance page, with the time it names or none, and Workforce's "Sign In Failed" box (orange: the site's side)
  of('adp', 'warning', adpMaintenance('mykplan', 'Dec 5, 6:00 AM')),
  of('adp', 'warning', adpMaintenance('ADP', null)),
  of('adp', 'warning', adpLogoffLoop('12:10 PM')),
  // a fund of the 401k history whose balance lines do not add up: a row type the app does not know (review FIN10)
  of('adp', 'warning', adpGaps([{ fund: 'DEMO INDEX FUND', from: '2026-10-01', to: '2026-10-31', gap: '$500.00' }])),
  of('adp', 'warning', workforceSigninFailed(null), workforceSigninFailed('12:10 PM')),
  // ADP's sign-in of Workforce still asked for the form after the mykplan sign-in: the owner signs in there (orange)
  of('adp', 'warning', WORKFORCE_SSO_OWNER),
  // a pay statements read failed on the connection or ADP's own "Something went wrong": the tab reloads the page later
  of('adp', 'warning', workforceTrouble(true, '12:10 PM')),
  of('adp', 'warning', workforceTrouble(false, '12:10 PM')),
  // a session that keeps ending is told as the failed read itself, orange like a trouble of the site
  of('adp', 'warning', jobTrouble('adp', down), jobFailed('adp', new Error('The mykplan session ended'))),
  of('adp', 'warning', jobTrouble('workforce', down), jobFailed('workforce', new Error('Signed out of ADP'))),
  // a write of the ADP tabs' data that failed, told apart from the read (userscript/common.ts failedWrite)
  of('adp', 'warning', sheetsFailed(down)),
  of('adp', 'error', sheetsFailed(oops)),
  of('adp', 'error', jobFailed('adp', oops)),
  of('adp', 'error', jobFailed('workforce', oops)),
  ...logins('adp', 'ADP'),
  // the viewer's own: the browser blocked the Fidelity window, cards that glowed with new data
  own('warning', BLOCKED_WINDOW),
  own('ok', updateWords(['Balance', 'Positions'], 'fidelity'), 'fidelity'),
  // the take profit notice of the Sweeps (app/sweep-notice.ts): made-up symbols, more than a notice holds
  own('ok', sweepSell(['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF', 'GGGG'].map((symbol, i) => ({ symbol, chips: i ? 'PWH' : 'ATH PMH' }))), 'fidelity'),
  // the Stocks sector P/E history mirrored into the sheet: new or changed rows, nothing new, a failure
  entry('app', 'ok', undefined, sectorPeUpdated(12, 0), [sectorPeUpdated(0, 3), sectorPeUpdated(12, 3)]),
  own('ok', sectorPeSame(1650)),
  own('warning', sectorPeUnreadable('shape')),
  own('warning', sectorPeUnreadable('json')),
  own('error', sectorPeFailed('Google Sheets 503 on update rows of stocks_sector_pe: The service is currently unavailable.')),
];

/** one line of the map: the kind, its last notice (null: not seen yet) and the sample shown until then */
export interface MapRow { kind: string; group: NoticeGroup; level: NoticeLevel; last: Notice | null; sample: Notice }

/**
 * The rows of the map for a log: every kind of the catalog and every kind seen that the catalog does not know (a script of
 * another version), the seen ones first, newest on top, then the rest in the catalog's order
 */
export function mapRows(log: NoticeLog, catalog: readonly CatalogEntry[] = NOTICE_CATALOG): MapRow[] {
  const known = new Set(catalog.map((e) => e.kind));
  const rows: MapRow[] = catalog.map((e) => ({ kind: e.kind, group: e.group, level: e.level, last: log[e.kind] ?? null, sample: e.sample }));
  Object.keys(log).filter((k) => !known.has(k)).forEach((kind) => {
    const n = log[kind]!;
    rows.push({ kind, group: groupOfKind(kind), level: n.level, last: n, sample: n });
  });
  const seen = rows.filter((r) => r.last).sort((a, b) => b.last!.at - a.last!.at);
  return seen.concat(rows.filter((r) => !r.last));
}

/** the rows a filter keeps: a level (seen or not), or only the seen ones */
export const filterRows = (rows: readonly MapRow[], filter: NoticeFilter): MapRow[] =>
  rows.filter((r) => (filter === 'all' ? true : filter === 'seen' ? !!r.last : r.level === filter));

/** the counters on top: kinds seen of all, and the errors and warnings among the latest notices */
export function mapCounts(rows: readonly MapRow[]): { seen: number; all: number; errors: number; warnings: number } {
  const seen = rows.filter((r) => r.last);
  return { seen: seen.length, all: rows.length, errors: seen.filter((r) => r.level === 'error').length, warnings: seen.filter((r) => r.level === 'warning').length };
}

/** the two logs as one for the map: the script's kinds and the viewer's own never share a kind (their groups differ) */
export const mergeLogs = (script: NoticeLog, own: NoticeLog): NoticeLog => ({ ...script, ...own });

/// <reference lib="esnext" />
// What the sector P/E mirror says (notification rules of the repo: one thing a line under "... updated:" or "... checked:", a
// failure titled "... failed" with the error under it). Words are keys of i18n/ru.ts
import type { Word } from '../../shared/notice-words';
import { noticeOf, pushNotice } from '../../shared/notice';
import { notices, notifyOn } from './data';
import { noteOwn } from './notice-logs';
import type { SectorPeResult } from './sector-pe-sync';

export const sectorPeUpdated = (added: number, updated: number): Word[] => {
  const out: Word[] = [{ key: 'Sector P/E history updated:' }];
  if (added) out.push({ key: '{n} new rows', params: { n: added } });
  if (updated) out.push({ key: '{n} updated rows', params: { n: updated } });
  return out;
};
export const sectorPeSame = (total: number): Word[] => [{ key: 'Sector P/E history checked:' }, { key: 'nothing new in {n} rows', params: { n: total } }];
export const sectorPeFailed = (error: string): Word[] => [{ key: 'Sector P/E history update failed' }, { key: '{error}', params: { error: error.slice(0, 200) } }];

export const sectorPeStale = (asOf: string): Word[] => [{ key: 'Sector P/E: the Stocks feed stopped' }, { key: 'its last day is {date}, more than 3 workdays ago', params: { date: asOf } }];
export const sectorPeUnreadable = (problem: 'json' | 'shape'): Word[] => [{ key: problem === 'json' ? 'Sector P/E: sectors.json is not valid JSON, the sheet is not updated' : 'Sector P/E: sectors.json has an unknown shape, the sheet is not updated' }];

let lastFailure = '';
let lastProblem = '';
let lastStale = '';
/**
 * the notice of a result, or none (skipped, no feed yet, the same unreadable feed again, a lost sign-in that the cloud
 * button already shows, the same failure again); a stopped feed gets one warning per its last day, before the result's own
 */
export function announceSectorPe(r: SectorPeResult): void {
  if ((r.kind === 'done' || r.kind === 'skipped') && r.stale && r.stale !== lastStale) {
    lastStale = r.stale;
    show(noticeOf('warning', sectorPeStale(r.stale), Date.now()));
  }
  let n;
  if (r.kind === 'done') {
    lastFailure = '';
    lastProblem = '';
    n = noticeOf('ok', r.added || r.updated ? sectorPeUpdated(r.added, r.updated) : sectorPeSame(r.total), Date.now());
  } else if (r.kind === 'unreadable' && r.problem !== lastProblem) {
    lastProblem = r.problem;
    n = noticeOf('warning', sectorPeUnreadable(r.problem), Date.now());
  } else if (r.kind === 'failed' && !r.signIn && r.error !== lastFailure) {
    lastFailure = r.error;
    n = noticeOf('error', sectorPeFailed(r.error), Date.now());
  } else return;
  show(n);
}
function show(n: ReturnType<typeof noticeOf>): void {
  noteOwn(n);
  if (notifyOn.get()) notices.set(pushNotice(notices.get(), n));
}

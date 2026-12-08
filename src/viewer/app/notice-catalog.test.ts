/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { noticeOf } from '../../shared/notice';
import { noticeKind } from '../../shared/notice-log';
import { NOTICE_KEYS, jobFailed } from '../../shared/notice-words';
import { RU } from './i18n/ru';
import { NOTICE_CATALOG, filterRows, mapCounts, mapRows, mergeLogs } from './notice-catalog';
import { asNoticeFilter } from './notice-filter';

test('the catalog holds every sentence a notice can say, each kind once, each sample of its own kind', () => {
  const said = new Set(NOTICE_CATALOG.flatMap((e) => [e.sample].concat(e.also)).flatMap((n) => (n.words ?? []).map((w) => w.key)));
  expect(NOTICE_KEYS.filter((k) => !said.has(k))).toEqual([]);
  const kinds = NOTICE_CATALOG.map((e) => e.kind);
  expect(kinds.length).toBe(new Set(kinds).size);
  NOTICE_CATALOG.forEach((e) => {
    expect(noticeKind(e.sample, e.group === 'app')).toBe(e.kind);
    expect(e.sample.level).toBe(e.level);
    e.also.forEach((n) => expect(noticeKind(n, e.group === 'app')).toBe(e.kind));
    // a site's notice names it, as the script's always do
    if (e.group !== 'app') expect(e.sample.site).toBe(e.group);
  });
  // the viewer's own kinds are there, and every line of every sample is said in Russian too
  expect(NOTICE_CATALOG.filter((e) => e.group === 'app').map((e) => e.level).sort()).toEqual(['error', 'ok', 'ok', 'ok', 'ok', 'warning', 'warning', 'warning']);
  expect(Array.from(said).filter((k) => !(k in RU))).toEqual([]);
});

test('the map: the seen kinds first, newest on top, unknown kinds kept, then the rest in the catalog order', () => {
  const failed = noticeOf('error', jobFailed('betas', new Error('x')), 300, 'fidelity');
  const blocked = noticeOf('warning', [{ key: 'The browser blocked the Fidelity window: press 👀 to start watching' }], 200);
  const unknown = noticeOf('ok', [{ key: 'A sentence of a newer script' }], 100, 'adp');
  const log = mergeLogs({ [noticeKind(failed)]: failed, [noticeKind(unknown)]: unknown }, { [noticeKind(blocked, true)]: blocked });
  const rows = mapRows(log);
  expect(rows.slice(0, 3).map((r) => r.kind)).toEqual([noticeKind(failed), noticeKind(blocked, true), 'adp:ok:A sentence of a newer script']);
  expect(rows[2]!.group).toBe('adp');
  expect(rows.length).toBe(NOTICE_CATALOG.length + 1);
  expect(rows.slice(3).every((r) => r.last === null)).toBe(true);
  expect(rows[3]!.kind).toBe(NOTICE_CATALOG[0]!.kind);
  expect(mapCounts(rows)).toEqual({ seen: 3, all: NOTICE_CATALOG.length + 1, errors: 1, warnings: 1 });
  expect(filterRows(rows, 'seen').length).toBe(3);
  expect(filterRows(rows, 'error').every((r) => r.level === 'error')).toBe(true);
  expect(filterRows(rows, 'error').length).toBe(NOTICE_CATALOG.filter((e) => e.level === 'error').length);
  expect(filterRows(rows, 'all').length).toBe(rows.length);
  expect(mapCounts(mapRows({}))).toEqual({ seen: 0, all: NOTICE_CATALOG.length, errors: 0, warnings: 0 });
  expect(asNoticeFilter('warning')).toBe('warning');
  expect(asNoticeFilter('junk')).toBe('all');
});

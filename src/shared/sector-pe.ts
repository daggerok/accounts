/// <reference lib="esnext" />
// The Stocks sector P/E history as rows of the sheet tab `stocks_sector_pe` (owner 2026-12-07: "my app should work on
// autopilot mode"; plan stocks-sector-pe-plan step 3). The source of truth is the public feed
// https://daggerok.github.io/Stocks/api/stocks/sectors.json (the Stocks core, `SectorsDoc`); this file only turns that
// document into rows and says what the tab lacks. Pure: no fetch, no sheet, no clock (the viewer's sector-pe-sync.ts does
// the I/O). One row is one group at one date and granularity: id = `date|group|granularity`
import { defineTab, type Cell } from './sheets/tabs';

export const GRANULARITIES = ['month', 'week', 'now'] as const;
export type Granularity = (typeof GRANULARITIES)[number];

/**
 * One row. Names follow the sheet naming rule (one thing, one name in every tab, spelled out): `group` is a sector or an
 * index of the Stocks config (`GroupDoc.id`), `ttm_net_income` = the trailing twelve months' net income of the counted
 * companies (`SectorPoint.netIncome`; with `basis` annual it is the last fiscal year's), `earnings_yield` = `earningsYield`,
 * `forward_pe` = `forwardPe`; appended later (architect review 2026-12-08, FUND1), so older tabs only grow: `counted` = the
 * companies whose earnings are counted (`SectorPoint.n`, out of `members`), `forward_coverage` = the share of the group's
 * market cap with a forward estimate (only `now` carries it), which tells how far `forward_pe` can be trusted
 */
export interface SectorPeRow {
  id: string;
  date: string;
  group: string;
  granularity: Granularity;
  pe?: number;
  earningsYield?: number;
  forwardPe?: number;
  coverage?: number;
  basis?: string;
  membership?: string;
  members?: number;
  cap?: number;
  ttmNetIncome?: number;
  method?: number;
  counted?: number;
  forwardCoverage?: number;
}

export const SECTOR_PE_TAB = defineTab<SectorPeRow>('stocks_sector_pe', [
  { key: 'date', kind: 'text' },
  { key: 'group', kind: 'text' },
  { key: 'granularity', kind: 'text', values: GRANULARITIES },
  { key: 'pe', kind: 'num', optional: true },
  { key: 'earningsYield', kind: 'num', optional: true },
  { key: 'forwardPe', kind: 'num', optional: true },
  { key: 'coverage', kind: 'num', optional: true },
  { key: 'basis', kind: 'text', optional: true },
  { key: 'membership', kind: 'text', optional: true },
  { key: 'members', kind: 'num', optional: true },
  { key: 'cap', kind: 'num', optional: true },
  { key: 'ttmNetIncome', kind: 'num', optional: true },
  { key: 'method', kind: 'num', optional: true },
  { key: 'counted', kind: 'num', optional: true },
  { key: 'forwardCoverage', kind: 'num', optional: true },
], (r) => r.id, 'id');

export const rowId = (date: string, group: string, granularity: string): string => `${date}|${group}|${granularity}`;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** a stored point (`SectorPoint`, or `now` that carries more) as a row; a point without a date is no row */
function rowOf(group: string, granularity: Granularity, point: unknown): SectorPeRow | null {
  if (!isObject(point)) return null;
  const date = text(point.date);
  if (!date) return null;
  const row: SectorPeRow = { id: rowId(date, group, granularity), date, group, granularity };
  const set = <K extends keyof SectorPeRow>(key: K, value: SectorPeRow[K] | undefined): void => { if (value !== undefined) row[key] = value; };
  // pe, earningsYield and forwardPe are null when the sum of earnings is not positive (n/m): an empty cell
  set('pe', num(point.pe));
  set('earningsYield', num(point.earningsYield));
  set('forwardPe', num(point.forwardPe));
  set('coverage', num(point.coverage));
  set('basis', text(point.basis));
  set('membership', text(point.membership));
  set('members', num(point.members));
  set('cap', num(point.cap));
  set('ttmNetIncome', num(point.netIncome));
  set('method', num(point.method));
  set('counted', num(point.n));
  set('forwardCoverage', num(point.forwardCoverage));
  return row;
}

/**
 * Every row of a sectors.json document: per group (the indexes, then the sectors) its month-ends, its weeks and its `now`.
 * null when the value is not a sectors document (a 404 page, an older shape): the caller then does nothing. Rows with the same
 * id collapse to the last one
 */
export function rowsOfDoc(doc: unknown): SectorPeRow[] | null {
  if (!isObject(doc) || (!isObject(doc.sectors) && !isObject(doc.indexes))) return null;
  const out = new Map<string, SectorPeRow>();
  (['indexes', 'sectors'] as const).forEach((kind) => {
    const groups = doc[kind];
    if (!isObject(groups)) return;
    Object.keys(groups).forEach((key) => {
      const g = groups[key];
      if (!isObject(g)) return;
      const id = text(g.id) ?? key;
      const add = (granularity: Granularity, point: unknown): void => {
        const r = rowOf(id, granularity, point);
        if (r) out.set(r.id, r);
      };
      (Array.isArray(g.monthly) ? g.monthly : []).forEach((p) => add('month', p));
      (Array.isArray(g.weekly) ? g.weekly : []).forEach((p) => add('week', p));
      add('now', g.now);
    });
  });
  return Array.from(out.values());
}

/** the sheet cells of a row */
export const cellsOf = (r: SectorPeRow): Cell[] => SECTOR_PE_TAB.toRow(r);

// a number read back from the sheet may differ from the written one in the last digits
const sameCell = (a: Cell | undefined, b: Cell | undefined): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
  return String(a ?? '') === String(b ?? '');
};
/** the two rows would show the same cells */
export const sameRow = (a: SectorPeRow, b: SectorPeRow): boolean => {
  const x = cellsOf(a);
  const y = cellsOf(b);
  return x.length === y.length && x.every((c, i) => sameCell(c, y[i]));
};

/** the date a document is as of: its `asOf`, else the latest `now` row; '' when neither */
export function docAsOf(doc: unknown, rows: readonly SectorPeRow[]): string {
  const given = isObject(doc) ? text(doc.asOf) : undefined;
  return given ?? rows.reduce((m, r) => (r.granularity === 'now' && r.date > m ? r.date : m), '');
}
/** how many Monday to Friday dates come after `from` up to and including `to` (0 when `to` is not after it) */
export function workdaysAfter(from: string, to: string): number {
  let n = 0;
  for (let ms = Date.parse(`${from}T00:00:00Z`) + 86_400_000, end = Date.parse(`${to}T00:00:00Z`); ms <= end; ms += 86_400_000) {
    const d = new Date(ms).getUTCDay();
    if (d !== 0 && d !== 6) n += 1;
  }
  return n;
}
/**
 * A feed the Stocks app stopped updating (architect review 2026-12-08, FUND2): its document is as of more than this many
 * workdays before today (New York). The Stocks data runs every workday, so a holiday or a missed round stays under it
 */
export const STALE_WORKDAYS = 3;
export const isStaleFeed = (asOf: string, today: string): boolean => !!asOf && workdaysAfter(asOf, today) > STALE_WORKDAYS;

export interface StoredRow { row: number; rec: SectorPeRow }
export interface SectorPeDiff {
  /** rows of the tab whose cells change (a differing id, or the `now` of a group moved to its new date) */
  updates: { row: number; rec: SectorPeRow }[];
  /** rows to blank: a second `now` row of a group */
  clears: number[];
  /** ids not in the tab yet, in the order of the document */
  appends: SectorPeRow[];
  added: number;
  updated: number;
  unchanged: number;
}

/**
 * What the tab lacks of the document. A stored id is updated only when its cells differ, a new id is appended; a frozen month
 * or week row is the same in every document, so it only ever lands as new. `now` is one row a group: the group's stored `now`
 * row is overwritten in place with the new date (a second one is blanked), none stored = appended. Rows of the tab that the
 * document does not have (older weeks, a group gone from the config) stay as they are
 */
export function diffRows(stored: readonly StoredRow[], incoming: readonly SectorPeRow[]): SectorPeDiff {
  const byId = new Map<string, StoredRow>();
  const nowOf = new Map<string, StoredRow[]>();
  stored.forEach((s) => {
    if (!byId.has(s.rec.id)) byId.set(s.rec.id, s);
    if (s.rec.granularity === 'now') nowOf.set(s.rec.group, (nowOf.get(s.rec.group) ?? []).concat([s]));
  });
  const diff: SectorPeDiff = { updates: [], clears: [], appends: [], added: 0, updated: 0, unchanged: 0 };
  const seenIds = new Set<string>();
  incoming.forEach((r) => {
    if (seenIds.has(r.id)) return;
    seenIds.add(r.id);
    if (r.granularity !== 'now') {
      const s = byId.get(r.id);
      if (!s) { diff.appends.push(r); diff.added += 1; } else if (sameRow(s.rec, r)) diff.unchanged += 1; else { diff.updates.push({ row: s.row, rec: r }); diff.updated += 1; }
      return;
    }
    const rows = nowOf.get(r.group) ?? [];
    if (!rows.length) { diff.appends.push(r); diff.added += 1; return; }
    // the row that already has this id is kept, else the first one is moved to the new date
    const keep = rows.find((s) => s.rec.id === r.id) ?? rows[0]!;
    if (sameRow(keep.rec, r)) diff.unchanged += 1; else { diff.updates.push({ row: keep.row, rec: r }); diff.updated += 1; }
    rows.forEach((s) => { if (s !== keep) diff.clears.push(s.row); });
  });
  return diff;
}

/**
 * A print of the rows, for a document with no `generatedAt` of its own (the Stocks core writes no clock value: the same inputs
 * give the same document): the same rows give the same print, so the sheet is not read again for an unchanged document
 */
export function docStamp(doc: unknown, rows: readonly SectorPeRow[]): string {
  const given = isObject(doc) ? text(doc.generatedAt) : undefined;
  if (given) return given;
  let h1 = 5381;
  let h2 = 0x811c9dc5;
  const json = JSON.stringify(rows.map(cellsOf));
  for (let i = 0; i < json.length; i++) {
    const c = json.charCodeAt(i);
    h1 = ((h1 * 33) ^ c) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x01000193) >>> 0;
  }
  const asOf = isObject(doc) ? (text(doc.asOf) ?? '') : '';
  return `${asOf}:${rows.length}:${h1.toString(36)}:${h2.toString(36)}`;
}

/// <reference types="bun" />
/// <reference lib="esnext" />
import { describe, expect, test } from 'bun:test';
import { SECTOR_PE_TAB, cellsOf, diffRows, docAsOf, docStamp, isStaleFeed, rowId, rowsOfDoc, sameRow, workdaysAfter, type SectorPeRow, type StoredRow } from './sector-pe';

const point = (date: string, pe: number | null, extra: Record<string, unknown> = {}) => ({
  date, pe, earningsYield: pe ? 100 / pe : null, forwardPe: null, coverage: 0.97, basis: 'quarter', membership: 'then', method: 1, n: 40, members: 41, cap: 1e12, netIncome: 5e10, ...extra,
});
const doc = () => ({
  asOf: '2026-12-07',
  indexes: { spy: { id: 'spy', now: point('2026-12-07', 22), monthly: [point('2026-11-30', 21)], weekly: [] } },
  sectors: {
    tech: { id: 'tech', now: point('2026-12-07', 30, { forwardPe: 27, forwardCoverage: 0.976 }), monthly: [point('2026-10-31', 29), point('2026-11-30', null)], weekly: [point('2026-12-04', 30)] },
  },
});

describe('rowsOfDoc', () => {
  test('one row per group, date and granularity, id = date|group|granularity', () => {
    const rows = rowsOfDoc(doc())!;
    expect(rows.map((r) => r.id)).toEqual([
      '2026-11-30|spy|month', '2026-12-07|spy|now',
      '2026-10-31|tech|month', '2026-11-30|tech|month', '2026-12-04|tech|week', '2026-12-07|tech|now',
    ]);
    expect(rowId('2026-12-07', 'tech', 'now')).toBe('2026-12-07|tech|now');
  });
  test('maps the document fields to the columns, n/m (null) is an empty cell', () => {
    const rows = rowsOfDoc(doc())!;
    const now = rows.find((r) => r.id === '2026-12-07|tech|now')!;
    // counted and forward_coverage were appended at the end (FUND1): an older tab only grows
    expect(SECTOR_PE_TAB.columns).toEqual(['id', 'date', 'group', 'granularity', 'pe', 'earnings_yield', 'forward_pe', 'coverage', 'basis', 'membership', 'members', 'cap', 'ttm_net_income', 'method', 'counted', 'forward_coverage']);
    expect(cellsOf(now)).toEqual(['2026-12-07|tech|now', '2026-12-07', 'tech', 'now', 30, 100 / 30, 27, 0.97, 'quarter', 'then', 41, 1e12, 5e10, 1, 40, 0.976]);
    expect(now.forwardCoverage).toBe(0.976);
    // a month row has no forward coverage: an empty cell
    expect(cellsOf(rows.find((r) => r.id === '2026-10-31|tech|month')!).slice(-2)).toEqual([40, '']);
    const nm = rows.find((r) => r.id === '2026-11-30|tech|month')!;
    expect(cellsOf(nm).slice(4, 7)).toEqual(['', '', '']);
  });
  test('a value that is no sectors document gives null, a point without a date is no row', () => {
    expect(rowsOfDoc(null)).toBeNull();
    expect(rowsOfDoc('<html>')).toBeNull();
    expect(rowsOfDoc({ asOf: 'x' })).toBeNull();
    expect(rowsOfDoc({ sectors: { a: { id: 'a', monthly: [{ pe: 3 }], weekly: [], now: null } } })).toEqual([]);
  });
});

const rowOf = (id: string, pe?: number): SectorPeRow => { const [date, group, granularity] = id.split('|'); return { id, date: date!, group: group!, granularity: granularity as SectorPeRow['granularity'], pe }; };
const stored = (id: string, row: number, pe?: number): StoredRow => ({ row, rec: rowOf(id, pe) });

describe('diffRows', () => {
  test('a new id is appended, a same id is left, a changed id is updated in its row', () => {
    const d = diffRows(
      [stored('2026-10-31|tech|month', 2, 29), stored('2026-11-30|tech|month', 3, 28)],
      [rowOf('2026-10-31|tech|month', 29), rowOf('2026-11-30|tech|month', 28.5), rowOf('2026-12-31|tech|month', 31)],
    );
    expect(d.updates.map((u) => [u.row, u.rec.id])).toEqual([[3, '2026-11-30|tech|month']]);
    expect(d.appends.map((r) => r.id)).toEqual(['2026-12-31|tech|month']);
    expect([d.added, d.updated, d.unchanged]).toEqual([1, 1, 1]);
  });
  test('a number that came back from the sheet with a rounding error is the same row', () => {
    expect(sameRow(rowOf('a|b|month', 22.123456789012345), rowOf('a|b|month', 22.1234567890123))).toBe(true);
    expect(sameRow(rowOf('a|b|month', 22.12), rowOf('a|b|month', 22.13))).toBe(false);
    expect(sameRow(rowOf('a|b|month'), rowOf('a|b|month', 0))).toBe(false);
  });
  test('now is one row a group: the stored one moves to the new date, a second one is blanked', () => {
    const d = diffRows(
      [stored('2026-12-04|tech|now', 5, 29), stored('2026-12-03|tech|now', 6, 28), stored('2026-12-04|spy|now', 7, 20)],
      [rowOf('2026-12-07|tech|now', 30), rowOf('2026-12-07|spy|now', 22), rowOf('2026-12-07|energy|now', 12)],
    );
    expect(d.updates.map((u) => [u.row, u.rec.id])).toEqual([[5, '2026-12-07|tech|now'], [7, '2026-12-07|spy|now']]);
    expect(d.clears).toEqual([6]);
    expect(d.appends.map((r) => r.id)).toEqual(['2026-12-07|energy|now']);
  });
  test('the same document twice changes nothing', () => {
    const rows = rowsOfDoc(doc())!;
    const tab = rows.map((r, i) => ({ row: i + 2, rec: SECTOR_PE_TAB.fromRow(cellsOf(r))! }));
    const d = diffRows(tab, rows);
    expect([d.updates.length, d.clears.length, d.appends.length, d.unchanged]).toEqual([0, 0, 0, rows.length]);
  });
});

describe('docStamp', () => {
  test('generatedAt when the document has one, else a print that follows the rows', () => {
    const rows = rowsOfDoc(doc())!;
    expect(docStamp({ generatedAt: '2026-12-07T15:00:00Z' }, rows)).toBe('2026-12-07T15:00:00Z');
    expect(docStamp(doc(), rows)).toBe(docStamp(doc(), rowsOfDoc(doc())!));
    const other = doc();
    other.sectors.tech.now = point('2026-12-07', 31) as never;
    expect(docStamp(other, rowsOfDoc(other)!)).not.toBe(docStamp(doc(), rows));
  });
});

describe('a stopped feed (FUND2)', () => {
  test('workdays after a date, weekends left out', () => {
    expect(workdaysAfter('2026-12-04', '2026-12-07')).toBe(1); // Fri -> Mon
    expect(workdaysAfter('2026-12-04', '2026-12-06')).toBe(0); // Fri -> Sun
    expect(workdaysAfter('2026-11-27', '2026-12-08')).toBe(7);
    expect(workdaysAfter('2026-12-08', '2026-12-08')).toBe(0);
  });
  test('stale when the document is more than 3 workdays old', () => {
    expect(isStaleFeed('2026-11-27', '2026-12-08')).toBe(true);
    expect(isStaleFeed('2026-12-02', '2026-12-08')).toBe(true); // Thu, Fri, Mon, Tue = 4
    expect(isStaleFeed('2026-12-03', '2026-12-08')).toBe(false); // Fri, Mon, Tue = 3
    expect(isStaleFeed('2026-12-04', '2026-12-07')).toBe(false);
    expect(isStaleFeed('', '2026-12-08')).toBe(false);
  });
  test('the date of a document: its asOf, else its latest now row', () => {
    expect(docAsOf(doc(), rowsOfDoc(doc())!)).toBe('2026-12-07');
    const { asOf: _drop, ...bare } = doc();
    expect(docAsOf(bare, rowsOfDoc(bare)!)).toBe('2026-12-07');
  });
});

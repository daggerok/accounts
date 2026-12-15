/// <reference lib="esnext" />
// The Activity table in its default order (pending first, then the newest day first) gets header lines: one for the
// pending payments, one for the paid ones, and under Paid one per day (owner 2026-12-14: the paid dividends were seen
// as missing beside the loud pending lines). Pure, no DOM. Money is summed in whole cents, never as floats

type Line = { id: string; date: string; pending: boolean; amount?: number | undefined };

export type GroupItem<R extends Line> =
  | { kind: 'group'; id: 'pending' | 'paid'; count: number; cents: number }
  | { kind: 'day'; date: string; count: number; cents: number }
  | { kind: 'row'; row: R };

const toCents = (x: number | undefined): number => Math.round((x ?? 0) * 100);

/** the headers mean something only in the default order: a chosen sort mixes pending and paid lines */
export const isDefaultOrder = (sort: { key: string } | null | undefined): boolean => !sort;

/**
 * The lines to draw: the first `drawn` data lines of `rows`, with the header lines in front of them. Counts and sums of a
 * header cover every line of its group or day, also those not drawn yet. A header is always followed by a line, so the cut
 * after `drawn` never ends on a header. Out of the default order the lines come as they are, with no header
 */
export function groupActivityRows<R extends Line>(rows: R[], drawn: number, defaultOrder: boolean): GroupItem<R>[] {
  const shown = rows.slice(0, drawn);
  if (!defaultOrder) return shown.map((row) => ({ kind: 'row', row }));
  const groups = { pending: { count: 0, cents: 0 }, paid: { count: 0, cents: 0 } };
  const days = new Map<string, { count: number; cents: number }>();
  for (const r of rows) {
    const g = r.pending ? groups.pending : groups.paid;
    g.count += 1;
    g.cents += toCents(r.amount);
    if (!r.pending) {
      const d = days.get(r.date) ?? { count: 0, cents: 0 };
      d.count += 1;
      d.cents += toCents(r.amount);
      days.set(r.date, d);
    }
  }
  const out: GroupItem<R>[] = [];
  let last: 'pending' | 'paid' | null = null;
  let lastDay = '';
  for (const row of shown) {
    const id = row.pending ? 'pending' : 'paid';
    if (id !== last) {
      out.push({ kind: 'group', id, ...groups[id] });
      last = id;
      lastDay = '';
    }
    if (id === 'paid' && row.date !== lastDay) {
      out.push({ kind: 'day', date: row.date, ...days.get(row.date)! });
      lastDay = row.date;
    }
    out.push({ kind: 'row', row });
  }
  return out;
}

/** pending dollars of the lines, for the totals line */
export const pendingCents = (rows: Line[]): number => rows.reduce((s, r) => (r.pending ? s + toCents(r.amount) : s), 0);

/// <reference lib="esnext" />
// Pending dollars of the Activity lines, for the totals line. Summed in whole cents, never as floats

type Line = { pending: boolean; amount?: number | undefined };

const toCents = (x: number | undefined): number => Math.round((x ?? 0) * 100);

export const pendingCents = (rows: Line[]): number => rows.reduce((s, r) => (r.pending ? s + toCents(r.amount) : s), 0);

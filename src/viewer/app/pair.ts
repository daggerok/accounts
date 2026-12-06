/// <reference lib="esnext" />
// Two pills that narrow a list, each switched on and off on its own; both on or both off shows everything (owner
// 2026-11-24 for Funds and Stocks, 2026-12-01 Qualified and Ordinary on the reports). One rule for every such pair
export type Pair<A extends string, B extends string> = 'all' | 'none' | A | B;

export const pairOn = <A extends string, B extends string>(value: Pair<A, B>, k: A | B): boolean => value === 'all' || value === k;
/** one pill switched, the other kept */
export function togglePair<A extends string, B extends string>(value: Pair<A, B>, k: A | B, a: A, b: B): Pair<A, B> {
  const on = { a: pairOn(value, a), b: pairOn(value, b) };
  if (k === a) on.a = !on.a; else on.b = !on.b;
  return on.a && on.b ? 'all' : on.a ? a : on.b ? b : 'none';
}
/** a saved value, anything unknown is both on */
export const asPair = <A extends string, B extends string>(v: unknown, a: A, b: B): Pair<A, B> => (v === 'none' ? 'none' : v === a ? a : v === b ? b : 'all');
/** a thing of side `k` (null: neither side) passes the filter: both on or both off pass everything, else its side only */
export const pairKeeps = <A extends string, B extends string>(value: Pair<A, B>, k: A | B | null): boolean => value === 'all' || value === 'none' || k === value;

/** the dividend side of a security on the reports: qualified or ordinary (app/qualified.ts), null for neither */
export type TaxSide = 'qualified' | 'ordinary';
export type TaxPick = Pair<'qualified', 'ordinary'>;

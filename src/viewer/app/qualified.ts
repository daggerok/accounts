/// <reference lib="esnext" />
// How a security's dividends are taxed, shown wherever a dividend is (owner 2026-11-28: on Summary, on Positions "according
// to a history" and on Activity): the words for the mark Fidelity's tax info put on the payments (shared/tax.ts), one
// place for all three pages
import type { Position } from '../../shared/model';
import type { Qualified, QualifiedOf } from '../../shared/tax';

type Say = (key: string, params?: Record<string, string | number>) => string;
/** one payment: Qualified, Non-qualified or nothing while Fidelity has not listed it */
export const paymentQualified = (q: Qualified | undefined, say: Say): string => (q === 'yes' ? say('Qualified') : q === 'no' ? say('Non-qualified') : '');
/** a security over its marked payments of the year; the mixed kind names how many of them were qualified */
export function symbolQualified(q: QualifiedOf | undefined, say: Say): string {
  if (!q) return '';
  if (q.kind === 'mixed') return say('Qualified {yes} of {n}', { yes: q.yes, n: q.yes + q.no });
  return paymentQualified(q.kind, say);
}
/** the same in whole words, for a tooltip that stands on its own */
export const qualifiedHint = (symbol: string, q: QualifiedOf, say: Say): string =>
  say("{symbol}: {yes} qualified and {no} non-qualified dividend payments this year in the taxable accounts, by Fidelity's tax info; preliminary until the 1099", { symbol, yes: q.yes, no: q.no });

/** the field of a position the Positions column reads (app/position-columns.ts qualifiedDiv) */
export const QUALIFIED_FIELD = 'dividends_qualified';
/** the positions with that field filled from the history; the same list comes back when there is no mark at all */
export function withQualified(ps: Position[], by: Map<string, QualifiedOf>, say: Say): Position[] {
  if (!by.size) return ps;
  return ps.map((p) => {
    const text = symbolQualified(by.get(p.symbol), say);
    return text ? { ...p, fields: { ...p.fields, [QUALIFIED_FIELD]: text } } : p;
  });
}

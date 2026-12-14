import type { Position } from '../../shared/model';
import { rowTest, type TypedColumn } from '../../shared/typed-columns';

/**
 * The cash lines (kind core, the money market: SPAXX "CASH HELD IN MONEY MARKET") the Symbol search finds. The table
 * filters only the securities, so a cash line never matched anything (owner 2026-12-14: `cash` and `SPAX` found 0 of
 * 146). The same rule as for a security: the typed text is looked for, in any case, in the ticker, the word Cash the
 * line shows and Fidelity's description. Other columns hold nothing for cash, so with one of them filtered no cash
 * line is found
 */
export function cashFound(ps: Position[], filters: Record<string, string>, cashWord: string): Position[] {
  const active = Object.keys(filters).filter((k) => (filters[k] ?? '').trim() !== '');
  if (active.length !== 1 || active[0] !== 'symbol') return [];
  const col: TypedColumn<Position> = { key: 'symbol', text: (p) => `${p.symbol} ${cashWord} ${p.description}`.trim() };
  const test = rowTest([col], { symbol: 'string' }, { symbol: filters.symbol! });
  return test ? ps.filter((p) => p.kind === 'core').filter(test) : [];
}

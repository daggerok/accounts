import type { Betas } from '../../shared/beta';
import type { Position } from '../../shared/model';

/** the positions with the beta of their symbol put on (for the Low beta rule); a row without a beta keeps none; the same array back when nothing changes */
export function withBeta(ps: Position[], betas: Betas | undefined): Position[] {
  if (!betas) return ps;
  let changed = false;
  const out = ps.map((p) => {
    if (p.kind !== 'position') return p;
    const b = betas[p.symbol]?.beta;
    if (b === p.beta || (b === undefined && p.beta === undefined)) return p;
    changed = true;
    const next: Position = { ...p, beta: b };
    if (b === undefined) delete next.beta;
    return next;
  });
  return changed ? out : ps;
}

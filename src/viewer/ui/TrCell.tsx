/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { TrPeriod } from '../app/total-return';
import { trTitle } from './TrHints';
import { signedPct, signedUsd, tone } from '../app/format';

/**
 * A TR cell of Positions (plan personal-perf-columns section 7.3): the owner's own total return of the period in percent
 * or in dollars, green or red; the start day, the dollars and the base in the tooltip. No number (a percent with the
 * money gone early too): "--" with the reason in the tooltip. Its own component, so the tooltip words are made only for
 * the cells drawn
 */
export function TrCell({ p, period, unit }: { p: Position; period: TrPeriod; unit: 'pct' | 'usd' }) {
  const c = p.tr?.[period];
  const v = (unit === 'pct' ? c?.pct : c?.usd) ?? null;
  return <span className={tone(v)} title={trTitle(p, period)}>{unit === 'pct' ? signedPct(v) : signedUsd(v)}</span>;
}

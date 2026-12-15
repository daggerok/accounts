/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { TrPeriod } from '../app/total-return';
import { trTitle } from './TrHints';
import { t } from '../app/i18n';
import { usePref } from './useStore';
import { signedPct, signedUsd, tone } from '../app/format';

/**
 * A TR cell of Positions (plan personal-perf-columns section 7.3): the owner's own total return of the period in percent
 * or in dollars, green or red; the start day, the dollars and the base in the tooltip. No number (a percent with the
 * money gone early too): "--" with the reason in the tooltip. Its own component, so the tooltip words are made only for
 * the cells drawn. `off` (section 10): the dollars the account does not add up by in the TR check of Summary; a number
 * then starts with ≈ and the tooltip says so
 */
export function TrCell({ p, period, unit, off }: { p: Position; period: TrPeriod; unit: 'pct' | 'usd'; off?: number }) {
  const c = p.tr?.[period];
  const v = (unit === 'pct' ? c?.pct : c?.usd) ?? null;
  const text = unit === 'pct' ? signedPct(v) : signedUsd(v);
  const cardOn = usePref('trCheck');
  const marked = off !== undefined && v !== null;
  const title = trTitle(p, period);
  return (
    <span className={tone(v)} title={marked ? `${title}\n${cardOn ? t("this account's dollars do not add up to Fidelity's own numbers: off by {diff}, see TR check on Summary", { diff: signedUsd(off!) }) : t("this account's dollars do not add up to Fidelity's own numbers: off by {diff}; the TR check card of Summary is hidden by default, turn it on with Show TR check in Settings", { diff: signedUsd(off!) })}` : title}>
      {marked ? `≈ ${text}` : text}
    </span>
  );
}

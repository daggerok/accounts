/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import type { TrPeriod } from '../app/total-return';
import { rateText, rateValue, type RateKind } from '../app/rate-text';
import { rateTitle, trTitle } from './TrHints';
import { t } from '../app/i18n';
import { usePref } from './useStore';
import { signedPct, signedUsd, tone, usd } from '../app/format';
import { adjustedCost } from '../app/dividend-columns';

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
  return <MarkedNumber value={v} text={unit === 'pct' ? signedPct(v) : signedUsd(v)} title={trTitle(p, period)} off={off} />;
}

/** an XIRR or TWR cell: the same marks, reasons and colours as a TR cell */
export function RateCell({ p, period, kind, off }: { p: Position; period: TrPeriod; kind: RateKind; off?: number }) {
  const r = p.tr?.[period]?.rates;
  return <MarkedNumber value={rateValue(r, kind)} text={rateText(r, kind)} title={rateTitle(p, period, kind)} off={off} />;
}

/** Adjusted CB: the cost basis less the dividends received (app/dividend-columns.ts), both named in the tooltip; "--" says why */
export function AdjustedCostCell({ p }: { p: Position }) {
  const v = adjustedCost(p) ?? null;
  const title = v === null ? trTitle(p, 'All') : t('Cost basis {cost} less dividends received {got}', { cost: usd(p.costBasisTotal), got: usd(p.tr?.All?.dividends) });
  return <MarkedNumber value={v} text={usd(v)} title={title} off={p.trOff} plain />;
}

/** a number worked out from the transactions, green or red, with ≈ and its reason when the account does not add up by `off` dollars */
function MarkedNumber({ value, text, title, off, plain }: { value: number | null; text: string; title: string; off?: number; /** money, not a gain: no colour */ plain?: boolean }) {
  const cardOn = usePref('trCheck');
  const marked = off !== undefined && value !== null;
  return (
    <span className={plain ? undefined : tone(value)} title={marked ? `${title}\n${cardOn ? t("this account's dollars do not add up to Fidelity's own numbers: off by {diff}, see TR check on Summary", { diff: signedUsd(off!) }) : t("this account's dollars do not add up to Fidelity's own numbers: off by {diff}; the TR check card of Summary is hidden by default, turn it on with Show TR check in Settings", { diff: signedUsd(off!) })}` : title}>
      {marked ? `≈ ${text}` : text}
    </span>
  );
}

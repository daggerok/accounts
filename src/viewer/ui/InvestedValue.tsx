/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { signedPct, tone, usd } from '../app/format';

/** what ≈ before an amount means */
export const estimateHint = (): string => t('≈ means about: shares were moved in or out, and Fidelity gives no dollars for such a move. It is counted by how much the balance changed that day, so the market move of that day is in it');

/** "$800.00 (+7.50%)": the dollars, then the percent in the gain or loss colour; "≈ " first when estimated; "--" without
 * an amount, no brackets without a percent */
export function InvestedValue({ amount, estimated, pct }: { amount: number | null; estimated: boolean; pct: number | null }) {
  return <span className="num" title={estimated ? estimateHint() : undefined}>{estimated ? '≈ ' : ''}{usd(amount)}{amount !== null && pct !== null && <> <span className={tone(pct)}>({signedPct(pct)})</span></>}</span>;
}

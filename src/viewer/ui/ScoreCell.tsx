/// <reference lib="esnext" />
import type { CriteriaDef, CriteriaEntry, Locale } from '../../shared/criteria';
import { naReason, scoreClass, scoreOf, scoreText, whyLine } from '../../shared/criteria';
import { DASH } from '../app/format';

/**
 * One criterion of a held position (plan buy-scorecards A1): its icon, the integer coloured green for good and great, red for
 * weak and bad, neutral for 0; the tooltip is the why line ("P/E 39.2: above 35, bad (-2)"). N/A is grey, its tooltip says why:
 * "not applicable: bank" or "no data". A position with no row in any published file shows "--" and says so. `buy` is the
 * row of the symbol: a buy criteria entry, or the compounder measures of the same shape (ui/compounder-cols.tsx)
 */
export function ScoreCell({ def, buy, locale, noRow }: { def: CriteriaDef; buy: { fields: CriteriaEntry } | undefined; locale: Locale; noRow: string }) {
  if (!buy) return <span className="text-muted" title={noRow} data-score="none">{DASH}</span>;
  const n = scoreOf(buy.fields, def.id);
  if (n === null) return <span className="text-muted" title={naReason(def, buy.fields, locale)} data-score="na">n/a</span>;
  return <span className={scoreClass(n)} title={whyLine(def, buy.fields, locale)} data-score={n}>{def.icon} {scoreText(n)}</span>;
}

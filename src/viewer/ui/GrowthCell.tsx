/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { DASH, signedPct, tone } from '../app/format';
import { dividendGrowth } from '../app/dividend-columns';
import { t } from '../app/i18n';

/** AVG DGR 5Y or Min DGR 5Y of a stock, the years it stands on in the tooltip */
export function GrowthCell({ p, of }: { p: Position; of: 'avg' | 'min' }) {
  const g = dividendGrowth(p.dps);
  if (!g) return DASH;
  const title = of === 'min' ? t('The lowest growth was in {year}; years {from} to {to}', { year: g.minYear, from: g.from, to: g.to }) : t('Years {from} to {to}', { from: g.from, to: g.to });
  return <span className={tone(g[of])} title={title}>{signedPct(g[of])}</span>;
}

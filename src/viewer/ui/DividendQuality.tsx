/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Position } from '../../shared/model';
import { heldStocks } from '../app/annual-feed';
import { CRITERIA } from '../app/criteria-feed';
import type { Holding } from '../app/div-analytics';
import { dividendQuality, factsOf, QUALITY_METRICS, type Quality, type QualityMetric, type QualityRow } from '../app/dividend-quality';
import { DPS } from '../app/dps-feed';
import { heldSymbols } from '../app/feeds';
import { DASH, pct, signedPct } from '../app/format';
import { t } from '../app/i18n';
import { BarRows } from './BarRows';
import { Card } from './Card';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { useFeed } from './useFeed';

// The Dividend quality card of Dividends analytics (rules in app/dividend-quality.ts). ⤢ opens the same numbers stock by
// stock. The two feeds are the ones of the Positions columns, asked for the same held symbols (all accounts), and only
// while a stock pays
const name = (m: QualityMetric): string => (m === 'dgr' ? t('Dividend growth 5Y') : m === 'payout' ? t('Payout ratio') : t('Years of dividend growth'));
const hint = (m: QualityMetric): string => (m === 'dgr'
  ? t('AVG DGR 5Y of each stock, the mean of the five yearly changes of the dividend per share, from the yearly dividends the Stocks app publishes; it needs 7 full years of dividends')
  : m === 'payout' ? t('The payout ratio of each stock as the Stocks app publishes it') : t('Years in a row of dividend growth of each stock, as the Stocks app publishes them'));
const show = (m: QualityMetric, v: number | null): string => (v === null ? DASH : m === 'dgr' ? signedPct(v) : m === 'payout' ? pct(v) : v.toFixed(1));
const rowFacts = (r: QualityRow): string => t('DGR {dgr}, payout {payout}, years {years}', { dgr: show('dgr', r.facts.dgr), payout: show('payout', r.facts.payout), years: r.facts.streak === null ? DASH : String(r.facts.streak) });

function Figures({ q }: { q: Quality }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {QUALITY_METRICS.map((m) => {
          const w = q.metrics[m];
          return (
            <div key={m} title={hint(m)} data-quality={m}>
              <DivStat name={`quality-${m}`} label={name(m)} value={show(m, w.value)}
                sub={w.value === null ? t('Not enough data') : t('Covers {pct} of annual dividend income ({n} of {m} paying holdings)', { pct: pct(w.coverage), n: w.count, m: q.holdings })} />
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted" data-quality-note>{t('Weighted by annual dividend income over the stocks with data. ETFs and other funds have no such data and are not counted: they pay {pct} of your annual dividend income', { pct: pct(q.fundShare) })}</p>
    </div>
  );
}

export function DividendQuality({ positions, holdings }: { positions: Position[]; holdings: Holding[] }) {
  const paysStock = holdings.some((h) => h.kind === 'stock');
  const stocks = useMemo(() => heldStocks(positions), [positions]);
  const held = useMemo(() => heldSymbols(positions), [positions]);
  const dps = useFeed(DPS, paysStock, stocks);
  const criteria = useFeed(CRITERIA, paysStock, held);
  const q = useMemo(() => dividendQuality(holdings, (s) => factsOf(s, dps, criteria)), [holdings, dps, criteria]);
  return (
    <Card id="divan-quality" titleHint={t('Dividend growth, payout ratio and years of growth of your stocks, weighted by annual dividend income. Funds are not counted; each number says what part of the income it covers, the expand icon shows stock by stock')} title={t('Dividend quality')}
      expand={q.rows.length ? (
        <div className="flex flex-col gap-4">
          <Figures q={q} />
          <BarRows name="divan-quality" rows={q.rows.map((r) => ({ key: r.symbol, label: r.symbol, symbol: r.symbol, note: r.description, text: pct(r.share), sub: rowFacts(r), pct: r.share }))} />
        </div>
      ) : undefined}>
      {q.holdings ? <Figures q={q} /> : <Empty text={t('No dividend-paying positions')} name="divan-quality" />}
    </Card>
  );
}

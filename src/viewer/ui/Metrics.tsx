/// <reference lib="esnext" />
import { memo, useMemo } from 'react';
import { closeSymbol } from '../../shared/closes';
import { combine } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { pickTab } from '../app/alloc-tab';
import { closes } from '../app/data';
import { positionsIn } from '../app/derive';
import { signedPct } from '../app/format';
import { GROWTH_PERIODS, coveredPeriods, growthIndex, growthStart, indexChange, periodName, pointsFrom, rebase, type GrowthPeriod } from '../app/growth';
import { lang, t } from '../app/i18n';
import { betaWord, indexReturn, MIN_RETURNS, portfolioPe, portfolioReturns, ratioWord, ratios, riskFreePct, type RatioWord } from '../app/metrics';
import { fidelityFlows } from '../app/pnl';
import { prefs, setPrefs } from '../app/prefs';
import { accountBetas, portfolioBeta } from '../app/summary';
import { trSeries } from '../app/total-return';
import { animate } from './animate';
import { Card } from './Card';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { Pills } from './Pills';
import { ScaleBar } from './ScaleBar';
import { usePrefs, useStore } from './useStore';

// The Metrics page (owner 2026-12-21, after Snowball): Portfolio TWR, P/E, Volatility (beta), Sharpe and Sortino, each a
// card with the number, a word and a scale with the portfolio's mark. Every number comes from what the app already has
// (app/metrics.ts); what it cannot give shows an empty state saying what is missing, never a made-up number. The index
// series for the S&P 500 is the stored closes of SPY when the owner's transactions have that ticker, else none
const INDEX = 'SPY';
const WORDS = (): Record<RatioWord, string> => ({ poor: t('Poor'), fair: t('Fair'), good: t('Good'), veryGood: t('Very good'), excellent: t('Excellent') });
const BETA_WORDS = (): Record<'low' | 'market' | 'high', string> => ({ low: t('Calmer than the market'), market: t('Like the market'), high: t('Swingier than the market') });
const x = (n: number): string => `${Math.round(n * 10) / 10}x`;
const two = (n: number): string => n.toFixed(2);

export const Metrics = memo(function Metrics({ ds, accounts, store }: { ds: Dataset; accounts: Account[]; store: TxnStore | null }) {
  useStore(lang);
  const pr = usePrefs('allocTab');
  const stored = useStore(closes);
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const rows = store?.rows ?? [];
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const points = useMemo(() => combine(ds.history, numbers), [ds.history, numbers]);
  const flows = useMemo(() => fidelityFlows(ds.history, numbers, rows), [ds.history, numbers, rows]);
  const index = useMemo(() => growthIndex(points, flows), [points, flows]);
  const first = points[0]?.date ?? '';
  const last = points[points.length - 1]?.date ?? '';
  const covered = useMemo(() => coveredPeriods(points), [points]);
  const period = pickTab(covered.length ? covered : GROWTH_PERIODS, pr.allocTab['metrics-twr-period'] ?? '1y') as GrowthPeriod;
  const from = points.length ? growthStart(period, last, first) : '';
  const twr = useMemo(() => indexChange(rebase(pointsFrom(index, from))), [index, from]);
  const spx = useMemo(() => (from && last ? indexReturn(trSeries(stored, INDEX), from, last) : null), [stored, from, last]);
  const pe = useMemo(() => portfolioPe(ps), [ps]);
  const beta = useMemo(() => portfolioBeta(accounts, accountBetas(ps, accounts, ds.betas)), [accounts, ps, ds.betas]);
  const riskFree = useMemo(() => riskFreePct(ps), [ps]);
  const hasCash = useMemo(() => ps.some((p) => closeSymbol(p.symbol) === 'SPAXX' && typeof p.secYield === 'number'), [ps]);
  const ratio = useMemo(() => ratios(portfolioReturns(points, flows), riskFree), [points, flows, riskFree]);
  const words = WORDS();
  const noHistory = t('Needs the balance history: update the script (the button in the navbar), then open Fidelity once');
  const notEnough = t('Not enough data: a year of daily balances is needed ({n} days read)', { n: ratio.days });
  const save = (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, 'metrics-twr-period': v } }));
  const ratioCard = (id: 'sharpe' | 'sortino', title: string, hint: string, v: number | null) => (
    <Card id={`metrics-${id}`} title={title} titleHint={hint}>
      {v === null ? <Empty text={ratio.days < MIN_RETURNS ? notEnough : t('No result: the daily returns of the year have no spread of this kind')} name={`metrics-${id}`} /> : (
        <div className="flex flex-col gap-4">
          <DivStat name={id} label={words[ratioWord(v)]} value={two(v)} sub={hasCash ? t('Risk-free rate {pct}% a year', { pct: two(riskFree) }) : t('No SPAXX yield read: risk-free rate 0%')} />
          <ScaleBar value={v} min={-1} max={4} ticks={[{ at: 0, label: '0' }, { at: 1, label: '1' }, { at: 2, label: '2' }, { at: 3, label: '3' }]} format={two} name={id} />
        </div>
      )}
    </Card>
  );
  return (
    <div className="grid items-stretch gap-x-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6" data-metrics>
      <Card id="metrics-twr" title={t('Portfolio TWR')} titleHint={t('The time-weighted return of the shown accounts over the period: the money put in or taken out is not counted as a result. The S&P 500 beside it is the price change of SPY from the closes the app stores, shown only when it stores them for the whole period; no dividends in it')}
        lead={covered.length ? <Pills items={covered} value={period} label={t('Period')} labelOf={periodName} onChange={save} /> : undefined}>
        {twr === null ? <Empty text={noHistory} name="metrics-twr" /> : (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-3 gap-4">
              <DivStat name="twr" label={t('Portfolio')} value={<span className={twr < 0 ? 'loss' : 'gain'}>{signedPct(twr)}</span>} />
              {spx !== null && <DivStat name="spx" label={t('S&P 500 (SPY price)')} value={<span className={spx < 0 ? 'loss' : 'gain'}>{signedPct(spx)}</span>} />}
              {spx !== null && <DivStat name="diff" label={t('Difference')} value={<span className={twr - spx < 0 ? 'loss' : 'gain'}>{signedPct(twr - spx)}</span>} />}
            </div>
            {spx === null && <Empty text={t('No S&P 500 series: the app stores no closes of SPY for this period, so there is no comparison')} name="metrics-spx" />}
          </div>
        )}
      </Card>
      <Card id="metrics-pe" title={t('Portfolio P/E')} titleHint={t('The P/E of the stocks you hold, averaged by their value. A stock with no positive P/E (no profit, or none read) is left out. Funds and cash are not counted')}>
        {pe.pe === null ? <Empty text={pe.total ? t('No P/E read for any of the {n} stocks', { n: pe.total }) : t('No stocks')} name="metrics-pe" /> : (
          <div className="flex flex-col gap-4">
            <DivStat name="pe" label={t('Weighted average P/E')} value={x(pe.pe)} sub={t('{n} of {m} positions', { n: pe.counted, m: pe.total })} />
            <ScaleBar value={pe.pe} min={0} max={70} ticks={[{ at: 35, label: '35x' }]} format={x} name="pe" />
          </div>
        )}
      </Card>
      <Card id="metrics-beta" title={t('Volatility')} titleHint={t('The beta of the portfolio: how it moves with the S&P 500 (1 = like it, 0 = cash), the accounts\' betas weighted by their value, the same number as the Total line of the Accounts card')}>
        {beta.beta === null ? <Empty text={t('No beta read yet: update the script, then open Fidelity once')} name="metrics-beta" /> : (
          <div className="flex flex-col gap-4">
            <DivStat name="beta" label={BETA_WORDS()[betaWord(beta.beta)]} value={`${two(beta.beta)}β`} sub={beta.coverage < 0.9995 ? t('Covers {pct}% of the value', { pct: (beta.coverage * 100).toFixed(1) }) : undefined} />
            <ScaleBar value={beta.beta} min={0} max={2} ticks={[{ at: 1, label: t('Market') }]} format={two} name="beta" />
          </div>
        )}
      </Card>
      {ratioCard('sharpe', t('Sharpe ratio'), t('The return above the risk-free rate per unit of risk: (mean daily excess return x 252) / (std of the daily returns x sqrt 252), over the last year of daily balances with the money moved left out. The risk-free rate is the SEC yield of your SPAXX (0 without it). The words are our bands at 0, 1, 2 and 3'), ratio.sharpe)}
      {ratioCard('sortino', t('Sortino ratio'), t('Like Sharpe, but only the days below the risk-free rate count as risk (the downside deviation, target 0). The words are our bands at 0, 1, 2 and 3'), ratio.sortino)}
    </div>
  );
});

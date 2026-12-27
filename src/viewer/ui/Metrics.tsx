/// <reference lib="esnext" />
import { useMemo } from 'react';
import { closeSymbol } from '../../shared/closes';
import { combine, dayGap } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { closes } from '../app/data';
import { positionsIn } from '../app/derive';
import { flowsRead, growthIndex, noTxnsText, periodTwr } from '../app/growth';
import { lang, t } from '../app/i18n';
import { betaWord, indexReturn, MIN_RETURNS, portfolioPe, portfolioReturns, ratioWord, ratios, riskFreePct, type RatioWord } from '../app/metrics';
import { coveredPills, periodFrom, shownPill } from '../app/pill-periods';
import { fidelityFlows } from '../app/pnl';
import { prefs, setPrefs } from '../app/prefs';
import { accountBetas, portfolioBeta } from '../app/summary';
import { trSeries } from '../app/total-return';
import { moneyXirr, portfolioMoney, sameMoneyXirr, type Xirr } from '../app/xirr';
import { animate } from './animate';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { DivStat } from './DivStat';
import { Empty } from './Empty';
import { BETA_HINT, PE_HINT, SHARPE_HINT, SORTINO_HINT, TWR_HINT, XIRR_HINT } from './MetricsHints';
import { PeriodPills } from './PeriodPills';
import { ReturnRow } from './ReturnRow';
import { ScaleBar } from './ScaleBar';
import { useCloseOf } from './useCloseOf';
import { usePrefs, useStore } from './useStore';
import { memoWords } from './memoWords';

// The Metrics page (owner 2026-12-21, after Snowball): TWR, XIRR, P/E, Volatility (beta), Sharpe and Sortino, each a
// card with the number, a word and a scale with the portfolio's mark. Every number comes from what the app already has
// (app/metrics.ts); what it cannot give shows an empty state saying what is missing, never a made-up number. The index
// series for the S&P 500 is the stored closes of SPY when the owner's transactions have that ticker, else none
const INDEX = 'SPY';
const WORDS = (): Record<RatioWord, string> => ({ poor: t('Poor'), fair: t('Fair'), good: t('Good'), veryGood: t('Very good'), excellent: t('Excellent') });
const BETA_WORDS = (): Record<'low' | 'market' | 'high', string> => ({ low: t('Calmer than the market'), market: t('Like the market'), high: t('Swingier than the market') });
const x = (n: number): string => `${Math.round(n * 10) / 10}x`;
const two = (n: number): string => n.toFixed(2);

export const Metrics = memoWords(function Metrics({ ds, accounts, store }: { ds: Dataset; accounts: Account[]; store: TxnStore | null }) {
  useStore(lang);
  const pr = usePrefs('allocTab');
  const stored = useStore(closes);
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const rows = store?.rows ?? [];
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const points = useMemo(() => combine(ds.history, numbers), [ds.history, numbers]);
  const closeOf = useCloseOf(rows);
  const flows = useMemo(() => fidelityFlows(ds.history, numbers, rows, closeOf), [ds.history, numbers, rows, closeOf]);
  const index = useMemo(() => growthIndex(points, flows), [points, flows]);
  const last = points[points.length - 1]?.date ?? '';
  const covered = useMemo(() => coveredPills(points), [points]);
  const period = shownPill(covered, pr.allocTab['metrics-twr-period'], '1y');
  // the day of the balance the period is counted from: the index beside it starts on the same day
  const from = periodFrom(points, period);
  const spx = useMemo(() => (from && last ? indexReturn(trSeries(stored, INDEX), from, last) : null), [stored, from, last]);
  // the returns and the ratios need every deposit and withdrawal (growth.ts flowsRead)
  const read = flowsRead(store, numbers);
  const twr = useMemo(() => periodTwr(index, from, read), [index, from, read]);
  const money = useMemo(() => (read && from ? portfolioMoney(points, flows, from) : null), [read, points, flows, from]);
  const mine = useMemo(() => (money ? moneyXirr(money) : null), [money]);
  const inSpy = useMemo(() => (money ? sameMoneyXirr(money, trSeries(stored, INDEX)) : null), [money, stored]);
  const xirrLabel = (x: Xirr): string => (x.annual ? t('XIRR, a year') : x.days === 1 ? t('XIRR over 1 day, not a yearly rate') : t('XIRR over {n} days, not a yearly rate', { n: x.days }));
  const pe = useMemo(() => portfolioPe(ps), [ps]);
  const beta = useMemo(() => portfolioBeta(accounts, accountBetas(ps, accounts, ds.betas)), [accounts, ps, ds.betas]);
  const riskFree = useMemo(() => riskFreePct(ps), [ps]);
  const hasCash = useMemo(() => ps.some((p) => closeSymbol(p.symbol) === 'SPAXX' && typeof p.secYield === 'number'), [ps]);
  const ratio = useMemo(() => ratios(portfolioReturns(points, flows), riskFree), [points, flows, riskFree]);
  const save = (v: string) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, 'metrics-twr-period': v } }));
  const words = WORDS();
  const periodPills = covered.length ? <PeriodPills history items={covered} value={period} onChange={save} /> : undefined;
  const noHistory = t('Needs the balance history: update the script (the button in the navbar), then open Fidelity once');
  const noTxns = noTxnsText();
  const notEnough = t('Not enough data: a year of daily balances is needed ({n} days read)', { n: ratio.days });
  const ratioCard = (id: 'sharpe' | 'sortino', title: string, hint: string, v: number | null) => (
    <Card id={`metrics-${id}`} title={title} titleHint={hint}>
      {!read || v === null ? <Empty text={!read ? noTxns : ratio.days < MIN_RETURNS ? notEnough : t('No result: the daily returns of the year have no spread of this kind')} name={`metrics-${id}`} /> : (
        <div className="flex flex-col gap-4">
          <DivStat name={id} label={words[ratioWord(v)]} value={two(v)} sub={hasCash ? t('Risk-free rate {pct}% a year', { pct: two(riskFree) }) : t('No SPAXX yield read: risk-free rate 0%')} />
          <ScaleBar value={v} min={-1} max={4} ticks={[{ at: 0, label: '0' }, { at: 1, label: '1' }, { at: 2, label: '2' }, { at: 3, label: '3' }]} format={two} name={id} />
        </div>
      )}
    </Card>
  );
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-stretch gap-x-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6 ${PAGE_END}`} data-metrics>
      {/* TWR and XIRR, a card each in one row (owner 2026-12-22: "split this single Portfolio TWR panel into two"); the
          period moves both numbers, so both cards carry the same pills over one saved choice */}
      <Card id="metrics-twr" title={t('TWR')} lead={periodPills}
        titleHint={TWR_HINT()}>
        {'missing' in twr ? <Empty text={twr.missing === 'balances' ? noHistory : noTxns} name="metrics-twr" /> : (
          <div className="flex flex-col gap-4">
            <ReturnRow name="twr" label={t('TWR over the period')} value={twr.pct} indexName="spx" indexLabel={t('S&P 500 (SPY price)')} index={spx} diffName="diff" days={dayGap(from, last)} />
            {spx === null && <Empty text={t('No S&P 500 series: the app stores no closes of SPY for this period, so there is no comparison')} name="metrics-spx" />}
          </div>
        )}
      </Card>
      <Card id="metrics-xirr" title={t('XIRR')} lead={periodPills}
        titleHint={XIRR_HINT()}>
        {'missing' in twr ? <Empty text={twr.missing === 'balances' ? noHistory : noTxns} name="metrics-xirr" /> : !mine ? <Empty text={t('No XIRR: no single rate fits the money moved in this period')} name="metrics-xirr" /> : (
          <div className="flex flex-col gap-4">
            <ReturnRow name="xirr" label={xirrLabel(mine)} value={mine.pct} indexName="xirr-spy" indexLabel={t('The same money in SPY')} index={inSpy?.pct ?? null} diffName="xirr-diff" />
            {spx !== null && !inSpy && <Empty text={t('No XIRR of the same money in SPY: a close of SPY is missing on a day the money moved, or the withdrawals took out more than SPY would have held')} name="metrics-xirr-spy" />}
          </div>
        )}
      </Card>
      <Card id="metrics-pe" title={t('P/E')} titleHint={PE_HINT()}>
        {pe.pe === null ? <Empty text={pe.total ? t('No P/E read for any of the {n} stocks', { n: pe.total }) : t('No stocks')} name="metrics-pe" /> : (
          <div className="flex flex-col gap-4">
            <DivStat name="pe" label={t('Weighted average P/E')} value={x(pe.pe)} sub={t('{n} of {m} positions', { n: pe.counted, m: pe.total })} />
            <ScaleBar value={pe.pe} min={0} max={70} ticks={[{ at: 35, label: '35x' }]} format={x} name="pe" />
          </div>
        )}
      </Card>
      <Card id="metrics-beta" title={t('Volatility')} titleHint={BETA_HINT()}>
        {beta.beta === null ? <Empty text={t('No beta read yet: update the script, then open Fidelity once')} name="metrics-beta" /> : (
          <div className="flex flex-col gap-4">
            <DivStat name="beta" label={BETA_WORDS()[betaWord(beta.beta)]} value={`${two(beta.beta)}β`} sub={beta.coverage < 0.9995 ? t('Covers {pct}% of the value', { pct: (beta.coverage * 100).toFixed(1) }) : undefined} />
            <ScaleBar value={beta.beta} min={0} max={2} ticks={[{ at: 1, label: t('Market') }]} format={two} name="beta" />
          </div>
        )}
      </Card>
      {ratioCard('sharpe', t('Sharpe ratio'), SHARPE_HINT(), ratio.sharpe)}
      {ratioCard('sortino', t('Sortino ratio'), SORTINO_HINT(), ratio.sortino)}
    </div>
  );
});

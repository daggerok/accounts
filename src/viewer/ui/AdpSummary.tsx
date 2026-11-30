/// <reference lib="esnext" />
import { memo, useMemo } from 'react';
import { adpHoldings, adpIn, adpSeries, type AdpStore } from '../../shared/adp/mykplan';
import { fundInfo } from '../app/adp-fund';
import { adpShown, type AdpSourceChip } from '../app/adp-sources';
import { periodBounds } from '../app/derive';
import { t } from '../app/i18n';
import { BalanceChart, PeriodChangeRow } from './BalanceChart';
import { Card } from './Card';
import { GainLoss } from './GainLoss';
import { qty, siteDate, usd } from './format';

// ADP Summary (owner 2026-11-30): the 401k at a glance, from the history the script reads on mykplan. The balance is
// the funds' value at the end of each month read and on the last price day (owner: the chart by month ends and today,
// no daily series); contributions by source, the dividends and earnings, the result, and the fund with its documents
const Row = ({ name, value, strong }: { name: string; value: string; strong?: boolean }) => (
  <tr><td className="pr-4 text-slate-500 dark:text-slate-400">{name}</td><td className={`num text-right ${strong ? 'font-semibold' : 'font-medium'}`}>{value}</td></tr>
);

export const AdpSummary = memo(function AdpSummary({ store, hidden, today }: { store: AdpStore; hidden: readonly AdpSourceChip[]; today: string }) {
  const series = useMemo(() => adpSeries(store), [store]);
  const holdings = useMemo(() => adpHoldings(store), [store]);
  const b = periodBounds(today);
  // the balance is the whole 401k (mykplan gives it per fund, not per source); the contributions and the earnings
  // follow the money sources chosen in the navbar (app/adp-sources.ts)
  const rows = useMemo(() => adpShown(store.rows, hidden), [store, hidden]);
  const whole = useMemo(() => adpIn(store.rows, '0000-01-01', '9999-12-31'), [store]);
  const all = useMemo(() => adpIn(rows, '0000-01-01', '9999-12-31'), [rows]);
  const year = useMemo(() => adpIn(rows, b.year[0], b.year[1]), [rows, b.year[0]]);
  const quarter = useMemo(() => adpIn(rows, b.quarter[0], b.quarter[1]), [rows, b.quarter[0]]);
  const month = useMemo(() => adpIn(rows, b.month[0], b.month[1]), [rows, b.month[0]]);
  // no balance read yet (a script before 0.1.51, or the first read still running): no $0.00 and -100%, a hint instead
  const read = series.length > 0;
  const value = read ? series[series.length - 1]!.value : 0;
  const asOf = read ? series[series.length - 1]!.date : store.through;
  const invested = all.roth + all.pretax + all.employer;
  const investedWhole = whole.roth + whole.pretax + whole.employer;
  const gain = value - investedWhole;
  const noBalance = t('The balance comes with the next read on mykplan');
  return (
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-adp-summary>
      <Card id="adp-balance" title={t('ADP 401k')} expand={<BalanceChart series={series} of="adpPeriod" big empty={read ? undefined : noBalance} />}>
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <div className="num text-4xl font-semibold tracking-tight">{read ? usd(value) : '--'}</div>
            <table className="text-sm"><tbody>
              {read && <tr><td className="whitespace-nowrap pr-3 text-slate-500 dark:text-slate-400" colSpan={2}>{t('as of {day}', { day: siteDate(asOf) })}</td></tr>}
              <PeriodChangeRow series={series} of="adpPeriod" />
            </tbody></table>
          </div>
          <table className="text-xs" data-adp-facts><tbody className="[&_td]:py-0.5">
            <tr><td className="pr-4 text-slate-500 dark:text-slate-400">{t('Total gain/loss')}</td><td className="text-right font-medium">{read ? <GainLoss usd={gain} pct={investedWhole > 0 ? (gain / investedWhole) * 100 : null} /> : '--'}</td></tr>
            <Row name={t('Contributed')} value={usd(investedWhole)} />
          </tbody></table>
        </div>
        <BalanceChart series={series} of="adpPeriod" empty={read ? undefined : noBalance} />
      </Card>

      {/* my contributions and the employer's: this year and since the plan began */}
      <Card id="adp-contributions" title={t('Contributions')}>
        <table className="w-full text-sm" data-adp-contributions><thead><tr className="text-xs text-slate-500 dark:text-slate-400"><th className="text-left font-normal" /><th className="text-right font-normal">{t('This year')}</th><th className="text-right font-normal">{t('All time')}</th></tr></thead>
          <tbody className="[&_td]:py-0.5">
            <tr><td className="text-slate-500 dark:text-slate-400">{t('Roth')}</td><td className="num text-right">{usd(year.roth)}</td><td className="num text-right">{usd(all.roth)}</td></tr>
            <tr><td className="text-slate-500 dark:text-slate-400">{t('Pre-tax')}</td><td className="num text-right">{usd(year.pretax)}</td><td className="num text-right">{usd(all.pretax)}</td></tr>
            <tr><td className="text-slate-500 dark:text-slate-400">{t('Employer')}</td><td className="num text-right">{usd(year.employer)}</td><td className="num text-right">{usd(all.employer)}</td></tr>
            <tr className="font-semibold"><td>{t('Total')}</td><td className="num text-right">{usd(year.roth + year.pretax + year.employer)}</td><td className="num text-right">{usd(invested)}</td></tr>
          </tbody></table>
      </Card>

      {/* the fund's dividends and earnings, reinvested in it (the fund pays no cash) */}
      <Card id="adp-income" title={t('Dividends and earnings')}>
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-3" data-adp-income>
          {[{ k: 'Y', name: t('YTD'), v: year.dividends }, { k: 'Q', name: t('QTD'), v: quarter.dividends }, { k: 'M', name: t('MTD'), v: month.dividends }, { k: 'A', name: t('All time'), v: all.dividends }].map((x) => (
            <div key={x.k} className="flex-auto"><div className="text-xs text-slate-500 dark:text-slate-400">{x.name}</div><div className="num text-xl font-semibold">{usd(x.v)}</div></div>
          ))}
        </div>
      </Card>

      {/* the fund held now, and its official documents (owner: "official info from official site of that fund") */}
      {holdings.map((h) => {
        const info = fundInfo(h.fund);
        return (
          <Card key={h.fund} id={`adp-fund-${h.fund}`} title={t('Fund')}>
            <div className="flex flex-col gap-2 text-sm" data-adp-fund>
              <div className="font-medium">{info?.name ?? h.fund}</div>
              {info && <div className="text-xs text-slate-500 dark:text-slate-400">{info.kind} · {t('tracks the {index}', { index: info.benchmark })} · ISIN {info.isin}</div>}
              <table className="text-xs"><tbody className="[&_td]:py-0.5">
                <Row name={t('Units')} value={qty(h.quantity)} />
                <Row name={t('Unit price')} value={usd(h.price)} />
                <Row name={t('Value')} value={usd(h.value)} strong />
              </tbody></table>
              {info && <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs">{info.docs.map((d) => <a key={d.url} href={d.url} target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200">{d.label}</a>)}</div>}
            </div>
          </Card>
        );
      })}
    </div>
  );
});

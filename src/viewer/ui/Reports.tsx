/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { dividendTable, dividendsCsv } from '../app/dividends-report';
import { t } from '../app/i18n';
import { REPORTS, prefs, setPrefs, type Report } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { tradingViewTxt, watchlist, watchlistCsv, watchlistFile, watchlistTxt } from '../app/watchlist';
import { animate } from './animate';
import { Card } from './Card';
import { KindFilter } from './KindFilter';
import { MenuButton } from './MenuButton';
import { Pills } from './Pills';
import { useStore } from './useStore';

// Fidelity Reports (owner 2026-12-01: the reports of fidelity-reports, built from the positions this viewer already has,
// no files): Watchlist, then Dividends. The navbar's account chips choose the accounts; each report exports its table
const KIND_WORD = (): Record<string, string> => ({ etf: t('ETFs'), stock: t('Stocks') });
const REPORT_NAME = (): Record<Report, string> => ({ watchlist: t('Watchlist'), dividends: t('Dividends') });

export const Reports = memo(function Reports({ ds, accounts, title, today }: { ds: Dataset; accounts: Account[]; title: string; today: string }) {
  const pr = useStore(prefs);
  const names = REPORT_NAME();
  // the report pills on the card's title line, the report's own tools after them
  const pick = <Pills items={REPORTS} value={pr.report} label={t('Report')} labelOf={(r) => names[r]} onChange={(r) => animate(() => setPrefs({ report: r }))} />;
  return (
    <div className="-mb-4 lg:-mb-6" data-reports={pr.report}>
      {pr.report === 'dividends' ? <DividendsReport ds={ds} accounts={accounts} title={title} today={today} pick={pick} /> : <WatchlistReport ds={ds} accounts={accounts} title={title} today={today} pick={pick} />}
    </div>
  );
});

type Props = { ds: Dataset; accounts: Account[]; title: string; today: string; pick: React.ReactNode };

/** the watchlist: every held ticker of the shown accounts once (app/watchlist.ts) */
function WatchlistReport({ ds, accounts, title, today, pick }: Props) {
  const pr = useStore(prefs);
  const rows = useMemo(() => watchlist(ds.positions, accounts, pr.watchlistOf), [ds.positions, accounts, pr.watchlistOf]);
  // the list's name: the shown accounts, and ETFs or Stocks when one of them is chosen
  const kind = KIND_WORD()[pr.watchlistOf];
  const name = kind ? `${title}, ${kind}` : title;
  const [copied, setCopied] = useState(false);
  const exportAs = (k: string) => {
    if (k === 'txt') saveFile(watchlistFile(name, today, 'txt'), watchlistTxt(rows), 'text/plain');
    if (k === 'tradingview') saveFile(watchlistFile(name, today, 'txt', true), tradingViewTxt(name, rows), 'text/plain');
    if (k === 'csv') saveFile(watchlistFile(name, today, 'csv'), watchlistCsv(rows), 'text/csv');
    if (k === 'copy') void navigator.clipboard?.writeText(watchlistTxt(rows)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  const type = { etf: t('ETF'), stock: t('Stock'), other: t('Other') } as const;
  return (
    <Card id="watchlist" title={t('Watchlist')} titleHint={name} tools={(
      <span className="flex flex-wrap items-center justify-end gap-2">
        {pick}
        <KindFilter value={pr.watchlistOf} label={t('Watchlist of')} onChange={(v) => animate(() => setPrefs({ watchlistOf: v }))} />
        <MenuButton name="watchlist-export" label={copied ? `✓ ${t('Copied')}` : `⬇ ${t('Export')}`} title={t('The watchlist as a file or in the clipboard')} onPick={exportAs}
          items={[
            { key: 'txt', label: t('Text, one ticker a line'), hint: t('For a brokerage watchlist import') },
            { key: 'tradingview', label: t('TradingView list'), hint: t('A .txt for Import list in TradingView: ###name, tickers comma separated') },
            { key: 'csv', label: 'CSV', hint: t('Symbol, Name, Type, Market cap, Accounts') },
            { key: 'copy', label: t('Copy the tickers'), hint: t('One ticker a line, into the clipboard') },
          ]} />
      </span>
    )}>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-watchlist-count>{t('{n} tickers of {name}, the largest market cap first; the cash core and SGOV are left out', { n: rows.length, name })}</p>
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm" data-watchlist>
          <thead><tr className="text-xs text-slate-500 dark:text-slate-400 [&>th]:px-2 [&>th]:pb-1 [&>th]:font-medium">
            <th className="text-left">{t('Symbol')}</th><th className="text-left">{t('Name')}</th><th className="text-left">{t('Type')}</th><th className="text-right">{t('Market cap')}</th><th className="text-left">{t('Accounts')}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <tr key={r.symbol} className="[&>td]:px-2 [&>td]:py-1.5">
                <td className="font-semibold">{r.symbol}</td>
                <td className="max-w-[24rem] truncate text-slate-600 dark:text-slate-300" title={r.name}>{r.name}</td>
                <td>{type[r.kind]}</td>
                <td className="num text-right">{r.marketCapText ?? ''}</td>
                <td className="text-slate-600 dark:text-slate-300">{r.accounts.join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/**
 * Dividends: per shown account, how much more to put in so one payment buys 0.001 share, 2x, 3x ... (app/dividends-report.ts,
 * the report of fidelity-reports); a table an account, the columns its own multiples
 */
function DividendsReport({ ds, accounts, today, pick }: Props) {
  const tables = useMemo(() => accounts.map((a) => dividendTable(a, ds.positions)).filter((x) => x.lines.length > 0), [accounts, ds.positions]);
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-dividends-${today}.csv`, dividendsCsv(tables), 'text/csv'); };
  const money = (x: number) => x.toFixed(2);
  return (
    <Card id="dividends-report" title={t('Dividends')} tools={(
      <span className="flex flex-wrap items-center justify-end gap-2">
        {pick}
        <MenuButton name="dividends-export" label={`⬇ ${t('Export')}`} title={t('The report as a file')} onPick={exportAs}
          items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />
      </span>
    )}>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-dividends-note>{t('How much more to put in so one payment buys 0.001 share (1x), or 2x, 3x ... as many: the dollars, then the shares to buy, rounded up. Only positions with a distribution yield and a payment frequency; the smallest first')}</p>
      {tables.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('No position of the shown accounts pays a dividend it could reinvest more of')}</p>}
      {tables.map((tb) => (
        <section key={tb.account.number} className="flex flex-col gap-1" data-dividends-account={tb.account.number}>
          <h3 className="text-sm font-semibold">{tb.account.name} <span className="font-normal text-slate-500 dark:text-slate-400">{t('{n} positions', { n: tb.lines.length })}</span></h3>
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm" data-dividends-table>
              <thead><tr className="text-xs text-slate-500 dark:text-slate-400 [&>th]:px-2 [&>th]:pb-1 [&>th]:text-right [&>th]:font-medium">
                <th className="!text-left">{t('Symbol')}</th><th>{t('Yield %')}</th><th>{t('Value $')}</th><th title={t('What 0.001 share costs at the last price')}>{t('0.001 Costs $')}</th><th title={t('The smaller of the value and the cost basis')}>{t('Baseline $')}</th><th>{t('Shares')}</th>
                {tb.multiples.flatMap((n) => [<th key={`${n}$`}>{t('{n}x Diff $', { n })}</th>, <th key={`${n}s`}>{t('{n}x Diff Shares', { n })}</th>])}
                <th>{t('Market cap')}</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tb.lines.map((l) => (
                  <tr key={l.symbol} className="num [&>td]:px-2 [&>td]:py-1.5 [&>td]:text-right">
                    <td className="!text-left font-semibold">{l.symbol}</td><td>{money(l.yieldPct)}</td><td>{money(l.value)}</td><td>{money(l.costOfStep)}</td><td>{money(l.baseline)}</td><td>{l.shares.toFixed(3)}</td>
                    {l.diffs.flatMap((d, i) => [<td key={`${i}$`} className={d === 0 ? 'text-slate-400' : ''}>{money(d)}</td>, <td key={`${i}s`} className={d === 0 ? 'text-slate-400' : ''}>{l.diffShares[i]!.toFixed(3)}</td>])}
                    <td>{l.marketCapText}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </Card>
  );
}

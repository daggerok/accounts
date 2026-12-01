/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { tradingViewTxt, watchlist, watchlistCsv, watchlistFile, watchlistTxt } from '../app/watchlist';
import { animate } from './animate';
import { Card } from './Card';
import { KindFilter } from './KindFilter';
import { MenuButton } from './MenuButton';
import { useStore } from './useStore';

// Fidelity Reports (owner 2026-12-01: the reports of fidelity-reports, built from the positions this viewer already has,
// no files; Watchlist first). The navbar's account chips choose the accounts, All | ETFs | Stocks the securities; the list
// exports as text for a brokerage or TradingView, or as CSV (app/watchlist.ts)
const KIND_WORD = (): Record<string, string> => ({ etf: t('ETFs'), stock: t('Stocks') });

export const Reports = memo(function Reports({ ds, accounts, title, today }: { ds: Dataset; accounts: Account[]; title: string; today: string }) {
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
    <div className="-mb-4 lg:-mb-6" data-reports>
      <Card id="watchlist" title={t('Watchlist')} titleHint={name} tools={(
        <span className="flex flex-wrap items-center justify-end gap-2">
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
    </div>
  );
});

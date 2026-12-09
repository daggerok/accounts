/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import type { Account, Dataset, Position } from '../../shared/model';
import { ofKind } from '../app/derive';
import { dividendTable, dividendsCsv } from '../app/dividends-report';
import { dripTable, dripsCsv } from '../app/drips-report';
import { investmentTable, investmentsCsv } from '../app/investments-report';
import { t } from '../app/i18n';
import { pairKeeps } from '../app/pair';
import { REPORTS, prefs, setPrefs, type Report } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { tradingViewTxt, watchlist, watchlistCsv, watchlistFile, watchlistTxt } from '../app/watchlist';
import { animate } from './animate';
import { Card } from './Card';
import { KindFilter, TaxFilter } from './KindFilter';
import { MenuButton, type MenuItem } from './MenuButton';
import { CheckIcon, ExportIcon } from './icons';
import { spread } from './spread';
import { pulseKey } from '../app/pulse';
import { GROUP_GAP } from './Pills';
import { QualifiedTag } from './QualifiedTag';
import { usePrefs } from './useStore';
import { useSymbolTax, useTaxSide } from './useSymbolTax';

// Fidelity Reports (owner 2026-12-01: the reports of fidelity-reports, built from the positions this viewer already has,
// no files): Watchlist, Investments, Dividends, DRIPs. The navbar's account chips choose the accounts; every report has its own Funds
// and Stocks, Qualified and Ordinary filters, the report is chosen in a dropdown right before ⬇ Export (owner), and each
// exports its table
const KIND_WORD = (): Record<string, string> => ({ fund: t('Funds'), stock: t('Stocks') });
const REPORT_NAME = (): Record<Report, string> => ({ watchlist: t('Watchlist'), investments: t('Investments'), dividends: t('Dividends'), drips: 'DRIPs' });

export const Reports = memo(function Reports({ ds, accounts, title, today }: { ds: Dataset; accounts: Account[]; title: string; today: string }) {
  const pr = usePrefs('report', 'reportOf', 'reportTax');
  const report = pr.report;
  const kind = pr.reportOf[report] ?? 'all';
  const tax = pr.reportTax[report] ?? 'all';
  const sideOf = useTaxSide();
  // the positions each report works on: of the shown accounts, then the report's two filters
  const ps = useMemo(() => ofKind(ds.positions, kind).filter((p) => pairKeeps(tax, sideOf(p))), [ds.positions, kind, tax, sideOf]);
  const names = REPORT_NAME();
  const filters = (
    <>
      <KindFilter value={kind} label={t('Securities of the report')} onChange={(v) => animate(() => setPrefs({ reportOf: { ...prefs.get().reportOf, [report]: v } }))} />
      <TaxFilter value={tax} label={t('Dividends of the report')} onChange={(v) => animate(() => setPrefs({ reportTax: { ...prefs.get().reportTax, [report]: v } }))} />
    </>
  );
  // the report as a dropdown, right before ⬇ Export
  const pick = (
    <MenuButton name="report-pick" label={`${names[report]} ▾`} title={t('Report')} onPick={(k) => animate(() => setPrefs({ report: k as Report }))}
      items={REPORTS.map((r): MenuItem => ({ key: r, label: `${r === report ? '✓ ' : ''}${names[r]}` }))} />
  );
  // the list's name: the shown accounts, and Funds or Stocks when one of them is chosen
  const kindWord = KIND_WORD()[kind];
  const name = kindWord ? `${title}, ${kindWord}` : title;
  // three groups apart by the app's gutter, in the owner's order (2026-12-01): the report menu with its Export, ETFs
  // Stocks, then Qualified Ordinary (the dividends' own)
  const props = { ps, accounts, name, today, version: ds.builtAt, tools: (exp: React.ReactNode) => <span className={`flex flex-wrap items-center justify-end ${GROUP_GAP}`}><span className="flex items-center gap-2">{pick}{exp}</span>{filters}</span> };
  return (
    <div className="-mb-4 lg:-mb-6" data-reports={report}>
      {report === 'investments' ? <InvestmentsReport {...props} /> : report === 'dividends' ? <DividendsReport {...props} /> : report === 'drips' ? <DripsReport {...props} /> : <WatchlistReport {...props} />}
    </div>
  );
});

// `version`: the read time of the positions: a report glows when a new read changed its lines (app/pulse.ts)
type Props = { ps: Position[]; accounts: Account[]; name: string; today: string; version: string; tools: (exp: React.ReactNode) => React.ReactNode };

/** the watchlist: every held ticker of the shown accounts once (app/watchlist.ts) */
function WatchlistReport({ ps, accounts, name, today, version, tools }: Props) {
  const rows = useMemo(() => watchlist(ps, accounts, 'all'), [ps, accounts]);
  const taxOf = useSymbolTax(accounts, ps);
  const [copied, setCopied] = useState(false);
  const exportAs = (k: string) => {
    if (k === 'txt') saveFile(watchlistFile(name, today, 'txt'), watchlistTxt(rows), 'text/plain');
    if (k === 'tradingview') saveFile(watchlistFile(name, today, 'txt', true), tradingViewTxt(name, rows), 'text/plain');
    if (k === 'csv') saveFile(watchlistFile(name, today, 'csv'), watchlistCsv(rows), 'text/csv');
    if (k === 'copy') void navigator.clipboard?.writeText(watchlistTxt(rows)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  };
  const type = { etf: t('ETF'), stock: t('Stock'), other: t('Other') } as const;
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  return (
    // how many tickers and what is left out, right after the title (owner 2026-12-01)
    <Card id="watchlist" pulse={{ key: pulseKey(rows.map((r) => [r.symbol, r.marketCap])), version }} title={t('Watchlist')} titleHint={name}
      lead={<span className="text-sm text-slate-500 dark:text-slate-400" data-watchlist-count>{t('{n} tickers of {name}, the largest market cap first; the cash core and SGOV are left out', { n: rows.length, name })}</span>}
      tools={tools(
      <MenuButton name="watchlist-export" icon={copied ? <span className="text-[var(--brand)]"><CheckIcon /></span> : <ExportIcon />} title={copied ? t('Copied') : `${t('Export')}: ${t('the watchlist as a file or in the clipboard')}`} onPick={exportAs}
        items={[
          { key: 'txt', label: t('Text, one ticker a line'), hint: t('For a brokerage watchlist import') },
          { key: 'tradingview', label: t('TradingView list'), hint: t('A .txt for Import list in TradingView: ###name, tickers comma separated') },
          { key: 'csv', label: 'CSV', hint: t('Symbol, Name, Market cap, Type, Accounts') },
          { key: 'copy', label: t('Copy the tickers'), hint: t('One ticker a line, into the clipboard') },
        ]} />,
    )}>
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm" data-watchlist>
          {/* Market cap before Type (owner 2026-12-01: "switch Type and Market cap columns positions"), then the kind of
              the dividends, named Dividends, before Type (owner: "switch columns Type and Qualified, rename Qualified into
              Dividends") */}
          {/* even gaps between the columns (ui/spread.tsx) */}
          <thead><tr className={`text-xs text-slate-500 dark:text-slate-400 [&>th]:px-2 [&>th]:pb-1 [&>th]:font-medium`}>
            {spread([<th key="s" className="text-left">{t('Symbol')}</th>, <th key="n" className="text-left">{t('Name')}</th>, <th key="c" className="text-right">{t('Market cap')}</th>, <th key="d" className="text-left">{t('Dividends')}</th>, <th key="t" className="text-left">{t('Type')}</th>, <th key="a" className="text-right">{t('Accounts')}</th>], true)}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => {
              const p = bySymbol.get(r.symbol);
              return (
                <tr key={r.symbol} className={`[&>td]:px-2 [&>td]:py-1.5`}>
                  {spread([
                    <td key="s" className="font-semibold">{r.symbol}</td>,
                    <td key="n" className="max-w-[24rem] truncate text-slate-600 dark:text-slate-300" title={r.name}>{r.name}</td>,
                    <td key="c" className="num text-right">{r.marketCapText ?? ''}</td>,
                    <td key="d">{p ? <QualifiedTag {...taxOf(p)} /> : ''}</td>,
                    <td key="t">{type[r.kind]}</td>,
                    // the last column ends at the card's right edge, so the table reads across the whole width (owner 2026-12-01)
                    <td key="a" className="text-right text-slate-600 dark:text-slate-300">{r.accounts.join(', ')}</td>,
                  ])}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const money = (x: number) => x.toFixed(2);
const HEAD = 'text-xs text-slate-500 dark:text-slate-400 [&>th]:px-2 [&>th]:pb-1 [&>th]:text-right [&>th]:font-medium';

/** a table an account, its name and positions over it */
function AccountTable({ account, n, children }: { account: Account; n: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1" data-report-account={account.number}>
      <h3 className="text-sm font-semibold">{account.name} <span className="font-normal text-slate-500 dark:text-slate-400">{t('{n} positions', { n })}</span></h3>
      <div className="-mx-2 overflow-x-auto"><table className="w-full whitespace-nowrap text-sm">{children}</table></div>
    </section>
  );
}

/**
 * Investments: per shown account, how much more to put in so a position's cost basis reaches $2, $3 ... $100
 * (app/investments-report.ts, the report of fidelity-reports); a table an account, the columns its own steps
 */
function InvestmentsReport({ ps, accounts, today, version, tools }: Props) {
  const tables = useMemo(() => accounts.map((a) => investmentTable(a, ps)).filter((x) => x.lines.length > 0), [accounts, ps]);
  const taxOf = useSymbolTax(accounts, ps);
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-investments-${today}.csv`, investmentsCsv(tables), 'text/csv'); };
  return (
    <Card id="investments-report" pulse={{ key: pulseKey(tables), version }} title={t('Investments')} tools={tools(
      <MenuButton name="investments-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-investments-note>{t('How much more to put in so a position costs $2, $3 ... $100 in all: the dollars, then the shares to buy at the last price, rounded up. Only the steps some position still needs a $1 order for; the smallest need first, then the largest market cap')}</p>
      {tables.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('Every position of the shown accounts costs $100 or more')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} account={tb.account} n={tb.lines.length}>
          <thead><tr className={HEAD}>
            <th className="!text-left">{t('Symbol')}</th><th className="!text-left">{t('Qualified')}</th><th>{t('Current $')}</th><th>{t('Costs $')}</th><th>{t('Shares')}</th><th>{t('Market cap')}</th>
            {tb.steps.flatMap((n) => [<th key={`${n}$`}>{t('${n} Diff', { n })}</th>, <th key={`${n}s`}>{t('${n} Shares Diff', { n })}</th>])}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tb.lines.map((l) => {
              const p = bySymbol.get(l.symbol);
              return (
                <tr key={l.symbol} className="num [&>td]:px-2 [&>td]:py-1.5 [&>td]:text-right">
                  <td className="!text-left font-semibold">{l.symbol}</td><td className="!text-left">{p ? <QualifiedTag {...taxOf(p, tb.account)} /> : ''}</td>
                  <td>{money(l.value)}</td><td>{money(l.cost)}</td><td>{l.shares.toFixed(3)}</td><td>{l.marketCapText}</td>
                  {l.diffs.flatMap((d, i) => [<td key={`${i}$`} className={d === 0 ? 'text-slate-400' : ''}>{money(d)}</td>, <td key={`${i}s`} className={d === 0 ? 'text-slate-400' : ''}>{l.diffShares[i]!.toFixed(3)}</td>])}
                </tr>
              );
            })}
          </tbody>
        </AccountTable>
      ))}
    </Card>
  );
}

/**
 * Dividends: per shown account, how much more to put in so one payment buys 0.001 share, 2x, 3x ... (app/dividends-report.ts,
 * the report of fidelity-reports); a table an account, the columns its own multiples
 */
function DividendsReport({ ps, accounts, today, version, tools }: Props) {
  const tables = useMemo(() => accounts.map((a) => dividendTable(a, ps)).filter((x) => x.lines.length > 0), [accounts, ps]);
  const taxOf = useSymbolTax(accounts, ps);
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-dividends-${today}.csv`, dividendsCsv(tables), 'text/csv'); };
  return (
    <Card id="dividends-report" pulse={{ key: pulseKey(tables), version }} title={t('Dividends')} tools={tools(
      <MenuButton name="dividends-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-dividends-note>{t('How much more to put in so one payment buys 0.001 share (1x), or 2x, 3x ... as many: the dollars, then the shares to buy, rounded up. Only positions with a distribution yield and a payment frequency; the smallest first')}</p>
      {tables.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('No position of the shown accounts pays a dividend it could reinvest more of')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} account={tb.account} n={tb.lines.length}>
          <thead><tr className={HEAD}>
            <th className="!text-left">{t('Symbol')}</th><th className="!text-left">{t('Qualified')}</th><th>{t('Yield %')}</th><th>{t('Value $')}</th><th title={t('What 0.001 share costs at the last price')}>{t('0.001 Costs $')}</th><th title={t('The smaller of the value and the cost basis')}>{t('Baseline $')}</th><th>{t('Shares')}</th>
            {tb.multiples.flatMap((n) => [<th key={`${n}$`}>{t('{n}x Diff $', { n })}</th>, <th key={`${n}s`}>{t('{n}x Diff Shares', { n })}</th>])}
            <th>{t('Market cap')}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tb.lines.map((l) => {
              const p = bySymbol.get(l.symbol);
              return (
                <tr key={l.symbol} className="num [&>td]:px-2 [&>td]:py-1.5 [&>td]:text-right">
                  <td className="!text-left font-semibold">{l.symbol}</td><td className="!text-left">{p ? <QualifiedTag {...taxOf(p, tb.account)} /> : ''}</td>
                  <td>{money(l.yieldPct)}</td><td>{money(l.value)}</td><td>{money(l.costOfStep)}</td><td>{money(l.baseline)}</td><td>{l.shares.toFixed(3)}</td>
                  {l.diffs.flatMap((d, i) => [<td key={`${i}$`} className={d === 0 ? 'text-slate-400' : ''}>{money(d)}</td>, <td key={`${i}s`} className={d === 0 ? 'text-slate-400' : ''}>{l.diffShares[i]!.toFixed(3)}</td>])}
                  <td>{l.marketCapText}</td>
                </tr>
              );
            })}
          </tbody>
        </AccountTable>
      ))}
    </Card>
  );
}

/** DRIPs: per shown account, the positions that do not reinvest yet and what they need (app/drips-report.ts) */
function DripsReport({ ps, accounts, today, version, tools }: Props) {
  const tables = useMemo(() => accounts.map((a) => dripTable(a, ps, today)).filter((x) => x.lines.length > 0), [accounts, ps, today]);
  const taxOf = useSymbolTax(accounts, ps);
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-drips-${today}.csv`, dripsCsv(tables), 'text/csv'); };
  return (
    <Card id="drips-report" pulse={{ key: pulseKey(tables), version }} title="DRIPs" tools={tools(
      <MenuButton name="drips-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-slate-500 dark:text-slate-400" data-drips-note>{t('The positions whose payment does not buy 0.001 share yet: Minimal DRIP is the value at which it does, Amount Needed what is missing, in dollars and in shares (rounded up), by the rule of Positions (Min. DRIP, DRIP: the real dividend, whole cents, 0.001 share more); the most frequent payers first, then the smallest Minimal DRIP')}</p>
      {tables.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{t('Every paying position of the shown accounts reinvests already')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} account={tb.account} n={tb.lines.length}>
          <thead><tr className={HEAD}>
            <th className="!text-left">{t('Symbol')}</th><th className="!text-left">{t('Qualified')}</th><th>{t('Yield %')}</th><th>{t('Value $')}</th><th>{t('Minimal DRIP $')}</th><th>{t('Amount Needed $')}</th>
            <th>{t('Value Shares')}</th><th>{t('Minimal DRIP Shares')}</th><th>{t('Amount Needed Shares')}</th><th className="!text-left">{t('Frequency')}</th><th>{t('Payments/Year')}</th>
            <th>{t('Ex. Dividend Date')}</th><th>{t('Payment Date')}</th><th>{t('Market cap')}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {tb.lines.map((l) => {
              const p = bySymbol.get(l.symbol);
              return (
                <tr key={l.symbol} className="num [&>td]:px-2 [&>td]:py-1.5 [&>td]:text-right">
                  <td className="!text-left font-semibold">{l.symbol}</td><td className="!text-left">{p ? <QualifiedTag {...taxOf(p, tb.account)} /> : ''}</td>
                  <td>{money(l.yieldPct)}</td><td>{money(l.value)}</td><td>{money(l.minimalDrip)}</td><td>{money(l.needed)}</td>
                  <td>{l.valueShares.toFixed(3)}</td><td>{l.minimalShares.toFixed(3)}</td><td>{l.neededShares.toFixed(3)}</td><td className="!text-left">{l.frequency}</td><td>{l.perYear}</td>
                  <td>{l.exDate}</td><td>{l.payDate}</td><td>{l.marketCapText}</td>
                </tr>
              );
            })}
          </tbody>
        </AccountTable>
      ))}
    </Card>
  );
}

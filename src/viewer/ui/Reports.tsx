/// <reference lib="esnext" />
import { useMemo, useRef } from 'react';
import { useCopied } from './useCopied';
import type { Account, Dataset, Position } from '../../shared/model';
import { ofKind } from '../app/derive';
import { dividendTable, dividendsCsv, type DividendLine, type DividendTable } from '../app/dividends-report';
import { dripTable, dripsCsv, type DripLine, type DripTable } from '../app/drips-report';
import { investmentTable, investmentsCsv, type InvestmentLine, type InvestmentTable } from '../app/investments-report';
import { DASH } from '../app/format';
import { parseCellValue } from '../../shared/filter-engine';
import { t } from '../app/i18n';
import { pairKeeps } from '../app/pair';
import { REPORTS, prefs, setPrefs, type Report } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { tradingViewTxt, watchlist, watchlistCsv, watchlistFile, watchlistTxt } from '../app/watchlist';
import { animate } from './animate';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { DataTable, type DataColumn } from './DataTable';
import { KindFilter, TaxFilter } from './KindFilter';
import { MenuButton, type MenuItem } from './MenuButton';
import { CheckIcon, ExportIcon } from './icons';
import { pulseKey } from '../app/pulse';
import { GROUP_GAP } from './Pills';
import { QualifiedTag } from './QualifiedTag';
import { usePrefs } from './useStore';
import { useSymbolTax, useTaxSide, type SymbolTaxTag } from './useSymbolTax';
import { useTypedTable } from './useTypedTable';
import { TickerButton } from './TickerButton';
import { WatchlistTable, type WatchView } from './WatchlistTable';
import { memoWords, useMemoWords } from './memoWords';

// Fidelity Reports (owner 2026-12-01: the reports of fidelity-reports, built from the positions this viewer already has,
// no files): Watchlist, Investments, Dividends, DRIPs. The navbar's account chips choose the accounts; every report has its own Funds
// and Stocks, Qualified and Ordinary filters, the report is chosen in a dropdown right before ⬇ Export (owner), and each
// exports its table as it is on the screen: the rows its column filters leave, in the order it is sorted by
const KIND_WORD = (): Record<string, string> => ({ fund: t('Funds'), stock: t('Stocks') });
const REPORT_NAME = (): Record<Report, string> => ({ watchlist: t('Watchlist'), investments: t('Investments'), dividends: t('Dividends'), drips: 'DRIPs' });

export const Reports = memoWords(function Reports({ ds, accounts, title, today }: { ds: Dataset; accounts: Account[]; title: string; today: string }) {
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
    <div className={PAGE_END} data-reports={report}>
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
  const [copied, copy] = useCopied(1500);
  const shown = useRef<WatchView[]>([]);
  const exportAs = (k: string) => {
    const list = shown.current.map((v) => v.row);
    if (k === 'txt') saveFile(watchlistFile(name, today, 'txt'), watchlistTxt(list), 'text/plain');
    if (k === 'tradingview') saveFile(watchlistFile(name, today, 'txt', true), tradingViewTxt(name, list), 'text/plain');
    if (k === 'csv') saveFile(watchlistFile(name, today, 'csv'), watchlistCsv(list), 'text/csv');
    if (k === 'copy') void copy(watchlistTxt(list));
  };
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  const views = useMemoWords((): WatchView[] => rows.map((row) => { const p = bySymbol.get(row.symbol); return { row, tax: p ? taxOf(p) : null }; }), [rows, bySymbol, taxOf]);
  return (
    // how many tickers and what is left out, right after the title (owner 2026-12-01)
    <Card id="watchlist" titleHint={t('Every ticker of the shown accounts once, with market cap, tax kind and the accounts that hold it. Export it for a watchlist or a TradingView list')} pulse={{ key: pulseKey(rows.map((r) => [r.symbol, r.marketCap])), version }} title={t('Watchlist')}
      lead={<span className="text-sm text-muted" data-watchlist-count>{t('{n} tickers of {name}, the largest market cap first; the cash core and SGOV are left out', { n: rows.length, name })}</span>}
      tools={tools(
      <MenuButton name="watchlist-export" icon={copied ? <span className="text-brand"><CheckIcon /></span> : <ExportIcon />} title={copied ? t('Copied') : `${t('Export')}: ${t('the watchlist as it is on the screen, as a file or in the clipboard')}`} onPick={exportAs}
        items={[
          { key: 'txt', label: t('Text, one ticker a line'), hint: t('For a brokerage watchlist import') },
          { key: 'tradingview', label: t('TradingView list'), hint: t('A .txt for Import list in TradingView: ###name, tickers comma separated') },
          { key: 'csv', label: 'CSV', hint: t('Symbol, Name, Market cap, Type, Accounts') },
          { key: 'copy', label: t('Copy the tickers'), hint: t('One ticker a line, into the clipboard') },
        ]} />,
    )}>
      <WatchlistTable rows={views} onShown={(v) => { shown.current = v; }} />
    </Card>
  );
}

const fixed = (x: number | null, digits: number) => (x === null ? DASH : x.toFixed(digits));
interface ReportLine { symbol: string; marketCapText: string; diffs: (number | null)[]; diffShares: (number | null)[] }
type TagOf = (symbol: string) => SymbolTaxTag | null;
const symbolCol = <T extends { symbol: string }>(): DataColumn<T> => ({ key: 'symbol', label: t('Symbol'), text: (l) => l.symbol, className: 'font-semibold', cell: (l) => <TickerButton symbol={l.symbol} /> });
const taxCol = <T extends { symbol: string }>(tagOf: TagOf): DataColumn<T> => ({ key: 'qualified', label: t('Qualified'), text: (l) => tagOf(l.symbol)?.text ?? '', cell: (l) => { const tag = tagOf(l.symbol); return tag ? <QualifiedTag {...tag} /> : ''; } });
const numCol = <T,>(key: string, label: string, of: (l: T) => number | null, digits = 2, hint?: string): DataColumn<T> => ({ key, label, hint, text: (l) => fixed(of(l), digits), value: of, type: 'number', right: true });
const capCol = <T extends { marketCapText: string }>(): DataColumn<T> => ({ key: 'marketCap', label: t('Market cap'), text: (l) => l.marketCapText, value: (l) => parseCellValue(l.marketCapText, 'currency'), type: 'currency', right: true });
/** the two columns of each step: the dollars and the shares still to buy, a step already reached in grey */
const stepCols = <T extends ReportLine>(steps: readonly number[], usdName: (n: number) => string, sharesName: (n: number) => string): DataColumn<T>[] => steps.flatMap((n, i) => {
  const grey = (l: T, text: string) => <span className={l.diffs[i] === 0 ? 'text-slate-400' : ''}>{text}</span>;
  return [
    { ...numCol<T>(`${n}$`, usdName(n), (l) => l.diffs[i]!), cell: (l) => grey(l, fixed(l.diffs[i]!, 2)) },
    { ...numCol<T>(`${n}s`, sharesName(n), (l) => l.diffShares[i]!, 3), cell: (l) => grey(l, fixed(l.diffShares[i]!, 3)) },
  ];
});

/** the lines each account's table shows, for Export: `of` gives the tables with only those, in their order */
function useShownLines<L>() {
  const shown = useRef(new Map<string, L[]>()).current;
  return { shown, of: <T extends { account: Account; lines: L[] }>(tables: T[]): T[] => tables.map((tb) => ({ ...tb, lines: shown.get(tb.account.number) ?? tb.lines })) };
}

/** a table an account, its name and positions over it; the tables of a report share one sort and one set of filters (`name`) */
function AccountTable<T extends { symbol: string }>({ name, account, lines, columns, shown }: { name: Report; account: Account; lines: T[]; columns: () => DataColumn<T>[]; shown: Map<string, T[]> }) {
  const cols = useMemoWords(columns, [lines, columns]);
  const table = useTypedTable(cols, lines, null, `report-${name}`, (rows) => { shown.set(account.number, rows); });
  return (
    <section className="flex flex-col gap-1" data-report-account={account.number}>
      <h3 className="text-sm font-semibold">{account.name} <span className="font-normal text-muted">{t('{n} positions', { n: lines.length })}</span></h3>
      <DataTable name={`${name}-table`} cols={cols} table={table} keyOf={(l) => l.symbol} />
    </section>
  );
}

// the columns of each report
function investmentsCols(tb: InvestmentTable, tagOf: TagOf): DataColumn<InvestmentLine>[] {
  return [
    symbolCol<InvestmentLine>(), taxCol<InvestmentLine>(tagOf),
    numCol<InvestmentLine>('value', t('Current $'), (l) => l.value),
    numCol<InvestmentLine>('cost', t('Costs $'), (l) => l.cost, 2, t('What you paid for the position; -- when Fidelity gives no cost basis, then what is still to put in is unknown too')),
    numCol<InvestmentLine>('shares', t('Shares'), (l) => l.shares, 3),
    capCol<InvestmentLine>(),
    ...stepCols<InvestmentLine>(tb.steps, (n) => t('${n} Diff', { n }), (n) => t('${n} Shares Diff', { n })),
  ];
}
function dividendsCols(tb: DividendTable, tagOf: TagOf): DataColumn<DividendLine>[] {
  return [
    symbolCol<DividendLine>(), taxCol<DividendLine>(tagOf),
    numCol<DividendLine>('yield', t('Yield %'), (l) => l.yieldPct),
    numCol<DividendLine>('value', t('Value $'), (l) => l.value),
    numCol<DividendLine>('step', t('0.001 Costs $'), (l) => l.costOfStep, 2, t('What 0.001 share costs at the last price')),
    numCol<DividendLine>('baseline', t('Baseline $'), (l) => l.baseline, 2, t('The smaller of the value and the cost basis')),
    numCol<DividendLine>('shares', t('Shares'), (l) => l.shares, 3),
    ...stepCols<DividendLine>(tb.multiples, (n) => t('{n}x Diff $', { n }), (n) => t('{n}x Diff Shares', { n })),
    capCol<DividendLine>(),
  ];
}
function dripsCols(tb: DripTable, tagOf: TagOf): DataColumn<DripLine>[] {
  return [
    symbolCol<DripLine>(), taxCol<DripLine>(tagOf),
    numCol<DripLine>('yield', t('Yield %'), (l) => l.yieldPct),
    numCol<DripLine>('value', t('Value $'), (l) => l.value),
    numCol<DripLine>('minimal', t('Minimal DRIP $'), (l) => l.minimalDrip),
    numCol<DripLine>('needed', t('Amount Needed $'), (l) => l.needed),
    numCol<DripLine>('valueShares', t('Value Shares'), (l) => l.valueShares, 3),
    numCol<DripLine>('minimalShares', t('Minimal DRIP Shares'), (l) => l.minimalShares, 3),
    numCol<DripLine>('neededShares', t('Amount Needed Shares'), (l) => l.neededShares, 3),
    { key: 'frequency', label: t('Frequency'), text: (l) => l.frequency, allowed: ['string', 'frequency'] },
    numCol<DripLine>('perYear', t('Payments/Year'), (l) => l.perYear, 0),
    { key: 'exDate', label: t('Ex. Dividend Date'), text: (l) => l.exDate, right: true },
    { key: 'payDate', label: t('Payment Date'), text: (l) => l.payDate, right: true },
    capCol<DripLine>(),
  ];
}

/** how the dividends of a ticker are taxed in one account, null for a ticker the report does not know */
function useTagIn(accounts: Account[], ps: Position[]): (account: Account) => TagOf {
  const taxOf = useSymbolTax(accounts, ps);
  const bySymbol = useMemo(() => new Map(ps.map((p) => [p.symbol, p] as [string, Position])), [ps]);
  return (account) => (symbol) => { const p = bySymbol.get(symbol); return p ? taxOf(p, account) : null; };
}

/**
 * Investments: per shown account, how much more to put in so a position's cost basis reaches $2, $3 ... $100
 * (app/investments-report.ts, the report of fidelity-reports); a table an account, the columns its own steps
 */
function InvestmentsReport({ ps, accounts, today, version, tools }: Props) {
  const tables = useMemo(() => accounts.map((a) => investmentTable(a, ps)).filter((x) => x.lines.length > 0), [accounts, ps]);
  const tagIn = useTagIn(accounts, ps);
  const onScreen = useShownLines<InvestmentLine>();
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-investments-${today}.csv`, investmentsCsv(onScreen.of(tables)), 'text/csv'); };
  return (
    <Card id="investments-report" titleHint={t("Per account, how much more to put in so that a position's cost basis reaches $2, $3 and up to $100. Read the column of the step you aim for")} pulse={{ key: pulseKey(tables), version }} title={t('Investments')} tools={tools(
      <MenuButton name="investments-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as it is on the screen, as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-muted" data-investments-note>{t('How much more to put in so a position costs $2, $3 ... $100 in all: the dollars, then the shares to buy at the last price, rounded up. Only the steps some position still needs a $1 order for; the smallest need first, then the largest market cap')}</p>
      {tables.length === 0 && <p className="text-sm text-muted">{t('Every position of the shown accounts costs $100 or more')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} name="investments" shown={onScreen.shown} account={tb.account} lines={tb.lines} columns={() => investmentsCols(tb, tagIn(tb.account))} />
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
  const tagIn = useTagIn(accounts, ps);
  const onScreen = useShownLines<DividendLine>();
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-dividends-${today}.csv`, dividendsCsv(onScreen.of(tables)), 'text/csv'); };
  return (
    <Card id="dividends-report" titleHint={t('Per account, how much more to put in so that one dividend payment buys 0.001 share, 2x, 3x and more of it')} pulse={{ key: pulseKey(tables), version }} title={t('Dividends')} tools={tools(
      <MenuButton name="dividends-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as it is on the screen, as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-muted" data-dividends-note>{t('How much more to put in so one payment buys 0.001 share (1x), or 2x, 3x ... as many: the dollars, then the shares to buy, rounded up. Only positions with a distribution yield and a payment frequency; the smallest first')}</p>
      {tables.length === 0 && <p className="text-sm text-muted">{t('No position of the shown accounts pays a dividend it could reinvest more of')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} name="dividends" shown={onScreen.shown} account={tb.account} lines={tb.lines} columns={() => dividendsCols(tb, tagIn(tb.account))} />
      ))}
    </Card>
  );
}

/** DRIPs: per shown account, the positions that do not reinvest yet and what they need (app/drips-report.ts) */
function DripsReport({ ps, accounts, today, version, tools }: Props) {
  const tables = useMemo(() => accounts.map((a) => dripTable(a, ps, today)).filter((x) => x.lines.length > 0), [accounts, ps, today]);
  const tagIn = useTagIn(accounts, ps);
  const onScreen = useShownLines<DripLine>();
  const exportAs = (k: string) => { if (k === 'csv') saveFile(`accounts-drips-${today}.csv`, dripsCsv(onScreen.of(tables)), 'text/csv'); };
  return (
    <Card id="drips-report" titleHint={t('The positions whose next regular dividend does not yet buy 0.001 share by reinvesting, with the money and the shares still needed')} pulse={{ key: pulseKey(tables), version }} title="DRIPs" tools={tools(
      <MenuButton name="drips-export" icon={<ExportIcon />} title={`${t('Export')}: ${t('the report as it is on the screen, as a file')}`} onPick={exportAs}
        items={[{ key: 'csv', label: 'CSV', hint: t('Every shown account in one file, an Account column first') }]} />,
    )}>
      <p className="text-sm text-muted" data-drips-note>{t('The positions whose payment does not buy 0.001 share yet: Minimal DRIP is the value at which it does, Amount Needed what is missing, in dollars and in shares (rounded up), by the rule of Positions (Min. DRIP, DRIP: the real dividend, whole cents, 0.001 share more); the most frequent payers first, then the smallest Minimal DRIP')}</p>
      {tables.length === 0 && <p className="text-sm text-muted">{t('Every paying position of the shown accounts reinvests already')}</p>}
      {tables.map((tb) => (
        <AccountTable key={tb.account.number} name="drips" shown={onScreen.shown} account={tb.account} lines={tb.lines} columns={() => dripsCols(tb, tagIn(tb.account))} />
      ))}
    </Card>
  );
}

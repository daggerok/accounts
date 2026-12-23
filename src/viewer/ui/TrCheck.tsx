/// <reference lib="esnext" />
// The TR check card of Fidelity Summary (plan personal-perf-columns section 10): per shown account and span (All, YTD,
// 1Y, 1Q, 1M) the difference between the tickers' dollars and the account's own result by Fidelity's balances and
// deposits (app/tr-check.ts trCheck); ⤢ shows each account's parts, its closed holdings, the tickers with no number, the
// cost basis check and the bridge from Total G/L to Total return (trBridge). An account whose All row is off marks its
// TR cells on Positions with ≈
import { Fragment, memo, useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { periodLabel } from '../../shared/history';
import { closes, transactions } from '../app/data';
import { candleToday } from '../app/price-candles';
import { trCloseOn, trIndex, trSymbol, withTr, type CloseOn } from '../app/total-return';
import { TR_CHECK_SPANS, basisCheck, trBridge, trCheck, trShown, type TrCheckRow, type TrCheckSpan, type TrMissingWhy } from '../app/tr-check';
import type { Txn } from '../../shared/transactions';
import { t } from '../app/i18n';
import { maskAccount, signedUsd } from '../app/format';
import type { PulseMark } from '../app/pulse';
import { AccountName } from './AccountRow';
import { Card } from './Card';
import { CheckLine } from './HowCheck';
import { Empty } from './Empty';
import { MoneyCell } from './MoneyCell';
import { useStore } from './useStore';
import { TickerText } from './TickerText';

const spanName = (s: TrCheckSpan): string => (s === 'All' ? t('All') : periodLabel(s));
const MISSING_WHY = (): Record<TrMissingWhy, string> => ({
  qty: t('the transactions do not add up to the shares held'),
  noClose: t('no closing price for the start day'),
  inkind: t('shares moved in or out with no closing price'),
  untrusted: t('the daily closes do not match the buy prices'),
  noValue: t('no current value'),
});
// a ticker as the check names it: a book of a security with no ticker in its rows by its cusip
const bookName = (key: string): string => (key.charAt(0) === '#' ? `CUSIP ${key.slice(1)}` : key);
const Book = ({ name }: { name: string }) => (name.charAt(0) === '#' ? <>{bookName(name)}</> : <TickerText symbol={name} />);

interface Inputs { rows: readonly Txn[]; index: Map<string, Txn[]>; closeOn: CloseOn; core: ReadonlySet<string>; today: string }
function useInputs(ds: Dataset): Inputs | null {
  const txns = useStore(transactions);
  const store = useStore(closes);
  const index = useMemo(() => trIndex(txns?.rows ?? []), [txns]);
  const closeOn = useMemo(() => trCloseOn(store, index), [store, index]);
  const core = useMemo(() => new Set(ds.positions.filter((p) => p.kind === 'core').map((p) => trSymbol(p.symbol))), [ds.positions]);
  return useMemo(() => (txns ? { rows: txns.rows, index, closeOn, core, today: candleToday() } : null), [txns, index, closeOn, core]);
}

// one cell of the card's table: the difference, "--" when the history does not cover the span, how many tickers have no
// number when it is incomplete
function DiffCell({ r }: { r: TrCheckRow }) {
  if (r.state === 'skipped') return <MoneyCell v={null} none={t('the daily balances do not cover this period')} />;
  if (r.state === 'incomplete') {
    const names = r.missing.map(bookName).concat(r.unknown ? [t('{n} rows of no known kind', { n: r.unknown })] : []);
    return <td className="num pl-3 text-right text-slate-400" title={names.join('\n')}>{t('{n} missing', { n: r.missing.length + (r.unknown ? 1 : 0) })}</td>;
  }
  // a difference is no profit or loss: muted when it adds up, red (the ✗ of the check) when it is off
  const sums = t('ours {ours}, reference {reference}', { ours: signedUsd(r.ours), reference: signedUsd(r.reference) });
  const shown = trShown(r);
  const movesNote = t("the shares moved in or out at our closes differ from Fidelity's own value of them; {sums}", { sums });
  return <MoneyCell v={shown.v} tint={r.state === 'off' ? 'loss' : 'text-muted'} title={r.movesOff ? movesNote : sums} />;
}

const name = (a: Account) => <AccountName name={a.name} mask={maskAccount(a.number)} hint={[a.number, a.group, a.type].filter(Boolean).join(' · ')} />;

export const TrCheck = memo(function TrCheck({ ds, accounts, pulse }: { ds: Dataset; accounts: Account[]; pulse?: PulseMark }) {
  const inputs = useInputs(ds);
  const checks = useMemo(() => (inputs ? accounts.map((account) => ({ account, rows: TR_CHECK_SPANS.map((span) => trCheck({ account, positions: ds.positions, index: inputs.index, rows: inputs.rows, history: ds.history, perf: ds.performance, core: inputs.core, span, today: inputs.today, closeOn: inputs.closeOn })) })) : []),
    [inputs, accounts, ds.positions, ds.history, ds.performance]);
  const ok = checks.every((c) => c.rows.every((r) => r.state !== 'off'));
  return (
    <Card id="tr-check" titleHint={t("A check of the app's own numbers: per account and period, the dollars of every ticker against the account's result by Fidelity's balances and deposits. A check mark means they add up; the expand icon shows where a difference comes from")} pulse={pulse} title={t('TR check')} expand={inputs ? <TrCheckBig ds={ds} checks={checks} inputs={inputs} /> : undefined}>
      {!inputs ? <Empty text={t('Waiting for the transactions')} /> : (
        <div className="grid gap-2" data-tr-check>
          <CheckLine ok={ok} text={t("the tickers' dollars add up to the account's result by Fidelity's own balances and deposits")} />
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-xs">
              <thead><tr className="text-muted [&>th]:font-normal"><th />{TR_CHECK_SPANS.map((s) => <th key={s} className="pl-3 text-right">{spanName(s)}</th>)}</tr></thead>
              <tbody className="[&_td]:py-0.5">
                {checks.map((c) => <tr key={c.account.number} data-tr-account={c.account.number}><td className="max-w-40">{name(c.account)}</td>{c.rows.map((r) => <DiffCell key={r.span} r={r} />)}</tr>)}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
});

// ⤢: each account's parts per span, then its closed holdings, the tickers with no number, the cost basis check and the bridge
function TrCheckBig({ ds, checks, inputs }: { ds: Dataset; checks: Array<{ account: Account; rows: TrCheckRow[] }>; inputs: Inputs }) {
  return (
    <div className="grid gap-6 text-sm md:grid-cols-2" data-tr-check-big>
      {checks.map((c) => <AccountCheck key={c.account.number} ds={ds} account={c.account} rows={c.rows} inputs={inputs} />)}
    </div>
  );
}

function AccountCheck({ ds, account, rows, inputs }: { ds: Dataset; account: Account; rows: TrCheckRow[]; inputs: Inputs }) {
  const bridge = useMemo(() => trBridge({ account, positions: ds.positions, index: inputs.index, rows: inputs.rows, perf: ds.performance, core: inputs.core, closeOn: inputs.closeOn, today: inputs.today }), [account, ds.positions, ds.performance, inputs]);
  const basis = useMemo(() => basisCheck(withTr(ds.positions.filter((p) => p.account === account.number), inputs.index, (p) => new Set([p.account]), ['All'], inputs.today, inputs.closeOn)), [ds.positions, account.number, inputs]);
  const all = rows.find((r) => r.span === 'All')!;
  const missing = rows.reduce<Array<[string, TrMissingWhy]>>((out, r) => { r.missing.forEach((k) => { if (!out.some(([x]) => x === k)) out.push([k, r.missingWhy[k]!]); }); return out; }, []);
  // `check`: a difference, no profit or loss: muted when the row adds up, red when it is off
  const line = (label: string, v: (r: TrCheckRow) => number | null, strong = false, check = false) => (
    <tr className={strong ? 'font-semibold' : ''}><td className="text-muted">{label}</td>{rows.map((r) => <MoneyCell key={r.span} v={r.state === 'skipped' ? null : v(r)} tint={check ? (r.state === 'off' ? 'loss' : 'text-muted') : undefined} none={r.state === 'skipped' ? t('the daily balances do not cover this period') : t('not every ticker has a number')} />)}</tr>
  );
  const bridgeRow = (label: string, v: number | null, strong = false, none = t('not read yet'), tint?: string) => <tr className={strong ? 'font-semibold' : ''}><td className="text-muted">{label}</td><MoneyCell v={v} none={none} tint={tint} /></tr>;
  const why = MISSING_WHY();
  return (
    <section className="grid content-start gap-2" data-tr-check-account={account.number}>
      <h3 className="font-semibold">{name(account)}</h3>
      <CheckLine ok={rows.every((r) => r.state !== 'off')} text={t("the tickers' dollars add up to the account's result by Fidelity's own balances and deposits")} />
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-xs">
          <thead><tr className="text-muted [&>th]:font-normal"><th />{rows.map((r) => <th key={r.span} className="pl-3 text-right">{spanName(r.span)}</th>)}</tr></thead>
          <tbody className="[&_td]:py-0.5">
            {line(t('Ours'), (r) => r.ours, true)}
            {line(t('Held now'), (r) => (r.state === 'incomplete' ? null : r.held))}
            {line(t('Closed holdings'), (r) => (r.state === 'incomplete' ? null : r.closed))}
            {line(t('Cash interest and fees'), (r) => r.cash)}
            {line(t('Reference'), (r) => r.reference, true)}
            {line(t('Difference'), (r) => r.diff, true, true)}
            {line(t("Money moved in: ours − Fidelity's own"), (r) => r.flowsDiff, false, true)}
            {line(t("Fidelity's own gain"), (r) => r.fidelity)}
          </tbody>
        </table>
      </div>
      {all.closedList.length > 0 && <p className="text-xs"><span className="text-muted">{t('Closed holdings')}: </span>{all.closedList.map((x, i) => <Fragment key={x.symbol}>{i > 0 && ', '}<Book name={x.symbol} /> {signedUsd(x.usd)}</Fragment>)}</p>}
      {missing.length > 0 && <p className="text-xs"><span className="text-muted">{t('No number')}: </span>{missing.map(([k, w], i) => <Fragment key={k}>{i > 0 && ', '}<Book name={k} /> ({why[w]})</Fragment>)}</p>}
      {all.unknown > 0 && <p className="text-xs text-muted">{t('{n} rows of no known kind', { n: all.unknown })}</p>}
      <p className="text-xs" data-tr-basis><span className="text-muted">{t('Cost basis')}: </span>{t('{matched} match buys and reinvestments, {buysOnly} match buys only, {other} differ', { matched: basis.matched, buysOnly: basis.matchedBuysOnly, other: basis.other.length })}{basis.other.length > 0 && <> ({basis.other.map((x, i) => <Fragment key={x.symbol}>{i > 0 && ', '}<TickerText symbol={x.symbol} /> {signedUsd(x.diff)}</Fragment>)})</>}</p>
      <table className="w-full whitespace-nowrap text-xs" data-tr-bridge>
        <tbody className="[&_td]:py-0.5">
          {bridgeRow(t('Total return'), bridge.totalReturn, true)}
          {bridgeRow(t('Total G/L'), bridge.totalGl)}
          {bridgeRow(t('Realized on closed positions'), bridge.realizedClosed)}
          {bridgeRow(t('Realized on positions still held'), bridge.realizedHeld)}
          {bridgeRow(t('Shares moved in or out without money'), bridge.moved, false, why.inkind)}
          {bridgeRow(t("by Fidelity's own deposits"), bridge.movedFidelity)}
          {bridgeRow(t('Dividends and other payments'), bridge.income)}
          {bridgeRow(t('Cash interest and fees'), bridge.cash)}
          {bridgeRow(t('Not explained'), bridge.unexplained, true, t('not read yet'), 'text-muted')}
        </tbody>
      </table>
      {bridge.setAside.length > 0 && <p className="text-xs text-muted">{t('No closing price for the moves of: {list}', { list: bridge.setAside.map(bookName).join(', ') })}</p>}
    </section>
  );
}

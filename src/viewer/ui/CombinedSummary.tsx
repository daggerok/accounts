/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { AdpStore } from '../../shared/adp/mykplan';
import { adpIn, daysProgress } from '../../shared/adp/mykplan';
import { combine, periodLabel, periodSlice, shownPeriod, withZeroStart } from '../../shared/history';
import type { Account, Dataset } from '../../shared/model';
import { combinedTotals, pnlByKind, slicesOf, taxTreatment, type PnlKind } from '../app/combine';
import { byShelter, combinedHead, fidelityReturn, incomeOf, k401Numbers, mixExact, pnlColumns, sameUsd, shares, whole } from '../app/combined';
import { transactions } from '../app/data';
import type { Slice } from '../app/derive';
import { lang, t } from '../app/i18n';
import { flowsRead, noTxnsText } from '../app/growth';
import { fidelityFlows } from '../app/pnl';
import { InvestedValue } from './InvestedValue';
import { pulseKey, type PulseMark } from '../app/pulse';
import { mergeSeries, periodChange, sumUsd, type Series } from '../app/series';
import { spanBounds } from '../app/spans';
import { incomeView, summaryBase } from '../app/summary';
import { AllocationCard } from './AllocationCard';
import { BalanceCard } from './BalanceCard';
import { PnlRows } from './BalanceChart';
import { ChangeRow, FactRow, ReturnFacts } from './BalanceHead';
import { Card } from './Card';
import { Empty } from './Empty';
import { GainLoss } from './GainLoss';
import { EdgeScrollRow } from './EdgeScrollRow';
import { CheckLine } from './HowCheck';
import { MoneyCell as Money } from './MoneyCell';
import { maskAccount, pct, signedPct, signedUsd, usd } from '../app/format';
import { useCloseOf } from './useCloseOf';
import { usePrefs, useStore } from './useStore';
import { useXray } from './useXray';
import { xraySlices } from '../app/xray';
import { memoWords, useMemoWords } from './memoWords';

// The Combined Summary of Fidelity and the 401k (the scope tree plan, owner 2026-12-03: "where data can be combined" one
// set of numbers, "mathematically everything should be correct"): Balance, Accounts with the 401k as a row, Profit and
// loss by kind, Income received, Invested, Tax treatment, Security type and Sector allocation. Every number comes
// from app/combined.ts and app/combine.ts; each card says how it is computed and checks that its parts add up

const KIND_NAME = (): Record<PnlKind, string> => ({
  interest: t('Interest'), dividends: t('Dividends'), ordinary: t('Ordinary dividends'), qualified: t('Qualified dividends'),
  earnings: t('Dividends and earnings, not split'), realized: t('Realized and other'), shortTerm: t('Realized, short term'),
  longTerm: t('Realized, long term'), unrealized: t('Unrealized'),
});
const COLUMN_NAME = (): Record<string, [string, string]> => ({
  taxable: [t('Investment'), t('taxable')], free: [t('Roth'), t('tax-free later')], deferred: [t('Retirement'), t('taxed when taken out')], k401: [t('401k'), t('in the plan')],
});
const SPANS = ['MTD', 'QTD', 'YTD'] as const;
export const CombinedSummary = memoWords(function CombinedSummary({ ds, accounts, adp, title, today }: { ds: Dataset; accounts: Account[]; adp: AdpStore; title: string; today: string }) {
  useStore(lang);
  const pr = usePrefs('mixPeriod');
  const txns = useStore(transactions);
  const base = useMemo(() => summaryBase(ds, accounts), [ds, accounts]);
  // with X-ray on the Fidelity slices have every fund replaced by what it holds; the 401k's fund publishes no holdings
  const x = useXray(ds, accounts);
  const fSectors = useMemo(() => (x.view ? xraySlices(x.view, 'sector') : base.sectors), [x.view, base]);
  const fTypes = useMemo(() => (x.view ? xraySlices(x.view, 'type') : base.types), [x.view, base]);
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  // each source as on its own page
  const closeOf = useCloseOf(txns?.rows);
  const f = useMemo(() => ({ ...fidelityReturn(ds, accounts, txns, today, closeOf), today: base.tot.todayGl }), [ds, accounts, txns, today, base, closeOf]);
  const k = useMemo(() => k401Numbers(adp), [adp]);
  const head = combinedHead(f, k);
  // without the transactions of every shown Fidelity account its deposits would count as profit (app/growth.ts flowsRead)
  const read = flowsRead(txns, numbers);
  // Today needs no money in and out, so it stands without the head
  const day = combinedTotals([{ balance: f.balance, invested: 0, dividends: 0, today: f.today }, { balance: k.balance, invested: 0, dividends: 0, today: null }]);
  // the combined line: Fidelity's accounts as one series (as on its Summary), the 401k's month ends as the other
  const fFlows = useMemo(() => fidelityFlows(ds.history, numbers, txns?.rows ?? [], closeOf), [ds.history, numbers, txns, closeOf]);
  const list = useMemo((): Series[] => [{ id: 'fidelity', points: withZeroStart(combine(ds.history, numbers)), flows: fFlows }, { id: 'k401', points: k.series, flows: k.flows }], [ds.history, numbers, fFlows, k]);
  const merged = useMemo(() => mergeSeries(list), [list]);
  // the same two sources under their names, for the Line | Candles view: a candle interval only when both support it
  const sources = useMemoWords(() => list.map((s) => ({ ...s, id: s.id === 'k401' ? t('ADP 401k') : 'Fidelity' })), [list, lang.get()]);
  const progress = useMemoWords(() => ({ source: t('ADP 401k'), ...daysProgress(adp) }), [adp, lang.get()]);
  const flows = useMemo(() => fFlows.concat(k.flows), [fFlows, k]);
  const exact = useMemo(() => mixExact(list, merged, head ? { change: head.total, pct: head.totalPct } : null, read), [list, merged, head?.total, head?.totalPct, read]);
  const mark = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: `${ds.builtAt}|${adp.at}|${txns?.at ?? ''}`, site: 'fidelity' });

  // Accounts: the shown Fidelity accounts and the 401k as one more row
  const rows = shares(accounts.map((a) => ({ id: a.number, balance: a.balance ?? 0, a: a as Account | null })).concat([{ id: 'k401', balance: k.balance, a: null }]));

  // Profit and loss by kind: the Fidelity accounts by how they are taxed, then the 401k
  const groups = useMemo(() => byShelter(accounts).map((g) => ({ ...g, ret: fidelityReturn(ds, g.accounts, txns, today, closeOf) })), [ds, accounts, txns, today, closeOf]);
  const cols = pnlColumns(groups, k);
  const pnl = cols ? pnlByKind(cols) : null;
  const pnlRows = pnl ? pnl.rows.filter((r) => r.cells.some((c) => c !== null)) : [];

  // the table on the card and bigger in its ⤢ window, where every column has room
  const pnlTable = (big: boolean) => pnl && (
    // wider than a card: it scrolls sideways with the faded edge and the ‹ › of the chip strips, so a cut column shows
    // there is more (owner 2026-12-03 review: the Total column was cut with no sign of a scroll)
    <EdgeScrollRow label={t('Profit and loss by kind')} items="thead th" prevLabel={t('Previous columns')} nextLabel={t('Next columns')}>
      <table className={`w-full flex-none whitespace-nowrap ${big ? 'text-sm' : 'text-xs [&_td:first-child]:min-w-24 [&_td:first-child]:whitespace-normal [&_td:first-child]:pr-1'}`} data-mix-pnl={big ? 'big' : 'card'}>
        <thead><tr className="text-muted [&>th]:font-normal">
          <th />{pnl.columns.map((c) => <th key={c.id} className="pl-3 text-right"><div className="font-medium">{COLUMN_NAME()[c.id]![0]}</div><div>{COLUMN_NAME()[c.id]![1]}</div></th>)}<th className="pl-3 text-right font-medium">{t('Total')}</th>
        </tr></thead>
        <tbody className="[&_td]:py-0.5">
          {pnlRows.map((r) => (
            <tr key={r.kind}><td className="text-muted">{KIND_NAME()[r.kind]}{r.kind === 'unrealized' && cols!.some((c) => c.id === 'k401') ? ' *' : ''}</td>{r.cells.map((v, i) => <Money key={i} v={v} />)}<Money v={r.total} /></tr>
          ))}
          <tr className="font-semibold"><td>{t('Total return')}</td>{pnl.columns.map((c) => <Money key={c.id} v={c.total} />)}<Money v={pnl.total} /></tr>
          <tr><td className="text-muted">{t('Invested')}</td>{pnl.columns.map((c) => <td key={c.id} className="num pl-3 text-right">{usd(c.invested)}</td>)}<td className="num pl-3 text-right">{usd(pnl.invested)}</td></tr>
          <tr><td className="text-muted">{t('Return, % of invested')}</td>{pnl.columns.map((c) => <td key={c.id} className="num pl-3 text-right">{signedPct(c.pct)}</td>)}<td className="num pl-3 text-right">{signedPct(pnl.pct)}</td></tr>
        </tbody>
      </table>
    </EdgeScrollRow>
  );

  // Income received: the windows of the Fidelity Income card, the 401k's dividends and earnings of the same days
  const inc = useMemo(() => incomeView(txns, accounts, base.ps, 'all', today), [txns, accounts, base.ps, today]);
  const income = SPANS.map((s) => { const [from, to] = spanBounds(s, today); return { s, v: incomeOf((s === 'MTD' ? inc.M : s === 'QTD' ? inc.Q : inc.Y).tax, adpIn(adp.rows, from, to).dividends) }; });

  // Invested over the card's period, per source, then summed
  const period = shownPeriod(merged, pr.mixPeriod);
  const from = period === 'All' ? '' : periodSlice(merged, period)[0]?.date ?? '';
  const put = periodChange(list, from);
  const putOf = (id: string) => put.rows.find((r) => r.id === id);

  // allocations: dollars summed per name over the Fidelity positions and the 401k, percents from the summed dollars
  const words = { taxable: t('Taxable'), free: t('Tax-free'), deferred: t('Tax-deferred') };
  const sheltered = (id: string) => sumUsd(byShelter(accounts).filter((g) => g.id === id).flatMap((g) => g.accounts.map((a) => a.balance ?? 0)));
  const tax = taxTreatment({ taxable: sheltered('taxable'), roth: sheltered('free'), deferred: sheltered('deferred'), k401: { balance: k.balance, invested: k.bySource } }, words);
  const fundName = t('401k');
  const withK401 = (xs: Slice[]) => slicesOf(xs.map((s) => [s.name, s.value] as const).concat([[fundName, k.balance] as const]));
  const types = withK401(fTypes);
  const sectors = withK401(fSectors);
  const fPositions = (xs: Slice[]) => sumUsd(xs.map((s) => s.value));
  // what the slices are checked against: with X-ray on the total of its own calculation
  const fOf = (xs: Slice[]) => (x.view ? x.view.total : fPositions(xs));
  const sliceCheck = (xs: Slice[], of: number) => sameUsd(sumUsd(xs.map((s) => s.value)), of) && whole(xs.map((s) => s.pct));
  const allocHow = (total: number, extra: string) => (
    <><p>{t('Value of a slice = Σ of its dollars over the shown Fidelity accounts and the 401k; % = the slice ÷ Σ of all slices ({total}), worked out again from the summed dollars', { total: usd(total) })}</p><p>{extra}</p></>
  );

  return (
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-combined-summary>
      <BalanceCard id="mix-balance" titleHint={t('Fidelity and the 401k as one balance, with the all-time result and the money put in, and the chart of both together. The ? icon shows every sum')} head="mix" pulse={mark(head?.balance, head?.total)} title={title}
        series={merged} of="mixPeriod" flows={flows} exact={exact} sources={sources} progress={progress} read={read} today={today} value={usd(head?.balance ?? sumUsd([f.balance, k.balance]))}
        lines={<>
          <PnlRows series={merged} of="mixPeriod" flows={flows} exact={exact} read={read} />
          <ChangeRow usd={day.today} pct={day.todayPct} text={t('Today')} />
        </>}
        facts={<>
          {/* Invested first, with its percent, as on Fidelity (owner 2026-12-11) */}
          <FactRow name={t('Invested')} hint={`${t('Fidelity: deposits minus withdrawals; the 401k: contributions, rollovers minus withdrawals')}. ${t('In brackets: how far the balance now is above (green) or below (red) it, the same percent as Total return has. Example: $800 put in and $860 now is +7.50%')}`}><InvestedValue amount={head?.invested ?? null} estimated={false} pct={head?.totalPct ?? null} /></FactRow>
          <ReturnFacts facts={head ? { total: head.total, pct: head.totalPct, dividends: head.incomeKnown ? head.dividends : null, growth: head.incomeKnown ? head.growth : null } : { total: null, pct: null, dividends: null, growth: null }} />
        </>}
        how={<>
          <p><b>{t('Balance')}</b> = {t('Σ Fidelity balances + the 401k')} = {usd(f.balance)} + {usd(k.balance)} = {usd(head?.balance)}</p>
          <p><b>{t('Today')}</b> = {t('Σ today\'s change of the Fidelity accounts')} = {signedUsd(day.today)}; % = {t('today ÷ (balance − today)')}. {t('The 401k is priced once a day after the close: it adds $0 to Today, its balance is in the base of the percent')}</p>
          <p><b>{t('Total return')}</b> = {t('balance − invested')} = {usd(head?.balance)} − {usd(head?.invested)} = {signedUsd(head?.total)}; % = {t('Σ return ÷ Σ invested')} = {signedPct(head?.totalPct)}. {t('Not the average of Fidelity\'s {a} and the 401k\'s {b}', { a: signedPct(f.pct), b: signedPct(k.pct) })}</p>
          <p><b>{t('Invested')}</b>: {t('Fidelity = its balance − its Total return (as on its Summary) = {f}; the 401k = its contributions up to its last balance = {k}', { f: usd(f.invested), k: usd(k.invested) })}</p>
          <p>{t('Cost basis is left out: Fidelity\'s cost basis is the cost of the positions held, the 401k\'s is the money put in; two different things are not summed')}</p>
          <p><b>{t('Chart')}</b>: {t('one line from the first day both sources have a value; each day = the sum of the last known values (the 401k is known at month ends). A period\'s gain is worked out per source from its value on the first day of the period, then summed; % the Modified Dietz way')}</p>
        </>}
        extra={<>
          {(read || head) && <CheckLine ok={!!head && sameUsd(head.balance, f.balance + k.balance) && sameUsd(head.total, (f.total ?? 0) + (k.total ?? 0))}
            text={t('{n} Fidelity accounts + the 401k = the balance; the two Total returns add up', { n: accounts.length })} />}
        </>} />

      <Card id="mix-accounts" titleHint={t("Every shown Fidelity account and the 401k with its balance, its share of the total and today's change (the 401k is priced once a day)")} pulse={mark(rows.rows.map((r) => [r.id, r.balance]))} title={t('Accounts')} how={<>
          <p>{t('Share of a row = its balance ÷ the sum of all the shown balances (Fidelity accounts and the 401k). The 401k is one row: its balance is never cut by Roth, Pre-tax or Employer')}</p><p>{t('Today of a Fidelity account as on its own page; the 401k is priced once a day after the close, so it has no Today')}</p>
        </>}>
        <div className="flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800" data-mix-accounts>
          {rows.rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0 flex-1">{r.a
                ? <><div className="font-medium">{r.a.name}</div><div className="text-xs text-muted"><span title={r.a.number}>{maskAccount(r.a.number)}</span> · {r.a.group}{r.a.type ? ` · ${r.a.type}` : ''}</div></>
                : <><div className="font-medium">{t('ADP 401k')}</div><div className="text-xs text-muted">ADP · 401k</div></>}</div>
              <div className="text-right"><div className="num">{usd(r.balance)}</div>
                <div className="text-xs text-muted">{t('{pct} of the total', { pct: pct(r.pct) })} · {r.a ? <GainLoss usd={r.a.todayGl} pct={r.a.todayGlPct} /> : t('priced once a day')}</div></div>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 py-2 font-semibold"><div>{t('Total')}</div><div className="num">{usd(rows.total)}</div></div>
        </div>
        <CheckLine ok={sameUsd(rows.total, sumUsd([f.balance, k.balance])) && whole(rows.rows.map((r) => r.pct ?? 0))} text={t('the rows add up to the Balance card and to 100%')} />
      </Card>

      <Card id="mix-pnl" titleHint={t('Where the Total return comes from, by kind (interest, dividends, unrealized, realized) and by source. Rows and columns add up to the Total return of the balance card')} pulse={mark(pnl?.total, pnl?.columns.map((c) => c.total))} title={t('Profit and loss by kind')} how={pnl && <>
          <p>{t('Each Fidelity column is the Total return of its accounts as on their Summary. Interest and Dividends: Fidelity\'s investment results of the whole time; Unrealized: the total gain or loss of the positions held; Realized and other: the rest of the column (sales, fees, cash), so the column adds up')}</p>
          <p>{t('Total column = Σ of the row; Total return row = Σ of the column; Return % = the column\'s Total return ÷ its invested, the last cell Σ Total return ÷ Σ invested, never the average of the percents')}</p>
          <p>{t('"--" = the source does not tell that kind; it counts as $0. Qualified and ordinary, short and long term are known only by year (Taxes page), not for the whole time')}</p>
        </>} expand={pnl ? pnlTable(true) : undefined}>
        {pnl ? (
          <>
            {pnlTable(false)}
            <p className="text-xs text-muted">{t('* the 401k\'s growth holds its realized part too: mykplan does not split them')}</p>
            <CheckLine ok={!!head && sameUsd(pnl.total, head.total) && sameUsd(pnl.total, sumUsd(pnl.columns.map((c) => c.total)))} text={t('rows and columns add up to the Total return of the Balance card (balance − invested)')} />
          </>
        ) : <Empty text={read ? t('Needs the Total return of every shown source: Fidelity\'s investment results or its balance history, and a balance of the 401k') : noTxnsText()} name="mix-pnl" />}
      </Card>

      <Card id="mix-income" titleHint={t('Dividends and interest received since the start of the month, quarter and year, Fidelity and the 401k together, split by how each part is taxed')} pulse={mark(income.map((x) => x.v?.total))} title={t('Income received')} how={<>
          <p>{t('Received = the dividends and interest paid into the shown Fidelity accounts + the dividends and earnings of the 401k, in the same calendar window (since the 1st of the month, of the quarter, of the year)')}</p>
          <p>{t('Only what was received is combined: the expected part of the Income card needs pay dates of positions, which only Fidelity has; it stays in the Fidelity card below')}</p>
          <p>{t('By how it is taxed: taxable accounts (qualified, ordinary and interest, not marked yet), Roth accounts tax-free, other retirement accounts tax-deferred, the 401k not taxed while inside the plan')}</p>
        </>}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-4 gap-y-3" data-mix-income>
          {income.map(({ s, v }) => (
            <div key={s} className="flex flex-col gap-0.5 text-xs" data-mix-income-span={s}>
              <div className="text-muted">{s}</div>
              <div className="num text-xl font-semibold">{v ? usd(v.total) : '--'}</div>
              {v && <>
                <div className="flex justify-between gap-2"><span>{t('Taxable')}</span><span className="num">{usd(v.taxable)}</span></div>
                <div className="flex justify-between gap-2 pl-2 text-muted"><span>{t('Qualified')}</span><span className="num">{usd(v.qualified)}</span></div>
                <div className="flex justify-between gap-2 pl-2 text-muted"><span>{t('Ordinary and interest')}</span><span className="num">{usd(v.ordinary)}</span></div>
                {v.unmarked !== 0 && <div className="flex justify-between gap-2 pl-2 text-muted"><span>{t('Not marked yet')}</span><span className="num">{usd(v.unmarked)}</span></div>}
                <div className="flex justify-between gap-2"><span className="gain">{t('Tax-free')}</span><span className="num">{usd(v.taxFree)}</span></div>
                {v.deferred !== 0 && <div className="flex justify-between gap-2"><span>{t('Tax-deferred')}</span><span className="num">{usd(v.deferred)}</span></div>}
                <div className="flex justify-between gap-2"><span>{t('Inside the 401k')}</span><span className="num">{usd(v.k401)}</span></div>
              </>}
            </div>
          ))}
        </div>
        {income.every((x) => x.v === null)
          ? <p className="text-xs text-muted">{t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}</p>
          // two checks, a line each (owner 2026-12-06: "try to use oneliner ... or two lines"): one long line wrapped
          : (
            <div className="flex flex-col gap-1" data-income-checks>
              <CheckLine ok={income.every(({ v }) => !v || sameUsd(v.total, v.taxable + v.taxFree + v.deferred + v.k401))} text={t('taxable + tax-free + tax-deferred + 401k = the total of each period')} />
              <CheckLine ok={income.every(({ v }) => !v || sameUsd(v.taxable, v.qualified + v.ordinary + v.unmarked))} text={t('qualified + ordinary and interest + not marked = taxable')} />
            </div>
          )}
      </Card>

      <Card id="mix-put-in" titleHint={t('The money put in minus taken out over the period of the balance card, per source. A transfer between two shown accounts counts as zero')} pulse={mark(read && put.flows, period)} title={t('Invested')} how={<>
          <p>{t('The period of the Balance card. Per source: Σ deposits − Σ withdrawals after its value on the first day of the period up to its last value, then summed; a transfer between two shown accounts is −X on one and +X on the other, so it nets to $0')}</p>
        </>} tools={<span className="text-xs text-muted">{period === 'All' ? t('All') : periodLabel(period)}</span>}>
        {!read ? <Empty text={noTxnsText()} name="mix-put-in" /> : <>
        <div className="flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800" data-mix-put-in>
          {[{ id: 'fidelity', name: 'Fidelity', sub: t('deposits − withdrawals; transfers between shown accounts net to $0') }, { id: 'k401', name: t('ADP 401k'), sub: t('your and the employer\'s contributions') }].map((x) => (
            <div key={x.id} className="flex items-center justify-between gap-3 py-2"><div><div className="font-medium">{x.name}</div><div className="text-xs text-muted">{x.sub}</div></div><div className="num">{signedUsd(putOf(x.id)?.flows ?? 0)}</div></div>
          ))}
          <div className="flex items-center justify-between gap-3 py-2 font-semibold"><div>{t('Total')}</div><div className="num">{signedUsd(put.flows)}</div></div>
        </div>
        <CheckLine ok={sameUsd(put.flows, sumUsd([putOf('fidelity')?.flows ?? 0, putOf('k401')?.flows ?? 0]))} text={t('the sources add up to the money the Balance card sets aside for the period')} />
        </>}
      </Card>

      {/* one Allocation plate, a tab per cut; each keeps its own check line and how it is counted (owner 2026-12-21) */}
      <AllocationCard id="mix-allocation" pulse={mark(withK401(base.sectors), withK401(base.types), tax)} xray={x} tabs={[
        { key: 'sector', name: t('Sector'), slices: sectors, how: allocHow(sumUsd([fOf(base.sectors), k.balance]), t('The 401k fund has no sector split, so it is its own slice and is not hidden inside Other; the Fidelity slices keep their dollars and their percents get smaller')), below: <>
        <CheckLine ok={sliceCheck(sectors, sumUsd([fOf(base.sectors), k.balance]))} text={t('slices add up to the Fidelity positions + the 401k and to 100%')} />
        </> },
        { key: 'type', name: t('Security type'), slices: types, how: allocHow(sumUsd([fOf(base.types), k.balance]), t('The 401k fund is its own slice: its whole value')), below: <>
        <CheckLine ok={sliceCheck(types, sumUsd([fOf(base.types), k.balance]))} text={t('slices add up to the Fidelity positions + the 401k and to 100%')} />
        </> },
        { key: 'tax', name: t('Tax treatment'), slices: tax, plain: true, how: allocHow(sumUsd([f.balance, k.balance]), t('Taxable: the taxable accounts; tax-free later: the Roth accounts + the 401k\'s Roth part; taxed when taken out: the other retirement accounts + the 401k\'s pre-tax and employer parts. The 401k\'s balance is cut by the money each of its sources put in, the last part takes the rounding')), below: <>
        <CheckLine ok={sliceCheck(tax, sumUsd([f.balance, k.balance]))} text={t('slices add up to the balance and to 100%')} />
        </> },
      ]} />
    </div>
  );
});

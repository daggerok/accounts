/// <reference lib="esnext" />
import type { Account, Dataset } from '../../shared/model';
import { ACCOUNT_SORTS, movers, ofKind, payoutTotal, sortAccounts, sortDividends, yieldNote, DIV_CHIPS, DIV_WINDOWS, DIV_WHEN, PAST_WINDOWS, windowStart, divChips, divSizeOf, setDivSize, toggleDivChip, type AccountSort, type DivChip } from '../app/derive';
import { MOVERS_MAX, accountBetas, dividendsView, incomeView, summaryBase } from '../app/summary';
import { BalanceChart, PnlRows } from './BalanceChart';
import { BalanceHead, ChangeRow, FactRow, ReturnFacts } from './BalanceHead';
import { fidelityFacts, fidelityFlows, fidelityPnl, paidIn, returnFacts } from '../app/pnl';
import { periodGain } from '../../shared/history';
import { animate } from './animate';
import { memo, useMemo } from 'react';
import { GainLoss } from './GainLoss';
import { Toggle } from './Toggle';
import { KindFilter } from './KindFilter';
import { OrderPills, Pills } from './Pills';
import { useFitRows } from './useFitRows';
import { AccountBeta } from './BetaBreakdown';
import { Card } from './Card';
import { Movers, MoversBig } from './Movers';
import { Allocation, AllocationBig, ViewSwitch } from './Allocation';
import { DividendsTable } from './DividendsTable';
import { RangeTable } from './RangeTable';
import { prefs, setPrefs } from '../app/prefs';
import { useStore } from './useStore';
import { transactions } from '../app/data';
import { shareOf, taxLines, taxableOf, type IncomeTax, type TaxLine as TaxLineKey } from '../app/income-tax';
import { IncomeTaxLine } from './IncomeTaxLine';
import { QualifiedTag } from './QualifiedTag';
import { useSymbolTax, useTaxSide } from './useSymbolTax';
import { upcomingTax } from '../app/upcoming-tax';
import { TaxSplit } from './TaxSplit';
import { PastDividends } from './PastDividends';
import { paidDividends, paidTax, pastBy, sortPaid } from '../app/paid-dividends';
import { INCOME_SPANS, shownSpans, type Span } from '../app/spans';
import { SpanPills } from './SpanPills';
import { pulseKey, type PulseMark } from '../app/pulse';
import { HeadGroup } from './HeadGroup';
import { lang, t } from '../app/i18n';
import { maskAccount, pct, qty, signedUsd, siteDate, usd, usd0 } from './format';

// the Income tiles' and chips' words: received this month / the month's total
const INCOME_NAME = (): Partial<Record<Span, string>> => ({ MTD: t('MTD / M'), QTD: t('QTD / Q'), YTD: t('YTD / Y') });

// one tax line of an Income tile: its words, the dollars, the share and how it is counted
function TaxLine({ line, tax, received }: { line: TaxLineKey; tax: IncomeTax | null; received: number | null }) {
  const marked = tax ? tax.qualified + tax.ordinary : 0;
  const taxable = tax ? taxableOf(tax) : null;
  switch (line) {
    case 'free': return <IncomeTaxLine line={line} name={t('Tax-free')} usd={tax && tax.free} share={tax && shareOf(tax.free, received ?? 0)} hint={t('Paid into Roth, HSA and 529 accounts: no tax on it. The share is of Received')} />;
    case 'deferred': return <IncomeTaxLine line={line} name={t('Tax-deferred')} usd={tax && tax.deferred} share={tax && shareOf(tax.deferred, received ?? 0)} hint={t('Paid into traditional IRA and other retirement accounts: taxed only when taken out. The share is of Received')} />;
    case 'taxable': return <IncomeTaxLine line={line} name={t('Taxable')} usd={taxable} share={tax && shareOf(taxable ?? 0, received ?? 0)} hint={t('Paid into the taxable accounts: Qualified, Ordinary, Interest and Not yet defined together. The share is of Received')} />;
    case 'qualified': return <IncomeTaxLine sub line={line} name={t('Qualified')} usd={tax && tax.qualified} share={tax && shareOf(tax.qualified, marked)} hint={t("Taxable dividends Fidelity's tax info marks qualified: taxed at the lower long-term rate. The share is of the taxable dividends Fidelity has marked, Qualified and Ordinary together; preliminary until the 1099")} />;
    case 'ordinary': return <IncomeTaxLine sub line={line} name={t('Ordinary')} usd={tax && tax.ordinary} share={tax && shareOf(tax.ordinary, marked)} hint={t("Taxable dividends Fidelity's tax info marks non-qualified: taxed as ordinary income. The share is of the taxable dividends Fidelity has marked, Qualified and Ordinary together; preliminary until the 1099")} />;
    case 'interest': return <IncomeTaxLine sub line={line} name={t('Interest')} usd={tax && tax.interest} hint={t('Interest in the taxable accounts: taxed as ordinary income')} />;
    case 'unmarked': return <IncomeTaxLine sub line={line} name={t('Not yet defined')} usd={tax && tax.unmarked} hint={t("Taxable dividends Fidelity's tax info does not list yet: it marks a payment some days after it, so they move to Qualified or Ordinary later")} />;
  }
}

// the words of an Income tile: what the big number is, the average line (the year has none) and their tooltips
interface IncomeWords { received: string; receivedHint: string; average: string; averageHint: string }
const INCOME_TILE = (): Record<'M' | 'Q' | 'Y', IncomeWords> => ({
  M: { received: t('Received this month'), receivedHint: t('Dividends and interest paid into the shown accounts since the 1st of the month, from the transactions history'), average: t('Average month'), averageHint: t("Fidelity's estimate of the yearly income at today's holdings, divided by 12. Months when the quarterly payers pay (March, June, September, December for most) are above it, the others below") },
  Q: { received: t('Received this quarter'), receivedHint: t('Dividends and interest paid into the shown accounts since the quarter began, from the transactions history'), average: t('Average quarter'), averageHint: t("Fidelity's estimate of the yearly income at today's holdings, divided by 4") },
  Y: { received: t('Received this year'), receivedHint: t('Dividends and interest paid into the shown accounts since January 1, from the transactions history'), average: '', averageHint: '' },
});

// a line of tickers in one colour, the commas plain
function Tickers({ symbols, tone, title }: { symbols: string[]; tone: 'gain' | 'loss'; title: string }) {
  return (
    <div title={title} data-tickers={tone}>
      {Array.from(new Set(symbols)).map((s, i) => <span key={s}>{i > 0 && <span className="text-slate-400">, </span>}<span className={`${tone} font-medium`}>{s}</span></span>)}
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="text-sm text-slate-500 dark:text-slate-400">{text}</p>;

// Summary: cards of information like the Fidelity summary page, for the chosen scope, each card a Card (Card.tsx)
// `title`: the name of what is shown (All accounts, a group, the accounts chosen), the Balance card's title; `today`: the
// owner's date (localToday) from App, so the numbers move to the next day on App's first draw after midnight, as before
// Memoised with stable props from App (the accounts under useMemo, the rest strings), so a status message of the script
// or a line of the Sheets log, which draw App again, do not draw the cards again; each part of the numbers is worked out
// again only when its own inputs change (app/summary.ts)
export const Summary = memo(function Summary({ ds, accounts, title, titleHint, today }: { ds: Dataset; accounts: Account[]; title: string; titleHint?: string; today: string }) {
  // the words follow the language on their own: App drawing again no longer draws this
  useStore(lang);
  const pr = useStore(prefs);
  const txns = useStore(transactions);
  const { tot, ps, n52, sectors, types, balance } = useMemo(() => summaryBase(ds, accounts), [ds, accounts]);
  // the money put in or taken out of the shown accounts, and the head's facts: Total return = the all-time P&L,
  // Dividends = paid in, Growth = the rest (app/pnl.ts)
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const flows = useMemo(() => fidelityFlows(ds.history, numbers, txns?.rows ?? []), [ds.history, numbers, txns]);
  // Fidelity's own investment results when read (shared/performance.ts), else the estimate from the history
  const exact = useMemo(() => fidelityPnl(ds.performance, numbers), [ds.performance, numbers]);
  const facts = useMemo(() => fidelityFacts(ds.performance, numbers) ?? returnFacts(periodGain(balance, flows, 'All'), paidIn(txns, numbers, today)), [ds.performance, balance, flows, txns, numbers, today]);
  const moverPs = useMemo(() => ofKind(ps, pr.moversOf), [ps, pr.moversOf]);
  // on a big screen the movers and the dividends show as many rows as fit above the footer (useFitRows)
  const [moversBox, moversN] = useFitRows(5, MOVERS_MAX, 2, `${pr.moversBy}-${pr.moversOf}-${moverPs.length}`, 2);
  const m = useMemo(() => movers(moverPs, moversN, pr.moversBy), [moverPs, moversN, pr.moversBy]);
  const mBig = useMemo(() => movers(moverPs, MOVERS_MAX, pr.moversBy), [moverPs, pr.moversBy]);
  const sortName: Record<AccountSort, string> = { mine: t('My order'), value: t('Value'), todayUsd: t("Today's $"), todayPct: t("Today's %"), totalUsd: t('Total $'), totalPct: t('Total %'), beta: 'β' };
  const betas = useMemo(() => accountBetas(ps, accounts, ds.betas), [ps, accounts, ds.betas]);
  const shownAccounts = useMemo(() => sortAccounts(accounts, pr.accountSort, (n) => betas.get(n)?.beta ?? undefined), [accounts, pr.accountSort, betas]);
  // sorted by Total $ or Total %: each account shows its total gain or loss, not today's (owner 2026-11-25)
  const totalView = pr.accountSort === 'totalUsd' || pr.accountSort === 'totalPct';
  const { ps: divPs, until: divsUntil, divs: divsFound } = useMemo(() => dividendsView(ps, pr.dividendsOf, pr.dividendsWindow, today), [ps, pr.dividendsOf, pr.dividendsWindow, today]);
  // in the chosen order: one or several of dollars, yield, frequency, ex date, pay date (app/derive.ts sortDividends)
  const divs = useMemo(() => sortDividends(divsFound, pr.dividendsSort, today), [divsFound, pr.dividendsSort, today]);
  const sideOf = useTaxSide();
  const divTax = useMemo(() => upcomingTax(divs, divPs, accounts, sideOf), [divs, divPs, accounts, sideOf]);
  // the Past side (owner 2026-12-02): MTD, 1M, QTD, 1Q back to today; the date chips of the order say which date puts a
  // dividend in (app/paid-dividends.ts pastBy)
  const past = pr.dividendsWhen === 'past';
  const pastFrom = windowStart(today, pr.dividendsPastWindow);
  const symbolSide = useMemo(() => { const held = new Map(ps.map((p) => [p.symbol, p] as [string, typeof p])); return (s: string) => sideOf(held.get(s) ?? { symbol: s, description: '' }); }, [ps, sideOf]);
  const pastArgs = [txns?.rows ?? [], accounts, ps, pr.dividendsOf, pastFrom, today, pastBy(pr.dividendsSort), symbolSide] as const;
  const pastRows = useMemo(() => (past ? sortPaid(paidDividends(...pastArgs), pr.dividendsSort, today) : []), [past, ...pastArgs, pr.dividendsSort]);
  const pastTax = useMemo(() => (past ? paidTax(...pastArgs) : []), [past, ...pastArgs]);
  const divChipName: Record<DivChip, string> = { size: t('Dividends'), frequency: t('Frequency'), exDate: t('Ex. date'), payDate: t('Payout date') };
  const divSize = divSizeOf(pr.dividendsSort, pr.dividendsSize);
  // the order pills: on their own line in the card, and in the full view before the periods (owner 2026-11-27: "we must
  // have them to see to the left before existing chips"); there the table keeps this order until a column is sorted
  // Dividends is one order chip (derive.ts DivChip); the line under the title's: how far ahead (a choice of one) on the
  // left, the order chips on the right (owner 2026-12-01: "intervals move below"); the unit $ or % is the % $ switch by ⤢
  const divOrder = (className: string) => (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${className}`} data-div-order>
      {/* Upcoming or Past (owner 2026-12-02), then how far: ahead DTM 1M DTQ 1Q, back MTD 1M QTD 1Q; each side keeps its own */}
      <div className="flex flex-wrap items-center gap-2" data-div-when>
        <Pills items={DIV_WHEN} value={pr.dividendsWhen} label={t('Upcoming or past dividends')} labelOf={(w) => (w === 'past' ? t('Past') : t('Upcoming'))}
          onChange={(w) => animate(() => setPrefs({ dividendsWhen: w }))} />
        {past
          ? <Pills items={PAST_WINDOWS} value={pr.dividendsPastWindow} label={t('Dividends since')} labelOf={(w) => w} onChange={(w) => animate(() => setPrefs({ dividendsPastWindow: w }))} />
          : <Pills items={DIV_WINDOWS} value={pr.dividendsWindow} label={t('Ex-dividend dates until')} labelOf={(w) => w} onChange={(w) => animate(() => setPrefs({ dividendsWindow: w }))} />}
      </div>
      <OrderPills items={DIV_CHIPS} value={divChips(pr.dividendsSort)} label={t('Sort dividends by')} labelOf={(k) => divChipName[k]} className="ml-auto justify-end"
        onToggle={(k) => animate(() => { const p = prefs.get(); setPrefs({ dividendsSort: toggleDivChip(p.dividendsSort, k, divSizeOf(p.dividendsSort, p.dividendsSize)) }); })} />
    </div>
  );
  // how each ticker's dividends were taxed this year, and the year's dollars of the shown accounts (shared/tax.ts)
  // the word after a ticker, the same rule as the ⤢ table's Qualified column (useSymbolTax)
  const symbolTaxOf = useSymbolTax(accounts, ps);
  const taxTag = (p: Parameters<typeof symbolTaxOf>[0]) => <QualifiedTag {...symbolTaxOf(p)} className="ml-2" />;
  const [divsBox, divsN] = useFitRows(8, past ? pastRows.length : divs.length, 1, `${pr.dividendsWhen}-${pr.dividendsWindow}-${pr.dividendsPastWindow}-${pr.dividendsOf}-${past ? pastRows.length : divs.length}`, 3);
  // Fidelity's annual estimate: the accounts' own for All (cash interest in it), the positions' sum for ETFs or Stocks
  const { Y: incY, Q: incQ, M: incM, estAnnual } = useMemo(() => incomeView(txns, accounts, ps, pr.incomeOf, today, tot.estAnnualIncome), [txns, accounts, ps, pr.incomeOf, today, tot.estAnnualIncome]);
  // the tax lines every Income tile shows, the same for all of them so their rows stay level (app/income-tax.ts)
  const taxRows = useMemo(() => taxLines(accounts, [incM, incQ, incY].map((v) => v.tax).filter((x): x is IncomeTax => x !== null)), [accounts, incM, incQ, incY]);
  // each card's numbers and the data version they came from: a card glows when new data changed it (app/pulse.ts)
  // the positions' read time for the cards made of positions; Income also waits for the transactions (app/pulse.ts loading)
  const mark = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: ds.builtAt, site: 'fidelity' });
  const markTx = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: `${ds.builtAt}|${txns?.at ?? ''}`, site: 'fidelity' });

  return (
    // the space between cards equals the space from the screen edge to the navbar: 16 px, 24 px from lg (owner 2026-11-24)
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-summary>
      {/* the last card of a column keeps its bottom margin; the negative one of this box takes it back, so the page ends
          at the cards and the footer alone is the gap under them */}
      <Card id="balance" pulse={mark(tot.balance, tot.todayGl, tot.cash)} title={title} titleHint={titleHint} expand={<BalanceChart series={balance} flows={flows} exact={exact} big />}>
        {/* the balance with Today and the P&L lines on the left, the facts on the right (BalanceHead); every P&L sets the
            deposits and transfers aside (app/pnl.ts; owner 2026-11-30: "no needs to see a balance change Fidelity") */}
        <BalanceHead id="fidelity" value={usd(tot.balance)}
          lines={<>
            <ChangeRow usd={tot.todayGl} pct={tot.todayGlPct} text={t('Today')} />
            <PnlRows series={balance} flows={flows} exact={exact} />
          </>}
          facts={<>
            <ReturnFacts facts={facts} />
            <FactRow name={t('Cost basis')}>{usd(tot.costBasis)}</FactRow>
            <FactRow name={t('Cash (core)')}>{usd(tot.cash)}</FactRow>
            {tot.pending !== 0 && <FactRow name={t('Pending activity')} hint={t('Not settled yet: buys, sells and transfers in progress')}>{signedUsd(tot.pending)}</FactRow>}
          </>} />
        <BalanceChart series={balance} flows={flows} exact={exact} />
      </Card>

      {/* the ETFs Stocks chips in the middle, the % $ switch by ⤢: a choice of one and a set of chips stand apart, the
          same on Upcoming dividends (owner 2026-12-01: "separate options and multiselections", "switch these buttons groups") */}
      <Card id="movers" pulse={mark(m.top.map((p) => [p.symbol, p.lastPrice]), m.bottom.map((p) => [p.symbol, p.lastPrice]))} title={t('Your top and bottom movers')}
        lead={<HeadGroup place="middle" name="movers-of"><KindFilter value={pr.moversOf} label={t('Movers of')} onChange={(v) => animate(() => setPrefs({ moversOf: v }))} /></HeadGroup>}
        tools={<Toggle value={pr.moversBy} label={t('Sort movers by')} a={{ value: 'pct', text: '%', title: t('Movers by %') }} b={{ value: 'usd', text: '$', title: t('Movers by $') }}
          onChange={(v) => animate(() => setPrefs({ moversBy: v }))} />} expand={(
        <div className="grid gap-6 md:grid-cols-2"><div><h3 className="mb-1 text-sm font-semibold gain">{t('Top')}</h3><MoversBig list={mBig.top} by={pr.moversBy} /></div><div><h3 className="mb-1 text-sm font-semibold loss">{t('Bottom')}</h3><MoversBig list={mBig.bottom} by={pr.moversBy} /></div></div>
      )}>
        <div ref={moversBox}>{m.top.length || m.bottom.length ? <Movers lists={[m.top, m.bottom]} at="card" /> : <Empty text={t('No price changes yet today')} />}</div>
      </Card>

      {/* the order as pills in one row on the right of the title row (owner 2026-11-24: buttons in line, like Fidelity's
          1M YTD 1Y 3Y; then "move to the right" for some air after the title); on a narrow card they wrap under it */}
      <Card id="accounts" pulse={mark(shownAccounts.map((a) => [a.number, a.balance, a.todayGl]))} title={t('Accounts')} tools={(
        <Pills items={ACCOUNT_SORTS} value={pr.accountSort} label={t('Sort accounts by')} labelOf={(k) => sortName[k]} className="justify-end"
          onChange={(k) => animate(() => setPrefs({ accountSort: k }))} />
      )}>
        <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
          {shownAccounts.map((a) => (
            <div key={a.number} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0 flex-1"><div className="font-medium">{a.name}</div><div className="text-xs text-slate-500 dark:text-slate-400"><span title={a.number}>{maskAccount(a.number)}</span> · {a.group}{a.type ? ` · ${a.type}` : ''}</div></div>
              <div className="text-right"><div className="num">{usd(a.balance)}</div><div className="text-xs" title={totalView ? t('Total gain/loss') : t("Today's gain/loss")}>{totalView ? <GainLoss usd={a.totalGl} pct={a.totalGlPct} /> : <GainLoss usd={a.todayGl} pct={a.todayGlPct} />}</div></div>
              {/* the account's beta from its positions' sizes, the right-most column (owner 2026-11-25); 1.17β with the
                  covered share under it instead of the word Beta (owner 2026-11-26), a click opens where it comes from.
                  A fixed width keeps the amounts column aligned from row to row */}
              <div className="w-11 shrink-0 text-right" data-beta-cell><AccountBeta name={a.name} breakdown={betas.get(a.number)!} /></div>
            </div>
          ))}
        </div>
      </Card>

      {/* like Movers (owner 2026-12-01: "this is inconsistent"): ETFs Stocks in the middle, the % $ switch of the Dividends
          order chip by ⤢, how far ahead on the line below (MTD by default) */}
      <Card id="dividends" pulse={past ? markTx(pastRows.map((r) => [r.u.symbol, r.u.payout, r.due])) : mark(divs.map((p) => [p.symbol, p.payout, p.exDate]))} title={past ? t('Past dividends') : t('Upcoming dividends')}
        lead={<HeadGroup place="middle" name="div-of"><KindFilter value={pr.dividendsOf} label={t('Ex-dividend dates of')} onChange={(v) => animate(() => setPrefs({ dividendsOf: v }))} /></HeadGroup>}
        tools={<Toggle value={divSize === 'yield' ? 'pct' : 'usd'} label={t('Dividends in')} a={{ value: 'pct', text: '%', title: t('Dividends in %') }} b={{ value: 'usd', text: '$', title: t('Dividends in $') }}
          onChange={(v) => animate(() => { const k = v === 'pct' ? 'yield' : 'payout'; const p = prefs.get(); setPrefs({ dividendsSize: k, dividendsSort: setDivSize(p.dividendsSort, k) }); })} />}
        bigTools={divOrder('')}
        expand={past ? <PastDividends rows={pastRows} tax={pastTax} taxTag={taxTag} since={pastFrom} /> : <DividendsTable rows={divs} ps={divPs} accounts={shownAccounts} />}>
        {/* the order on its own line under the title's line (owner 2026-11-27: the periods and the kinds stay beside the
            title as they were, this line goes right under them): Dividends $ on the right is the default; several may
            be chosen, the next one orders what the first left equal. It stays with no dividends in the window, like ⤢
            (owner 2026-11-30: every control always shown, "so our plates will jump less") */}
        {divOrder('mb-1')}
        {past ? <PastDividends rows={pastRows} tax={pastTax} n={divsN} box={divsBox} taxTag={taxTag} since={pastFrom} /> : divs.length ? (
          <>
          <div ref={divsBox} className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {divs.slice(0, divsN).map((p) => (
              <div key={p.symbol} className="flex items-center justify-between gap-3 py-1.5 text-sm" data-fit-row>
                {/* the ticker with its yield a year and payments a year (owner 2026-11-27: "AU 5.59% / 4"), both dates on the line
                    under it (owner 2026-11-24) */}
                <div className="min-w-0"><div><span className="font-semibold">{p.symbol}</span>{yieldNote(p) && <span className="num ml-2 text-xs text-slate-500 dark:text-slate-400" title={t('Yield a year / payments a year')} data-yield-note>{yieldNote(p)}</span>}{taxTag(p)}</div><div className="text-xs text-slate-500 dark:text-slate-400">{t('ex date: {ex} pay date: {pay}', { ex: siteDate(p.exDate), pay: siteDate(p.payDate) })}</div></div>
                <div className="text-right">
                  <div className="num font-medium">{p.payout !== undefined ? usd(p.payout) : p.paymentFrequency ?? ''}</div>
                  {p.dividendAmount !== undefined && <div className="num text-xs text-slate-500 dark:text-slate-400">{t('{shares} × {amount}', { amount: usd(p.dividendAmount), shares: qty(p.shares) })}</div>}
                </div>
              </div>
            ))}
            {/* the total at the bottom, as the last row (owner 2026-11-27; it was the first since 2026-11-24) */}
            {/* DRIP only in the ⤢ table (owner 2026-11-24: "hide DRIP on plate and show only in zoomed view") */}
            {/* its second line: the total by tax, only the parts with money (owner 2026-12-02, app/upcoming-tax.ts) */}
            <div className="py-1.5 text-sm" data-dividends-total>
              <div className="flex items-center justify-between gap-3">
                <div><span className="font-semibold">{t('Total')}</span> <span className="text-xs text-slate-500 dark:text-slate-400">{t('{n} payouts', { n: divs.length })}</span></div>
                <div className="num font-semibold">{usd(payoutTotal(divs))}</div>
              </div>
              <TaxSplit parts={divTax} />
            </div>
          </div>
          </>
        ) : <Empty text={t('No ex-dividend dates until {date}', { date: siteDate(divsUntil) })} />}
      </Card>

      <Card id="near52" pulse={mark(n52.highs.map((p) => p.symbol), n52.lows.map((p) => p.symbol))} title={t('Near a 52-week high or low')} expand={<RangeTable highs={n52.highs} lows={n52.lows} />}>
        {n52.highs.length || n52.lows.length ? (
          <div className="flex flex-col gap-2 text-sm">
            {/* no High: and Low: words (owner 2026-11-24): the tickers near a high are green, near a low red */}
            {n52.highs.length > 0 && <Tickers symbols={n52.highs.map((p) => p.symbol)} tone="gain" title={t('Near its 52-week high')} />}
            {n52.lows.length > 0 && <Tickers symbols={n52.lows.map((p) => p.symbol)} tone="loss" title={t('Near its 52-week low')} />}
          </div>
        ) : <Empty text={t('Nothing within 3% of its 52-week high or low')} />}
      </Card>

      <Card id="sector" pulse={mark(sectors.map((x) => [x.name, x.value]))} title={t('Sector allocation')} tools={<ViewSwitch id="sector" />} expand={<AllocationBig id="sector" slices={sectors} />}><Allocation id="sector" slices={sectors} /></Card>
      <Card id="type" pulse={mark(types.map((x) => [x.name, x.value]))} title={t('Security type allocation')} tools={<ViewSwitch id="type" />} expand={<AllocationBig id="type" slices={types} />}><Allocation id="type" slices={types} /></Card>
      {/* MTD / M | QTD / Q | YTD / Y, the shortest first (owner 2026-11-30: "use proper order MTD QTD YTD All time"): each is meant to show received so far / the total of the current
          calendar year, quarter and month (received and still to come), with a bar of the received share. Received so far
          is `--` and the bar an empty track until the transactions history is read; the total is the dividends from each
          position's pay date stepped by its frequency (incomeIn); Fidelity's own annual estimate in the bottom line */}
      {/* which of the three show: the span chips on their own in the middle between the title and ETFs Stocks (owner
          2026-12-01: "Multiselections MTD/M QTD/Q YTD/Y chips so we will control what we wanna see", "these should be
          viewed separately ... in a middle"); on a phone a line of their own under the title's, at the right edge like
          every line of chips */}
      <Card id="income" pulse={markTx(incM, incQ, incY)} title={t('Income')}
        lead={<SpanPills place="middle" value={pr.incomeSpans} of={INCOME_SPANS} labelOf={(s) => INCOME_NAME()[s] ?? s} label={t('Time spans of the card')} onChange={(v) => animate(() => setPrefs({ incomeSpans: v }))} />}
        tools={<KindFilter value={pr.incomeOf} label={t('Income of')} onChange={(v) => animate(() => setPrefs({ incomeOf: v }))} />}>
        {/* the shown tiles side by side in equal columns, every line of a tile level with the same line of the others
            (subgrid rows): a label that wraps moves the whole row down, never one tile; a column is never narrower than a
            big number, so on a phone the year goes under the month (owner 2026-11-24: "values without ..."); the
            expected total is in whole dollars. No row gap (a subgrid takes it between its own lines): the label's top
            padding parts the wrapped tiles, the -mt-3 takes it back on the first row */}
        <div className="-mt-3 grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-4" data-income>
          {shownSpans(pr.incomeSpans, INCOME_SPANS).map((span) => ({ key: span[0]!, words: INCOME_TILE()[span[0] as 'M' | 'Q' | 'Y'], v: span === 'MTD' ? incM : span === 'QTD' ? incQ : incY })).map(({ key, words, v }) => (
            // received so far is a fact only the transactions history gives (owner 2026-11-24: the estimate from today's
            // shares overstated it): -- until it is read; the expected total is received + still to come at today's
            // holdings. Every line says in words what its number is, and its tooltip how it is counted (owner 2026-12-02:
            // "make the Income labels clearer with tooltips")
            <div key={key} className="grid grid-rows-subgrid" style={{ gridRow: `span ${6 + taxRows.length}` }} data-income-period={key}>
              <div className="pt-3 text-xs text-slate-500 dark:text-slate-400" title={words.receivedHint}>{words.received}</div>
              <div className="num whitespace-nowrap">{v.received === null
                ? <span className="text-xl font-semibold text-slate-400 sm:text-2xl" title={t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}>--</span>
                : <span className="text-xl font-semibold sm:text-2xl" title={words.receivedHint}>{usd(v.received)}</span>}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400" title={t('Expected for the whole period: received so far plus {coming} still to come from the positions held today, by their next pay dates', { coming: usd(v.coming) })} data-income-expected>{t('of {total} expected', { total: usd0(v.planned) })}</div>
              {/* progress of the facts towards the expected total */}
              <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800" title={t('The share of the expected total already received')}><div className="h-1.5 rounded-full transition-[width] duration-300" style={{ width: `${v.received !== null && v.planned > 0 ? Math.min(100, (v.received / v.planned) * 100) : 0}%`, background: 'var(--brand)' }} /></div>
              {/* the average first, then the share of the balance (owner 2026-11-24); the year has no average, an empty
                  line keeps its share level with the others */}
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400" title={words.averageHint}>{words.average ? <>{words.average}: <span className="num">{usd(estAnnual / (key === 'Q' ? 4 : 12))}</span></> : '\u00a0'}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400" title={t('The expected total of the period divided by the balance of the shown accounts today')}>{tot.balance > 0 ? t('Expected = {pct} of the balance', { pct: pct((v.planned / tot.balance) * 100) }) : ''}</div>
              {/* the received money by tax (owner 2026-12-02: "separate off of this tax free and then qualified/non
                  qualified will be more significant ... for all sections in income plate"): the sheltered parts and
                  Taxable as shares of Received, Qualified and Ordinary as shares of the taxable dividends Fidelity has
                  marked, so the two add up to 100% */}
              {taxRows.map((line, i) => <div key={line} className={i === 0 ? 'mt-2' : ''}><TaxLine line={line} tax={v.tax} received={v.received} /></div>)}
            </div>
          ))}
        </div>
        {/* with no fact in any period the reason and the next step show once under the tiles: the tooltip of -- is
            invisible on a touch screen */}
        {incY.received === null && incQ.received === null && incM.received === null && (
          <p className="text-xs text-slate-500 dark:text-slate-400" data-income-hint>{t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}</p>
        )}
      </Card>
    </div>
  );
});

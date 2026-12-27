/// <reference lib="esnext" />
import type { Account, Dataset, Position } from '../../shared/model';
import { Tickers } from './Tickers';
import { cardDistance } from '../app/ranges-view';
import { ACCOUNT_SORTS, glLastOf, sortAccounts, type AccountSort } from '../app/account-order';
import { accountsTotal, movers, ofKind } from '../app/derive';
import { payoutTotal, sortDividends, upcomingEarnings, yieldNote, windowStart } from '../app/dividends';
import { type MedianSpan } from '../app/income';
import { MOVERS_MAX, accountBetas, portfolioBeta, dividendsView, incomeView, summaryBase } from '../app/summary';
import { PnlRows } from './BalanceChart';
import { BalanceCard } from './BalanceCard';
import { ChangeRow, FactRow, ReturnFacts } from './BalanceHead';
import { estimateFacts, fidelityFacts, fidelityPnl, flowsOf, paidIn } from '../app/pnl';
import { investedRows, investedTotal, moneyMoves, suspectRows } from '../app/invested';
import { InvestedCard } from './InvestedCard';
import { InvestedValue } from './InvestedValue';
import { flowsRead } from '../app/growth';
import { animate } from './animate';
import { useMemo } from 'react';
import { Toggle } from './Toggle';
import { KindFilter } from './KindFilter';
import { useFitRows } from './useFitRows';
import { AccountBeta, AccountsBetaCell } from './BetaBreakdown';
import { GainLoss } from './GainLoss';
import { AccountName, AccountRow, AccountsHead, AccountsTable } from './AccountRow';
import { Card } from './Card';
import { Placed, SummaryColumns } from './SummaryColumns';
import { TrCheck } from './TrCheck';
import { showTrCheck } from '../app/tr-check';
import { Movers, MoversBig } from './Movers';
import { AllocationCard } from './AllocationCard';
import { EarningsRows } from './EarningsRows';
import { DividendsTable } from './DividendsTable';
import { RangeTable } from './RangeTable';
import { setPrefs } from '../app/prefs';
import { useCloseOf } from './useCloseOf';
import { usePrefs, useStore } from './useStore';
import { useXray } from './useXray';
import { xraySlices } from '../app/xray';
import { dividendHistory, transactions } from '../app/data';
import { taxLines, type IncomeTax } from '../app/income-tax';
import { IncomeTaxBar, IncomeTaxRow } from './IncomeTaxSplit';
import { PeriodTiles } from './PeriodTiles';
import { QualifiedTag } from './QualifiedTag';
import { useSymbolTax, useTaxSide } from './useSymbolTax';
import { upcomingTax } from '../app/upcoming-tax';
import { TaxSplit } from './TaxSplit';
import { PastDividends } from './PastDividends';
import { paidDividends, paidTax, pastBy, sortPaid } from '../app/paid-dividends';
import { INCOME_SPANS, shownSpans, type Span } from '../app/spans';
import { SpanPills } from './SpanPills';
import { pulseKey, type PulseMark } from '../app/pulse';
import { Empty } from './Empty';
import { FillBar } from './FillBar';
import { HeadGroup } from './HeadGroup';
import { upcomingControls } from './UpcomingControls';
import { PHONE_QUERY, useMedia } from './useMedia';
import { lang, t } from '../app/i18n';
import { maskAccount, pct, qty, signedUsd, siteDate, usd, usd0 } from '../app/format';
import { TickerButton } from './TickerButton';
import { memoWords } from './memoWords';
import { PayoutLines } from './PayoutLines';

// the Income tiles' and chips' words: received this month / the month's total
const INCOME_NAME = (): Partial<Record<Span, string>> => ({ MTD: t('MTD / M'), QTD: t('QTD / Q'), YTD: t('YTD / Y') });

// the words of an Income tile: the period of the estimated total after the big number (owner 2026-12-02: "... expected
// monthly ... so we will have -1 line", then "instead of expected we can use estimated as shorter version of it: est."), the median line (of the finished months, quarters or years since the first payment, incomeMedian; empty before
// one is finished) and their tooltips
interface IncomeWords { expected: string; receivedHint: string; median: string; periods: string }
const INCOME_TILE = (): Record<MedianSpan, IncomeWords> => ({
  M: { expected: t('est. monthly'), receivedHint: t('Dividends and interest paid into the shown accounts since the 1st of the month, from the transactions history'), median: t('Median month'), periods: t('months') },
  Q: { expected: t('est. quarterly'), receivedHint: t('Dividends and interest paid into the shown accounts since the quarter began, from the transactions history'), median: t('Median quarter'), periods: t('quarters') },
  Y: { expected: t('est. yearly'), receivedHint: t('Dividends and interest paid into the shown accounts since January 1, from the transactions history'), median: t('Median year'), periods: t('years') },
});

// Summary: cards of information like the Fidelity summary page, for the chosen scope, each card a Card (Card.tsx)
// `title`: the name of what is shown (All accounts, a group, the accounts chosen), the Balance card's title; `today`: the
// owner's date (localToday) from App, so the numbers move to the next day on App's first draw after midnight, as before
// Memoised with stable props from App (the accounts under useMemo, the rest strings), so a status message of the script,
// which draws App again, does not draw the cards again; the saved choices are read field by field (usePrefs, review RE2); each part of the numbers is worked out
// again only when its own inputs change (app/summary.ts)
// `rest`: only the cards the Combined Summary cannot combine (Movers, Dividends, Income, Near a 52-week high or low, Sweeps), under it
export const Summary = memoWords(function Summary({ ds, accounts, title, titleHint, today, rest }: { ds: Dataset; accounts: Account[]; title: string; /** which account it is, when one is shown */ titleHint?: string; today: string; rest?: boolean }) {
  // the words follow the language on their own: App drawing again no longer draws this
  useStore(lang);
  const phone = useMedia(PHONE_QUERY);
  const pr = usePrefs('accountSort', 'dividendsOf', 'dividendsPastWindow', 'dividendsSize', 'dividendsSort', 'dividendsWhen', 'dividendsWindow', 'incomeOf', 'incomeSpans', 'moversBy', 'moversOf', 'rangeBy', 'rangeOf', 'trCheck');
  const txns = useStore(transactions);
  const history = useStore(dividendHistory)?.symbols;
  const { tot, ps, n52, sectors, types, balance } = useMemo(() => summaryBase(ds, accounts), [ds, accounts]);
  // the slices of the Allocation card: with X-ray on every fund is replaced by what it holds
  const x = useXray(ds, accounts, !rest);
  const alloc = useMemo(() => (x.view ? { sector: xraySlices(x.view, 'sector'), type: xraySlices(x.view, 'type') } : { sector: sectors, type: types }), [x.view, sectors, types]);
  // the money put in or taken out of the shown accounts, and the head's facts: Total return = the all-time P&L,
  // Dividends = paid in, Growth = the rest (app/pnl.ts)
  const numbers = useMemo(() => accounts.map((a) => a.number), [accounts]);
  const closeOf = useCloseOf(txns?.rows);
  const moves = useMemo(() => moneyMoves(ds.history, numbers, txns?.rows ?? [], closeOf), [ds.history, numbers, txns, closeOf]);
  const flows = useMemo(() => flowsOf(moves), [moves]);
  const suspects = useMemo(() => suspectRows(ds.history, numbers, txns?.rows ?? [], closeOf), [ds.history, numbers, txns, closeOf]);
  // Fidelity's own investment results when read (shared/performance.ts), else the estimate from the history
  const exact = useMemo(() => fidelityPnl(ds.performance, numbers), [ds.performance, numbers]);
  // without the transactions of every shown account a deposit would count as profit (app/growth.ts flowsRead)
  const read = flowsRead(txns, numbers);
  // Invested of the shown accounts together (app/invested.ts); not known without those transactions, like Total return
  const inv = useMemo(() => (read ? investedTotal(investedRows(accounts, moves, ds.performance, suspects, today)) : null), [read, accounts, moves, ds.performance, suspects, today]);
  const facts = useMemo(() => fidelityFacts(ds.performance, numbers) ?? estimateFacts(balance, flows, read, paidIn(txns, numbers, today)), [ds.performance, balance, flows, read, txns, numbers, today]);
  const moverPs = useMemo(() => ofKind(ps, pr.moversOf), [ps, pr.moversOf]);
  // the Funds Stocks chips of the 52-week card filter the card and its window alike (owner 2026-12-19: chips in the head like Movers and Dividends)
  const near = useMemo(() => ({ highs: ofKind(n52.highs, pr.rangeOf), lows: ofKind(n52.lows, pr.rangeOf) }), [n52, pr.rangeOf]);
  // on a big screen the movers and the dividends show as many rows as fit above the footer (useFitRows)
  const [moversBox, moversN] = useFitRows(5, MOVERS_MAX, 2, `${pr.moversBy}-${pr.moversOf}-${moverPs.length}`, 2);
  const m = useMemo(() => movers(moverPs, moversN, pr.moversBy), [moverPs, moversN, pr.moversBy]);
  const mBig = useMemo(() => movers(moverPs, Infinity, pr.moversBy), [moverPs, pr.moversBy]);
  const accountsHint = t("Each shown account with its value, today's and total gain or loss and its beta, and all of them together at the bottom. A column head sorts by it; a tap on a beta shows where it comes from");
  const sortName: Record<AccountSort, string> = { mine: t('My order'), value: t('Value'), todayUsd: t("Today's $"), todayPct: t("Today's %"), totalUsd: t('Total $'), totalPct: t('Total %'), beta: 'β' };
  const betas = useMemo(() => accountBetas(ps, accounts, ds.betas), [ps, accounts, ds.betas]);
  const shownAccounts = useMemo(() => sortAccounts(accounts, pr.accountSort, (n) => betas.get(n)?.beta ?? undefined), [accounts, pr.accountSort, betas]);
  // every account shows Daily and Total at once, the grand total under them all (owner 2026-12-08; until then the
  // Total sorts swapped Today's for the total, owner 2026-11-25)
  const allAccounts = useMemo(() => accountsTotal(accounts), [accounts]);
  // the grand total's beta: each account's own beta weighted by the account's value (owner 2026-12-08: "why betta hasn't
  // been calculated for all of my accounts?", "betta should be really according to each acc values sizing"), a click
  // opens the accounts behind it (shared/beta.ts accountsBeta)
  const allBeta = useMemo(() => (allAccounts ? portfolioBeta(accounts, betas) : null), [allAccounts, accounts, betas]);
  const { ps: divPs, until: divsUntil, divs: divsFound } = useMemo(() => dividendsView(ps, pr.dividendsOf, pr.dividendsWindow, today), [ps, pr.dividendsOf, pr.dividendsWindow, today]);
  // in the chosen order: one or several of dollars, yield, frequency, ex date, pay date (app/derive.ts sortDividends)
  const divs = useMemo(() => sortDividends(divsFound, pr.dividendsSort, today), [divsFound, pr.dividendsSort, today]);
  const earns = useMemo(() => upcomingEarnings(divPs, today, divsUntil), [divPs, today, divsUntil]);
  const sideOf = useTaxSide();
  const divTax = useMemo(() => upcomingTax(divs, divPs, accounts, sideOf), [divs, divPs, accounts, sideOf]);
  // the Past side (owner 2026-12-02): MTD, 1M, QTD, 1Q back to today; the date chips of the order say which date puts a
  // dividend in (app/paid-dividends.ts pastBy)
  const past = pr.dividendsWhen === 'past';
  const earn = pr.dividendsWhen === 'earnings';
  const pastFrom = windowStart(today, pr.dividendsPastWindow);
  const symbolSide = useMemo(() => { const held = new Map(ps.map((p) => [p.symbol, p] as [string, typeof p])); return (s: string) => sideOf(held.get(s) ?? { symbol: s, description: '' }); }, [ps, sideOf]);
  const pastArgs = [txns?.rows ?? [], accounts, ps, pr.dividendsOf, pastFrom, today, pastBy(pr.dividendsSort), symbolSide] as const;
  const pastRows = useMemo(() => (past ? sortPaid(paidDividends(...pastArgs), pr.dividendsSort, today) : []), [past, ...pastArgs, pr.dividendsSort]);
  const pastTax = useMemo(() => (past ? paidTax(...pastArgs) : []), [past, ...pastArgs]);
  // the card's controls, placed for the screen (ui/UpcomingControls.tsx): the order chips and the periods on a line of the
  // card and before the periods in the full view (owner 2026-11-27: "we must have them to see to the left"), where the
  // table keeps this order until a column is sorted
  const divControls = upcomingControls({ when: pr.dividendsWhen, window: pr.dividendsWindow, pastWindow: pr.dividendsPastWindow, of: pr.dividendsOf, sorts: pr.dividendsSort, size: pr.dividendsSize }, phone);
  // how each ticker's dividends were taxed this year, and the year's dollars of the shown accounts (shared/tax.ts)
  // the word after a ticker, the same rule as the ⤢ table's Qualified column (useSymbolTax)
  const symbolTaxOf = useSymbolTax(accounts, ps);
  const taxTag = (p: Parameters<typeof symbolTaxOf>[0]) => <QualifiedTag {...symbolTaxOf(p)} />;
  const [divsBox, divsN] = useFitRows(8, past ? pastRows.length : earn ? earns.length : divs.length, 1, `${pr.dividendsWhen}-${pr.dividendsWindow}-${pr.dividendsPastWindow}-${pr.dividendsOf}-${past ? pastRows.length : earn ? earns.length : divs.length}`, 3);
  // Fidelity's annual estimate: the accounts' own for All (cash interest in it), the positions' sum for Funds or Stocks
  const { Y: incY, Q: incQ, M: incM, medians } = useMemo(() => incomeView(txns, accounts, ps, pr.incomeOf, today, history), [txns, accounts, ps, pr.incomeOf, today, history]);
  // the tax lines every Income tile shows, the same for all of them so their rows stay level (app/income-tax.ts)
  const taxRows = useMemo(() => taxLines(accounts, [incM, incQ, incY].map((v) => v.tax).filter((x): x is IncomeTax => x !== null)), [accounts, incM, incQ, incY]);
  // each card's numbers and the data version they came from: a card glows when new data changed it (app/pulse.ts)
  // the positions' read time for the cards made of positions; Income also waits for the transactions (app/pulse.ts loading)
  const mark = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: ds.builtAt, site: 'fidelity' });
  const markTx = (...parts: unknown[]): PulseMark => ({ key: pulseKey(...parts), version: `${ds.builtAt}|${txns?.at ?? ''}`, site: 'fidelity' });

  return (
    // the space between cards equals the space from the screen edge to the navbar: 16 px, 24 px from lg (owner 2026-11-24)
    <SummaryColumns>
      {/* each card is placed in a column by its id and the column count alone, never by a height (ui/SummaryColumns.tsx) */}
      {/* the balance with Today and the P&L lines on the left, the facts on the right (ui/BalanceCard.tsx); every P&L sets
          the deposits and transfers aside (app/pnl.ts; owner 2026-11-30: "no needs to see a balance change Fidelity") */}
      {!rest && <Placed id="balance"><BalanceCard id="balance" titleHint={[titleHint, t("The balance of the shown Fidelity accounts, today's change, the all-time result split into dividends and growth, and your own money in them. The chart shows the balance over the period you pick under it: deposits are part of the line, it is not a return")].filter(Boolean).join('\n')} head="fidelity" pulse={markTx(tot.balance, tot.todayGl, inv?.invested)} title={title}
        series={balance} flows={flows} exact={exact} read={read} today={today} value={usd(tot.balance)}
        lines={<>
          <PnlRows series={balance} flows={flows} exact={exact} read={read} />
          <ChangeRow usd={tot.todayGl} pct={tot.todayGlPct} text={t('Today')} />
        </>}
        facts={<>
          {/* above Total return, its percent in brackets (owner 2026-12-11) */}
          <FactRow name={t('Invested')} hint={t('How much of your own money is in the shown accounts: all you put in minus all you took out, since each account opened. Example: $1,000 put in and $200 taken out is $800. In brackets: how far the value now is above (green) or below (red) it, $860 now is +7.50%. How to use: above zero, the accounts are worth more than you gave them. Total return under it is the result as Fidelity counts it, so the two percents can differ a little')}><InvestedValue amount={inv?.invested ?? null} estimated={inv?.estimated ?? false} pct={inv?.pct ?? null} /></FactRow>
          {/* Fidelity's Total gain/loss of the shown accounts: their value over the cost basis, right under Total return
              (owner 2026-12-08: "Total G/L must be moved to the right side", "Below Total return") */}
          <ReturnFacts facts={facts} afterTotal={<FactRow name={t('Total G/L')} hint={t('Total gain/loss')}><GainLoss usd={tot.totalGl} pct={tot.totalGlPct} /></FactRow>}
            beforeGrowth={<FactRow name={t('Cost basis')}>{usd(tot.costBasis)}</FactRow>} />
          {tot.pending !== 0 && <FactRow name={t('Pending activity')} hint={t('Not settled yet: buys, sells and transfers in progress')}>{signedUsd(tot.pending)}</FactRow>}
        </>} /></Placed>}

      {/* the Funds Stocks chips in the middle, the % $ switch by ⤢: a choice of one and a set of chips stand apart, the
          same on Upcoming dividends (owner 2026-12-01: "separate options and multiselections", "switch these buttons groups") */}
      <Placed id="movers"><Card id="movers" titleHint={t('Your positions that moved most today, the best on top and the worst under them. Funds and Stocks choose what is ranked, % or $ how it is ranked; the expand icon lists more')} pulse={mark(m.top.map((p) => [p.symbol, p.lastPrice]), m.bottom.map((p) => [p.symbol, p.lastPrice]))} title={t('Top & bottom movers')}
        lead={<HeadGroup place="middle" phone="share" name="movers-of"><KindFilter value={pr.moversOf} label={t('Movers of')} onChange={(v) => animate(() => setPrefs({ moversOf: v }))} /></HeadGroup>}
        tools={<Toggle value={pr.moversBy} label={t('Sort movers by')} a={{ value: 'pct', text: '%', title: t('Movers by %') }} b={{ value: 'usd', text: '$', title: t('Movers by $') }}
          onChange={(v) => animate(() => setPrefs({ moversBy: v }))} />} expand={(
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)]"><div className="flex min-h-0 flex-col"><h3 className="mb-1 text-sm font-semibold gain">{t('Top')}</h3><MoversBig list={mBig.top} by={pr.moversBy} pin="left" /></div><div className="flex min-h-0 flex-col"><h3 className="mb-1 text-sm font-semibold loss">{t('Bottom')}</h3><MoversBig list={mBig.bottom} by={pr.moversBy} pin="right" /></div></div>
      )}>
        <div ref={moversBox}>{m.top.length || m.bottom.length ? <Movers lists={[m.top, m.bottom]} at="card" by={pr.moversBy} /> : <Empty text={t('No price changes yet today')} />}</div>
      </Card></Placed>

      {/* the order options are the table's column heads, each over the column it sorts, the title at the left (owner
          2026-12-09: "lets implement our options as table headers"; until then one row of pills right of the title) */}
      {!rest && <Placed id="accounts"><Card id="accounts" titleHint={accountsHint} ownHead pulse={mark(allAccounts && [allAccounts.balance, allAccounts.todayGl, allAccounts.totalGl], shownAccounts.map((a) => [a.number, a.balance, a.todayGl, a.totalGl]))} title={t('Accounts')}>
        <AccountsTable>
          <AccountsHead title={t('Accounts')} hint={accountsHint} items={ACCOUNT_SORTS} value={pr.accountSort} label={t('Sort accounts by')} labelOf={(k) => sortName[k]} shortOf={(k) => (k === 'mine' ? t('My') : undefined)}
            onChange={(k) => animate(() => setPrefs({ accountSort: k }))} />
          {/* the account's beta from its positions' sizes, the right-most column (owner 2026-11-25); 1.17β with the covered
              share under it instead of the word Beta (owner 2026-11-26), a click opens where it comes from */}
          {shownAccounts.map((a) => (
            <AccountRow key={a.number} id={a.number} name={<AccountName name={a.name} mask={maskAccount(a.number)} hint={[a.number, a.group, a.type].filter(Boolean).join(' · ')} />}
              balance={a.balance} todayGl={a.todayGl} todayGlPct={a.todayGlPct} totalGl={a.totalGl} totalGlPct={a.totalGlPct}
              dayLast={glLastOf(pr.accountSort, 'daily')} totalLast={glLastOf(pr.accountSort, 'total')} side={<AccountBeta name={a.name} breakdown={betas.get(a.number)!} />} />
          ))}
          {/* the shown accounts together at the bottom, whatever the order (owner 2026-12-08: "lets use Grand Total on bottom") */}
          {allAccounts && <AccountRow total name={<>{t('Total')} <span className="font-normal text-muted">{t('{n} accounts', { n: accounts.length })}</span></>} balance={allAccounts.balance}
            todayGl={allAccounts.todayGl} todayGlPct={allAccounts.todayGlPct} totalGl={allAccounts.totalGl} totalGlPct={allAccounts.totalGlPct}
            dayLast={glLastOf(pr.accountSort, 'daily')} totalLast={glLastOf(pr.accountSort, 'total')} side={allBeta && <AccountsBetaCell name={t('Total')} mix={allBeta} />} />}
        </AccountsTable>
      </Card></Placed>}

      {/* the money put into each account by period, after ADP's Contributions (owner 2026-12-11) */}
      {!rest && <Placed id="invested"><InvestedCard ds={ds} accounts={shownAccounts} moves={moves} suspects={suspects} read={read} today={today} /></Placed>}

      {/* the TR check (plan personal-perf-columns section 10): the tickers' dollars against the accounts' own results */}
      {showTrCheck(pr.trCheck, rest) && <Placed id="trcheck"><TrCheck ds={ds} accounts={shownAccounts} pulse={markTx(shownAccounts.map((a) => [a.number, a.balance]))} /></Placed>}

      {/* like Movers (owner 2026-12-01: "this is inconsistent"): Funds Stocks in the middle, the % $ switch of the Dividends
          order chip by ⤢, how far ahead on the line below (MTD by default) */}
      <Placed id="dividends"><Card id="dividends" titleHint={t('What the held securities pay or report next, or what they paid already: pick Dividends, Earnings or Paid dividends and how far to look. The order chips sort the list, the expand icon opens the table with every number')} pulse={past ? markTx(pastRows.map((r) => [r.u.symbol, r.u.payout, r.due])) : earn ? mark(earns.map((p) => [p.symbol, p.earningsOn])) : mark(divs.map((p) => [p.symbol, p.payout, p.exDate]))} title={t('Upcoming')}
        lead={divControls.lead}
        tools={divControls.tools}
        bigTools={divControls.line('')}
        expand={past ? <PastDividends rows={pastRows} tax={pastTax} taxTag={taxTag} since={pastFrom} /> : earn ? <EarningsRows rows={earns} today={today} /> : <DividendsTable rows={divs} ps={divPs} accounts={shownAccounts} />}>
        {/* the order on its own line under the title's line (owner 2026-11-27: the periods and the kinds stay beside the
            title as they were, this line goes right under them): Dividends $ on the right is the default; several may
            be chosen, the next one orders what the first left equal. It stays with no dividends in the window, like ⤢
            (owner 2026-11-30: every control always shown, "so our plates will jump less") */}
        {divControls.line('mb-1')}
        {past ? <PastDividends rows={pastRows} tax={pastTax} n={divsN} box={divsBox} taxTag={taxTag} since={pastFrom} /> : earn ? (earns.length ? <EarningsRows rows={earns} today={today} n={divsN} box={divsBox} /> : <Empty text={t('No earnings dates until {date}', { date: siteDate(divsUntil) })} />) : divs.length ? (
          <>
          <div ref={divsBox} className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
            {divs.slice(0, divsN).map((p) => (
              <div key={p.symbol} className="flex items-center justify-between gap-3 py-1.5 text-sm" data-fit-row>
                {/* the ticker with its yield a year and payments a year (owner 2026-11-27: "AU 5.59% / 4"), both dates on the line
                    under it (owner 2026-11-24) */}
                <PayoutLines ticker={<TickerButton symbol={p.symbol} p={p} />} note={yieldNote(p)} tag={taxTag(p)} ex={p.exDate} pay={p.payDate} />
                <div className="whitespace-nowrap text-right">
                  <div className="num font-medium">{p.payout !== undefined ? usd(p.payout) : p.paymentFrequency ?? ''}</div>
                  {p.dividendAmount !== undefined && <div className="num text-xs text-muted">{t('{shares} × {amount}', { amount: usd(p.dividendAmount), shares: qty(p.shares) })}</div>}
                </div>
              </div>
            ))}
            {/* the total at the bottom, as the last row (owner 2026-11-27; it was the first since 2026-11-24) */}
            {/* DRIP only in the ⤢ table (owner 2026-11-24: "hide DRIP on plate and show only in zoomed view") */}
            {/* its second line: the total by tax, only the parts with money (owner 2026-12-02, app/upcoming-tax.ts) */}
            <div className="py-1.5 text-sm" data-dividends-total>
              <div className="flex items-center justify-between gap-3">
                <div><span className="font-semibold">{t('Total')}</span> <span className="text-xs text-muted">{t('{n} payouts', { n: divs.length })}</span></div>
                <div className="num font-semibold">{usd(payoutTotal(divs))}</div>
              </div>
              <TaxSplit parts={divTax} />
            </div>
          </div>
          </>
        ) : <Empty text={t('No ex-dividend dates until {date}', { date: siteDate(divsUntil) })} />}
      </Card></Placed>

      {/* MTD / M | QTD / Q | YTD / Y, the shortest first (owner 2026-11-30: "use proper order MTD QTD YTD All time"): each is meant to show received so far / the total of the current
          calendar year, quarter and month (received and still to come), with a bar of the received share. Received so far
          is `--` and the bar an empty track until the transactions history is read; the total is the dividends from each
          position's pay date stepped by its frequency (incomeIn); Fidelity's own annual estimate in the bottom line */}
      {/* above Income (owner 2026-12-19: "move near 52w plate above income"; before that under Income, owner 2026-12-02: "move Near a 52-week high or low below Income") */}
      <Placed id="near52"><Card id="near52" titleHint={t('Held securities within 3% of their 52-week high (green) or low (red), with the distance in % or $. Funds and Stocks narrow the list; the expand icon opens the ranges as a table')} pulse={mark(near.highs.map((p) => p.symbol), near.lows.map((p) => p.symbol))} title={t('Near a 52-week high or low')}
        lead={<HeadGroup place="middle" phone="share" name="range-of"><KindFilter value={pr.rangeOf} label={t('52-week window of')} onChange={(v) => animate(() => setPrefs({ rangeOf: v }))} /></HeadGroup>}
        tools={<Toggle value={pr.rangeBy} label={t('Range distance in')} a={{ value: 'pct', text: '%', title: t('Range distance in %') }} b={{ value: 'usd', text: '$', title: t('Range distance in $') }}
          onChange={(v) => animate(() => setPrefs({ rangeBy: v }))} />}
        expand={<RangeTable highs={near.highs} lows={near.lows} by={pr.rangeBy} />}>
        {near.highs.length || near.lows.length ? (
          <div className="flex flex-col gap-2 text-sm">
            {/* no High: and Low: words (owner 2026-11-24): the tickers near a high are green, near a low red */}
            {near.highs.length > 0 && <Tickers ps={near.highs} tone="gain" title={t('Near its 52-week high')} after={(p) => <span className="num ml-1 text-xs gain" title={t('From the high')}>{cardDistance(p, 'high', pr.rangeBy)}</span>} />}
            {near.lows.length > 0 && <Tickers ps={near.lows} tone="loss" title={t('Near its 52-week low')} after={(p) => <span className="num ml-1 text-xs loss" title={t('From the low')}>{cardDistance(p, 'low', pr.rangeBy)}</span>} />}
          </div>
        ) : <Empty text={t('Nothing within 3% of its 52-week high or low')} />}
      </Card></Placed>

      {/* which of the three show: the span chips on their own in the middle between the title and Funds Stocks (owner
          2026-12-01: "Multiselections MTD/M QTD/Q YTD/Y chips so we will control what we wanna see", "these should be
          viewed separately ... in a middle"); on a phone a line of their own under the title's, at the right edge like
          every line of chips */}
      <Placed id="income"><Card id="income" titleHint={t("Dividends and interest of the month, the quarter and the year: what was received so far of what is expected in the whole period, with a bar for the received share. The expected total is received plus still to come at today's holdings")} pulse={markTx(incM, incQ, incY)} title={t('Income')}
        lead={<SpanPills place="middle" value={pr.incomeSpans} of={INCOME_SPANS} labelOf={(s) => INCOME_NAME()[s] ?? s} label={t('Time spans of the card')} onChange={(v) => animate(() => setPrefs({ incomeSpans: v }))} />}
        tools={<KindFilter value={pr.incomeOf} label={t('Income of')} onChange={(v) => animate(() => setPrefs({ incomeOf: v }))} />}>
        {/* the shown tiles side by side in equal columns, every line of a tile level with the same line of the others
            (subgrid rows): a label that wraps moves the whole row down, never one tile; a column is never narrower than a
            big number, so on a phone the year goes under the month (owner 2026-11-24: "values without ..."); the
            expected total is in whole dollars. No row gap (a subgrid takes it between its own lines): the label's top
            padding parts the wrapped tiles, the -mt-3 takes it back on the first row */}
        <PeriodTiles className="-mt-3" data-income="">
          {shownSpans(pr.incomeSpans, INCOME_SPANS).map((span) => ({ key: span[0]!, words: INCOME_TILE()[span[0] as MedianSpan], med: medians[span[0] as MedianSpan], v: span === 'MTD' ? incM : span === 'QTD' ? incQ : incY })).map(({ key, words, med, v }) => (
            // received so far is a fact only the transactions history gives (owner 2026-11-24: the estimate from today's
            // shares overstated it): -- until it is read; the expected total is received + still to come at today's
            // holdings. Every line says in words what its number is, and its tooltip how it is counted (owner 2026-12-02:
            // "make the Income labels clearer with tooltips")
            <div key={key} className="grid grid-rows-subgrid" style={{ gridRow: `span ${5 + taxRows.length}` }} data-income-period={key}>
              {/* the expected total in two small lines right of the dollars, as tall as them (owner 2026-12-02: "of ... expected
                  monthly to be on a right side like in two lines to the right of big dollar amount"): the dollars size with
                  the tile (container query) so three tiles of ~190 px hold both; a tile still too narrow (a phone) wraps the
                  two lines under the dollars */}
              <div className="@container flex flex-wrap items-center gap-x-1 pt-3" data-income-head>
                <span className="num whitespace-nowrap">{v.received === null
                ? <span className="text-[clamp(1.125rem,12cqw,1.5rem)] font-semibold text-slate-400" title={t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}>--</span>
                : <span className="text-[clamp(1.125rem,12cqw,1.5rem)] font-semibold" title={words.receivedHint}>{usd(v.received)}</span>}</span>
                <span className="flex flex-col whitespace-nowrap text-2xs leading-[14px] text-muted" title={t('Expected for the whole period: received so far plus {coming} still to come from the positions held today, by their next pay dates', { coming: usd(v.coming) })} data-income-expected><span className="num">{t('of {total}', { total: usd0(v.planned) })}</span><span>{words.expected}</span></span>
              </div>
              {/* progress of the facts towards the expected total */}
              <FillBar className="mt-1" title={t('The share of the expected total already received')} pct={v.received !== null && v.planned > 0 ? (v.received / v.planned) * 100 : 0} />
              {/* the average first, then the share of the balance (owner 2026-11-24); the year has no average, an empty
                  line keeps its share level with the others */}
              <div className="mt-1 text-xs text-muted" title={med ? (med.n === 1 ? t('The money of {from} in the transactions history (the current one is not over yet)', { from: med.from }) : t('The median of {n} {periods} from {from} to {to} in the transactions history: the middle one, so a first one paid only in part pulls it less than an average (the current one is not over yet)', { n: med.n, periods: words.periods, from: med.from, to: med.to })) : t('Shows once the transactions history has a finished one')} data-income-median>{med ? <>{words.median}: <span className="num">{usd(med.usd)}</span></> : '\u00a0'}</div>
              <div className="text-xs text-muted" title={t('The expected total of the period divided by the balance of the shown accounts today')}>{tot.balance > 0 ? t('Est. {pct} of the balance', { pct: pct((v.planned / tot.balance) * 100) }) : ''}</div>
              {/* the received money by tax (owner 2026-12-02: "separate off of this tax free and then qualified/non
                  qualified will be more significant ... for all sections in income plate"): the sheltered parts and
                  Taxable as shares of Received, Qualified and Ordinary as shares of the taxable dividends Fidelity has
                  marked, so the two add up to 100% */}
              <IncomeTaxBar tax={v.tax} received={v.received} />
              {taxRows.map((line, i) => <IncomeTaxRow key={line} line={line} tax={v.tax} received={v.received} first={i === 0} />)}
            </div>
          ))}
        </PeriodTiles>
        {/* with no fact in any period the reason and the next step show once under the tiles: the tooltip of -- is
            invisible on a touch screen */}
        {incY.received === null && incQ.received === null && incM.received === null && (
          <p className="text-xs text-muted" data-income-hint>{t('Needs the transactions history: update the script (the button in the navbar), then open Fidelity once')}</p>
        )}
      </Card></Placed>

      {/* one Allocation plate with a tab per cut and one donut or bars switch (owner 2026-12-21) */}
      {!rest && <Placed id="allocation"><AllocationCard id="allocation" pulse={mark(sectors.map((x) => [x.name, x.value]), types.map((x) => [x.name, x.value]))} xray={x}
        tabs={[{ key: 'sector', name: t('Sector'), slices: alloc.sector }, { key: 'type', name: t('Security type'), slices: alloc.type }]} /></Placed>}
    </SummaryColumns>
  );
});

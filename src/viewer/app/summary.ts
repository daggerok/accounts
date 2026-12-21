/// <reference lib="esnext" />
// The numbers of the Summary cards, each part over only what it reads, so the screen (ui/Summary.tsx, under useMemo)
// works a part out again only when its own inputs change: the % and $ switch of the movers redoes the movers, a dividends
// window the dividends, a status message of the script nothing (it took ~20 ms on every draw of App with ~1100 positions
// and ~18k transactions, most of it in the three Income periods)
import type { Account, Dataset, Position } from '../../shared/model';
import type { TxnStore } from '../../shared/transactions';
import { accountBreakdown, accountsBeta, type AccountsBeta, type BetaBreakdown } from '../../shared/beta';
import { combine, type Point, withZeroStart } from '../../shared/history';
import { allocation, ofKind, positionsIn, totalsOf, type Kind, type Slice, type Totals } from './derive';
import { incomeFacts, incomeMedian, type MedianSpan, type PeriodMedian, type IncomeFacts } from './income';
import { near52 } from './ranges-view';
import { periodBounds, upcomingDividends, windowEnd, type DivWindow, type Upcoming } from './dividends';

/** the most movers a list shows: the ⤢ window, and the most rows a card grows to (useFitRows) */
export const MOVERS_MAX = 20;

/** what depends on the dataset and the accounts shown only */
interface SummaryBase { tot: Totals; ps: Position[]; n52: { highs: Position[]; lows: Position[] }; sectors: Slice[]; types: Slice[]; balance: Point[] }
/** the security type as the allocation cards name it (owner 2026-12-02: "Exchange Traded -> ETF") */
export const typeName = (type: string | undefined): string | undefined => (type === 'Exchange Traded' ? 'ETF' : type);

/**
 * The sectors, largest first, then one Other slice for everything that is not a sector (owner 2026-12-02: "other cash
 * and ETF its not a sector", then "just use Others for all these": the Security type card shows them already): funds,
 * cash and securities without a sector together, marked `outside` and named by the card (the Donut folds its small
 * sectors into the same Other). Every share is of the whole
 */
export function sectorAllocation(ps: Position[]): Slice[] {
  const all = allocation(ps, (p) => (p.sector ? `s:${p.sector}` : 'o'));
  const sectors = all.filter((x) => x.name.startsWith('s:')).map((x) => ({ ...x, name: x.name.slice(2) }));
  const rest = all.filter((x) => !x.name.startsWith('s:'));
  const value = rest.reduce((v, x) => v + x.value, 0);
  const total = all.reduce((v, x) => v + x.value, 0);
  return rest.length ? sectors.concat({ name: 'Other', value, pct: total > 0 ? (value / total) * 100 : 0, outside: true }) : sectors;
}

export function summaryBase(ds: Dataset, accounts: Account[]): SummaryBase {
  const ps = positionsIn(ds, accounts);
  return {
    tot: totalsOf(accounts),
    ps,
    n52: near52(ps),
    sectors: sectorAllocation(ps),
    types: allocation(ps, (p) => typeName(p.securityType)),
    // from $0 the day before the first balance: an account opens empty (history.ts withZeroStart)
    balance: withZeroStart(combine(ds.history, accounts.map((a) => a.number))),
  };
}

/** the Upcoming dividends card: the positions of the chosen kind, the last day of the window and the payouts in it */
interface DividendsView { ps: Position[]; until: string; divs: Upcoming[] }
export function dividendsView(ps: Position[], kind: Kind, window: DivWindow, today: string): DividendsView {
  const kept = ofKind(ps, kind);
  const until = windowEnd(today, window);
  return { ps: kept, until, divs: upcomingDividends(kept, today, until) };
}

/** the Income card: the year, the quarter and the month, and the median of each from the history */
interface IncomeView { Y: IncomeFacts; Q: IncomeFacts; M: IncomeFacts; medians: Record<MedianSpan, PeriodMedian | null> }
export function incomeView(txns: TxnStore | null, accounts: Account[], ps: Position[], kind: Kind, today: string): IncomeView {
  const bounds = periodBounds(today);
  const facts = (b: [string, string]) => incomeFacts(txns, accounts, ps, kind, b[0], b[1], today);
  return { Y: facts(bounds.year), Q: facts(bounds.quarter), M: facts(bounds.month), medians: { M: incomeMedian(txns, accounts, ps, kind, today, 'M'), Q: incomeMedian(txns, accounts, ps, kind, today, 'Q'), Y: incomeMedian(txns, accounts, ps, kind, today, 'Y') } };
}

/** each account's beta from its positions' sizes with the positions behind it, by account number (the Accounts card) */
export function accountBetas(ps: Position[], accounts: Account[], betas: Dataset['betas']): Map<string, BetaBreakdown> {
  return new Map(accounts.map((a) => [a.number, accountBreakdown(ps, a.number, betas)] as [string, BetaBreakdown]));
}

/** the beta of all the shown accounts together: each account's own beta weighted by its value (the Accounts card's Total line and the Metrics page, one rule) */
export const portfolioBeta = (accounts: Account[], betas: Map<string, BetaBreakdown>): AccountsBeta => accountsBeta(accounts, (n) => betas.get(n));

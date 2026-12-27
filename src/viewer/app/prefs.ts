/// <reference lib="esnext" />
// What the owner picked in the interface, remembered per browser until reset (owner 2026-11-23: "if other tab was
// opened or dark theme was selected - we must use user selection until reset"): the account or group shown, the main
// tab, the positions sort, column filters and hidden columns. The theme and the language keep their own keys
import { asPair, type TaxPick } from './pair';
import { asSplits } from './split';
import { asNoticeCorner, type NoticeCorner } from './notice-corner';
import { asNoticeFilter, type NoticeFilter } from './notice-filter';
import { asFundView, asTvIntervals, type FundView, type TvInterval } from './tv-chart';
import { asBalanceCharts, type BalanceCharts } from './chart-pick';
import { ALL_PERIODS, periodAlias, type Period } from '../../shared/history';
import { createStore } from '../../shared/store';
import { cleanFilters, cleanTypes, type ColumnType, type Sort } from '../../shared/typed-columns';
import { DEFAULT_QUALITY_VIEW, asQualityView, type QualityView } from './quality-page';
import { DEFAULT_HIDDEN, HIDDEN_COLUMNS_BY_V, MOVED_COLUMNS_BY_V, NEW_COLUMNS_BY_V, REMOVED_COLUMNS, REPLACED_COLUMNS_BY_V, type ReplacedColumn } from './position-columns';
import { asActivityPeriod, type ActivityPeriod } from './activity';
import { asAdpHidden, type AdpSourceChip } from './adp-sources';
import { INCOME_SPANS, SPANS, asSpans, type Span } from './spans';
import { PAGES, type Page } from './pages';
import { ADP, ROOT, migrateFolded, oldScopeIds } from './scope-tree';
import { ACCOUNT_SORTS, type AccountSort } from './account-order';
import { DEFAULT_DIV_SORTS, asDivSize, asDivSorts, asDivWhen, asDivWindow, asPastWindow, type DivSize, type DivSort, type DivWhen, type DivWindow, type PastWindow } from './dividends';
import { asAllocTabs } from './alloc-tab';
import { DEFAULT_PARAMS, asRatingParams, type RatingParams } from './dividend-rating';
import { asKind, type Kind } from './derive';
import { asShared, type SharedScreen } from './screen-share';
import { SCREENS_SYNCED_KEY, asBefore, asDrafts, asOwn, ownPatch, type OwnScreen, type ScreenBefore, type ScreenDef, type ScreenOp } from './screens';
import { parseTree, type FilterGroupNode } from '../../shared/filter-tree';
import { oneOf } from '../../shared/one-of';
import { asClosedDate, asClosedFrame } from './closed-trader';
import { asScalePeriod, type ScalePeriod } from './tax-periods';
import { migrateGroupNames } from './column-groups';

// the reports of the Fidelity Reports page (owner 2026-12-01: Watchlist, then Dividends)
export const REPORTS = ['watchlist', 'investments', 'dividends', 'drips'] as const;
export type Report = (typeof REPORTS)[number];

// the ticked leaves of the scope tree (app/scope-tree.ts tickedOf): 'fidelity:<number>', 'adp:401k'; a node id ('all',
// 'fidelity', 'adp', 'group:fidelity/<name>') stands for its leaves until the next tick writes them
type Scope = string[];

/** Summary under a mix of Fidelity and the 401k: one set of numbers, or each source as on its own page */
export const SUMMARY_VIEWS = ['combined', 'separate'] as const;
export type SummaryView = (typeof SUMMARY_VIEWS)[number];

export interface Prefs {
  scope: Scope;
  tab: Page; // the wanted page: drawn while the scope has data for it (app/pages.ts openPage)
  navV: number; // the navigation kept: 2 = the scope tree (NAV_V); a lower one is moved over once (migrateNav)
  sort: { key: string; dir: 1 | -1 };
  search: string; // the filter of the Symbol column (symbol or name)
  filters: Record<string, string>; // the filters of the other positions columns, by column key (src/shared/typed-columns.ts)
  types: Record<string, ColumnType>; // column types the owner set with the header badge; the rest are detected
  hidden: string[]; // positions columns switched off
  buySeen: string[]; // the buy criteria and compounder columns the table already offered: a new one starts hidden once (shared/criteria-columns.ts hideNewKeys)
  columnsV: number; // the columns list version seen: the columns added after it start hidden once (COLUMNS_V)
  columns: string[]; // the owner's order of the positions columns (src/viewer/app/columns.ts)
  period: Period; // the balance chart's period of Fidelity Summary
  adpPeriod: Period; // the same of ADP Summary: each page its own (owner 2026-11-30: "do not store same values for completly different pages")
  mixPeriod: Period; // the same of the Combined Summary of Fidelity and the 401k
  // Line or Candles, the candle interval and Return or Balance of each page's balance chart, keyed by its period pref
  // (app/chart-pick.ts; owner 2026-12-07: each page keeps its own)
  balanceChart: BalanceCharts;
  summaryView: SummaryView; // Summary under a mix of Fidelity and the 401k: Combined (first, the owner's pick 2026-12-03) or Separate
  tables: Record<string, TableView>; // the sort, the filters and the column types of each table that keeps them, by its name (ui/useTypedTable.ts)
  allocTab: Record<string, string>; // the tab of each Allocation card (Sector, Security type, Tax treatment)
  xray: boolean; // the allocation cards with every fund replaced by what it holds (app/xray.ts), one choice for all of them, off by default
  ratingParams: RatingParams; // the borders, the yellow width and the dark-green share of the dividend rating (app/dividend-rating.ts)
  views: Record<string, 'bars' | 'pie'>; // each allocation card its own view (owner 2026-11-23: not one global switch)
  moversBy: 'pct' | 'usd'; // top and bottom movers by % or $
  rangeBy: 'pct' | 'usd'; // the 52-week table's distances from the high and the low in % or $
  rangeOf: Kind; // the 52-week window's own Funds and Stocks chips (owner 2026-12-18), the card itself shows every security
  moversOf: Kind; // the movers of every security, only ETFs or only stocks
  closedOf: Kind; // Closed: Funds and Stocks chips (owner 2026-12-19), a ticker no account holds any more has no kind and shows only when no chip is on
  incomeOf: Kind; // the income of every security, only ETFs or only stocks
  incomeSpans: Span[]; // the Income card's MTD QTD YTD shown (owner 2026-12-01, app/spans.ts)
  dividendsOf: Kind; // the upcoming ex-dividend dates of every security, ETFs or stocks
  tradedToday: boolean; // Positions: only the positions bought or sold today, a switch of its head card (owner 2026-12-19), off by default
  soldToday: boolean; // Positions, Last trading day: the tickers sold out that day too (owner 2026-12-27), off by default
  positionsOf: Kind; // Positions: Funds, Stocks or both in its head card, its own choice (owner 2026-12-16), both on by default
  screensOwn: OwnScreen[]; // the screens saved with Save as (app/screens.ts): name and values, ids own-1, own-2...
  screenBefore: ScreenBefore; // what the applied screen turned on and the sort of before it, so Clear Filters undoes only that (owner 2026-12-15)
  screenDrafts: Record<string, ScreenDef>; // the edits of a screen kept in the browser until Save or Reset, by screen id
  screenShared: SharedScreen | null; // a screen opened from a link or a file, first in the list until Save as or Dismiss (app/screen-share.ts)
  screenPick: string[]; // the screens selected together in the Screens panel, in the order of selection (owner 2026-12-16)
  screenOp: ScreenOp; // how they join: AND or OR
  screenTree: FilterGroupNode | null; // the part of the applied screen that is not plain header filters (app/screens.ts splitTree): its groups, ! and OR; null without one
  dividendsWindow: DivWindow; // how far the upcoming dividends look ahead
  dividendsWhen: DivWhen; // the Upcoming card: dividends to come, earnings to come or dividends paid
  dividendsPastWindow: PastWindow; // how far back the paid dividends go
  dividendsSort: DivSort[]; // the order of the upcoming dividends, the first chosen first
  dividendsSize: DivSize; // the unit of the Dividends order chip, $ or %, kept while the chip is off (derive.ts DivChip)
  activityPeriod: ActivityPeriod; // how far back the Fidelity Activity page looks
  // each report's own filters (owner 2026-12-01): Funds and Stocks, Qualified and Ordinary (app/pair.ts)
  reportOf: Partial<Record<Report, Kind>>;
  reportTax: Partial<Record<Report, TaxPick>>;
  report: Report; // the report shown on the Fidelity Reports page
  adpActivityPeriod: ActivityPeriod; // how far back ADP Activity looks
  accountSort: AccountSort; // the Accounts card order
  accountOrder: string[]; // the owner's own order of accounts (dragged in the accounts bar)
  groupOrder: string[]; // the owner's own order of groups (dragged as a whole)
  collapsed: string[]; // the folded chips of the strip by node id ('all' = everything folded, 'adp:401k' its money sources)
  merge: boolean; // Positions of several accounts as one line per ticker (app/merge.ts)
  adpHidden: AdpSourceChip[]; // the money-source chips of the ADP pages switched off (app/adp-sources.ts)
  // the time spans each ADP Summary card shows, its own choice (owner 2026-12-01, app/spans.ts)
  adpContribSpans: Span[];
  investedSpans: Span[]; // Fidelity Summary's Invested card
  adpIncomeSpans: Span[];
  // the Fundamentals window: the Stocks ticker page or the TradingView chart, and the chart's intervals, several at once
  // (app/tv-chart.ts); fundamentalsInterval (one) was kept before 2026-12-03 and is read once into the list
  fundamentalsView: FundView;
  fundamentalsIntervals: TvInterval[];
  // the charts shown before ⤢ left one of them alone, for ⤡ (app/tv-chart.ts focusChart); [] none
  fundamentalsBefore: TvInterval[];
  // the share of each chart's width (on a phone height) per set of intervals shown, `D,M` (app/split.ts); none saved: equal
  fundamentalsSplit: Record<string, number[]>;
  // the shield over the TradingView charts of the Fundamentals window (app/tv-shield.ts): on, a wheel over a chart
  // scrolls the window until the chart is clicked; off, the wheel always zooms the chart (owner 2026-12-08), on by default
  tvShield: boolean;
  // the corner of the 🔔 popups (app/notice-corner.ts)
  noticesAt: NoticeCorner;
  // the symbol whose Fundamentals window is open ('' none): a reload opens it again (app/fundamentals.ts reopens)
  fundamentalsOpen: string;
  // that symbol came from a click inside the Stocks page: a stock, drawn with its page though not held (app/fund-window.ts followFundamentals)
  fundamentalsStock: boolean;
  // the tax year of the Fidelity Taxes page ('' = the newest Fidelity has; app/taxes-page.ts shownYear)
  taxYear: string;
  // the period of each Taxes card that has one, its own choice (app/tax-periods.ts): Realized gains, Income, ADP Workforce pay
  realizedPeriod: ScalePeriod;
  taxIncomePeriod: ScalePeriod;
  taxPayPeriod: ScalePeriod;
  // the Closed page (owner 2026-12-19): its own timeframe (Trader+ list, default YTD) and the custom range, apart from the card of Taxes
  closedFrame: string; // Trader+ timeframe (app/closed-trader.ts)
  closedFrom: string;
  closedTo: string;
  // what the notifications map at #notices shows (app/notice-filter.ts)
  noticesFilter: NoticeFilter;
  columnGroupsClosed: string[]; // the folded groups of the Positions columns window by name (app/column-groups.ts), all open by default
  trCheck: boolean; // the TR check card on Summary, off by default (app/tr-check.ts showTrCheck)
  qualityView: QualityView; // the page /quality: the screens picked, how they join, its two switches and the fold of its guide (app/quality-page.ts)
  ratingTuning: boolean; // the Thresholds fold of Top dividend stocks is open, closed by default
  sweepNotices: boolean; // the take profit notice of the Sweeps (app/sweep-notice.ts), off by default
  grandTotal: 'bottom' | 'top'; // Positions: the grand total over several accounts at the bottom (default) or at the top, under the column header
  totalAtBottom: boolean; // Positions: the account total as a row under each account; off (default) = in the account's header row (app/account-total.ts)
}

export const DEFAULT_PREFS: Prefs = { scope: [ROOT], tab: 'summary', navV: 2, sort: { key: 'marketCap', dir: -1 }, search: '', filters: {}, types: {}, hidden: DEFAULT_HIDDEN.slice(), buySeen: [], columnsV: 22, columns: [], period: '1Y', views: {}, tables: {}, allocTab: {}, xray: false, ratingParams: DEFAULT_PARAMS, moversBy: 'pct', rangeBy: 'pct', rangeOf: 'all', moversOf: 'all', incomeOf: 'all', closedOf: 'all', incomeSpans: INCOME_SPANS.slice(), dividendsOf: 'all', positionsOf: 'all', tradedToday: false, soldToday: false, screensOwn: [], screenBefore: null, screenDrafts: {}, screenShared: null, screenPick: [], screenOp: 'AND', screenTree: null, activityPeriod: 'All', dividendsSort: DEFAULT_DIV_SORTS.slice(), dividendsSize: 'payout', dividendsWindow: 'MTD', dividendsWhen: 'upcoming', dividendsPastWindow: 'MTD', accountSort: 'mine', accountOrder: [], groupOrder: [], collapsed: [], merge: false, reportOf: { watchlist: 'all', investments: 'all', dividends: 'all', drips: 'all' }, reportTax: { watchlist: 'all', investments: 'all', dividends: 'all', drips: 'all' }, report: 'watchlist', adpHidden: [], adpContribSpans: SPANS.slice(), investedSpans: SPANS.slice(), adpIncomeSpans: SPANS.slice(), adpPeriod: '1Y', mixPeriod: '1Y', balanceChart: {}, summaryView: 'combined', adpActivityPeriod: asActivityPeriod(undefined), fundamentalsView: 'page', fundamentalsIntervals: ['D'], fundamentalsBefore: [], fundamentalsSplit: {}, tvShield: true, noticesAt: 'top-right', fundamentalsOpen: '', fundamentalsStock: false, taxYear: '', realizedPeriod: 'YTD', taxIncomePeriod: 'YTD', taxPayPeriod: 'YTD', closedFrame: 'ytd', closedFrom: '', closedTo: '', noticesFilter: 'all', columnGroupsClosed: [], sweepNotices: false, trCheck: false, qualityView: DEFAULT_QUALITY_VIEW, ratingTuning: false, totalAtBottom: false, grandTotal: 'bottom' };
export const KEY = 'accounts.prefs';

/** what a table remembers (ui/useTypedTable.ts) */
export interface TableView { sort: Sort | null; filters: Record<string, string>; types: Record<string, ColumnType> }
/** the saved tables; a part that cannot be read is dropped, the table then opens with its own default of it */
export function asTables(raw: unknown): Record<string, TableView> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter(([, v]) => !!v && typeof v === 'object').map(([k, v]) => {
    const x = v as { sort?: unknown; filters?: unknown; types?: unknown };
    const s = x.sort as Sort | null | undefined;
    return [k, { sort: s && typeof s.key === 'string' && (s.dir === 1 || s.dir === -1) ? { key: s.key, dir: s.dir } : null, filters: cleanFilters(x.filters), types: cleanTypes(x.types) }];
  }));
}

/** the navigation of the scope tree (owner 2026-12-03); prefs kept before it are moved over once */
export const NAV_V = 2;
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
/**
 * The navigation kept before the tree, moved over once: the ADP pages become the pages of the tree with the scope ADP
 * (`adpSummary` -> Summary, `adpActivity` -> Activity), the Fidelity ones keep their page; the scope in its old words
 * ('all', 'group:Investment', 'account:<n>', 'set:<n>,<n>') as node and leaf ids; the folded chips as node ids. Kept
 * after the move: tab, scope and folds as they are, cleaned.
 * The old words are moved over whatever `navV` says: PR 448 wrote navV 2, its revert (PR 465) brought back the app of
 * before, which kept that navV and wrote its own tab, scope and folds next to it again
 */
export function migrateNav(p: { navV?: unknown; tab?: unknown; scope?: unknown; collapsed?: unknown }): Pick<Prefs, 'tab' | 'scope' | 'collapsed' | 'navV'> {
  const page = (x: unknown): Page => oneOf(PAGES, x, 'summary');
  const oldWords = typeof p.scope === 'string' || p.tab === 'adpSummary' || p.tab === 'adpActivity';
  if (p.navV === NAV_V && !oldWords) return { navV: NAV_V, tab: page(p.tab), scope: Array.isArray(p.scope) ? strings(p.scope) : DEFAULT_PREFS.scope.slice(), collapsed: migrateFolded(strings(p.collapsed)) };
  const adp = p.tab === 'adpSummary' || p.tab === 'adpActivity';
  const tab = p.tab === 'adpSummary' ? 'summary' : p.tab === 'adpActivity' ? 'activity' : page(p.tab);
  const scope = adp ? [ADP] : typeof p.scope === 'string' ? oldScopeIds(p.scope) : DEFAULT_PREFS.scope.slice();
  return { navV: NAV_V, tab, scope, collapsed: migrateFolded(strings(p.collapsed)) };
}

export function loadPrefs(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Prefs {
  try {
    const raw = storage?.getItem(KEY);
    const p = raw ? (JSON.parse(raw) as Partial<Prefs>) : {};
    // the Funds and Stocks of the 🔍 panel until 2026-12-16: read by nothing, so it is dropped and not moved into positionsOf
    delete (p as { screensOf?: unknown }).screensOf;
    // the columns added, moved or hidden since the saved version, then the ones that took another's place (version 14)
    const view = withoutRemovedColumns(withReplacedColumns({
      // the columns added later start hidden once, for a choice saved before them (owner 2026-11-24: all of Fidelity's
      // columns, the table keeps the owner's view); no choice saved at all: the defaults of a new browser
      hidden: Array.isArray(p.hidden) ? withNewColumns(p.hidden.filter((x): x is string => typeof x === 'string'), p.columnsV) : DEFAULT_HIDDEN.slice(),
      columns: Array.isArray(p.columns) ? withMovedColumns(p.columns.filter((x): x is string => typeof x === 'string'), p.columnsV) : [],
      sort: savedSort(p.sort, p.columnsV),
      filters: cleanFilters(p.filters),
      types: cleanTypes(p.types),
    }, p.columnsV, Array.isArray(p.hidden)));
    return {
      ...DEFAULT_PREFS,
      ...p,
      ...migrateNav(p),
      search: typeof p.search === 'string' ? p.search : '',
      ...view,
      columnsV: COLUMNS_V,
      period: oneOf(ALL_PERIODS, periodAlias(String(p.period)), '1Y'),
      adpPeriod: oneOf(ALL_PERIODS, periodAlias(String(p.adpPeriod)), '1Y'),
      mixPeriod: oneOf(ALL_PERIODS, periodAlias(String(p.mixPeriod)), '1Y'),
      balanceChart: asBalanceCharts(p.balanceChart),
      summaryView: p.summaryView === 'separate' ? 'separate' : 'combined',
      tables: asTables(p.tables),
      allocTab: asAllocTabs(p.allocTab),
      xray: p.xray === true,
      ratingParams: asRatingParams(p.ratingParams),
      views: p.views && typeof p.views === 'object' && !Array.isArray(p.views) ? p.views : {},
      moversBy: p.moversBy === 'usd' ? 'usd' : 'pct',
      rangeBy: p.rangeBy === 'usd' ? 'usd' : 'pct',
      rangeOf: asKind(p.rangeOf),
      moversOf: asKind(p.moversOf),
      incomeOf: asKind(p.incomeOf),
      closedOf: asKind(p.closedOf),
      dividendsOf: asKind(p.dividendsOf),
      positionsOf: asKind(p.positionsOf),
      tradedToday: p.tradedToday === true,
      soldToday: p.soldToday === true,
      screensOwn: asOwn(p.screensOwn),
      screenBefore: asBefore(p.screenBefore),
      screenDrafts: asDrafts(p.screenDrafts),
      screenShared: asShared(p.screenShared),
      screenPick: Array.isArray(p.screenPick) ? p.screenPick.filter((x): x is string => typeof x === 'string') : [],
      screenOp: p.screenOp === 'OR' ? 'OR' : 'AND',
      screenTree: parseTree(p.screenTree),
      reportOf: Object.fromEntries(REPORTS.map((r) => [r, asKind((p.reportOf as Record<string, unknown> | undefined)?.[r])])),
      reportTax: Object.fromEntries(REPORTS.map((r) => [r, asPair((p.reportTax as Record<string, unknown> | undefined)?.[r], 'qualified', 'ordinary')])),
      report: oneOf(REPORTS, String(p.report), 'watchlist'),
      dividendsWindow: asDivWindow(p.dividendsWindow),
      dividendsWhen: asDivWhen(p.dividendsWhen),
      dividendsPastWindow: asPastWindow(p.dividendsPastWindow),
      dividendsSort: asDivSorts(p.dividendsSort),
      dividendsSize: asDivSize(p.dividendsSize),
      activityPeriod: asActivityPeriod(p.activityPeriod),
      adpActivityPeriod: asActivityPeriod(p.adpActivityPeriod),
      accountSort: oneOf(ACCOUNT_SORTS, String(p.accountSort), 'mine'),
      accountOrder: Array.isArray(p.accountOrder) ? p.accountOrder.filter((x): x is string => typeof x === 'string') : [],
      groupOrder: Array.isArray(p.groupOrder) ? p.groupOrder.filter((x): x is string => typeof x === 'string') : [],
      merge: p.merge === true,
      adpHidden: asAdpHidden(p.adpHidden),
      adpContribSpans: asSpans(p.adpContribSpans),
      investedSpans: asSpans(p.investedSpans),
      incomeSpans: asSpans(p.incomeSpans, INCOME_SPANS),
      adpIncomeSpans: asSpans(p.adpIncomeSpans),
      fundamentalsView: asFundView(p.fundamentalsView),
      fundamentalsIntervals: asTvIntervals(p.fundamentalsIntervals, (p as { fundamentalsInterval?: unknown }).fundamentalsInterval),
      fundamentalsBefore: Array.isArray(p.fundamentalsBefore) ? asTvIntervals(p.fundamentalsBefore) : [],
      fundamentalsSplit: asSplits(p.fundamentalsSplit),
      tvShield: p.tvShield !== false,
      noticesAt: asNoticeCorner(p.noticesAt),
      fundamentalsOpen: typeof p.fundamentalsOpen === 'string' ? p.fundamentalsOpen.slice(0, 24) : '',
      fundamentalsStock: p.fundamentalsStock === true,
      taxYear: typeof p.taxYear === 'string' && /^\d{4}$/.test(p.taxYear) ? p.taxYear : '',
      realizedPeriod: asScalePeriod(p.realizedPeriod),
      taxIncomePeriod: asScalePeriod(p.taxIncomePeriod),
      taxPayPeriod: asScalePeriod(p.taxPayPeriod),
      closedFrame: asClosedFrame(p.closedFrame),
      closedFrom: asClosedDate(p.closedFrom),
      closedTo: asClosedDate(p.closedTo),
      noticesFilter: asNoticeFilter(p.noticesFilter),
      columnGroupsClosed: migrateGroupNames(strings(p.columnGroupsClosed)),
      sweepNotices: p.sweepNotices === true,
      trCheck: p.trCheck === true,
      qualityView: asQualityView(p.qualityView),
      ratingTuning: p.ratingTuning === true,
      totalAtBottom: p.totalAtBottom === true,
      grandTotal: p.grandTotal === 'top' ? 'top' : 'bottom',
      buySeen: strings(p.buySeen),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** the version of the Positions columns list; a lower stored one hides the columns that came after it */
export const COLUMNS_V = 22;
/**
 * The positions sort starts by Market cap, the largest first (owner 2026-12-02: "lets use market cap by default as a sort
 * order"); a sort saved before version 9 gets it once, a sort chosen after that is kept
 */
export const SORT_DEFAULT_V = 9;
function savedSort(sort: unknown, v: unknown): Prefs['sort'] {
  const seen = typeof v === 'number' ? v : 1;
  const s = sort as Prefs['sort'] | null | undefined;
  return seen >= SORT_DEFAULT_V && s && typeof s.key === 'string' && (s.dir === 1 || s.dir === -1) ? { key: s.key, dir: s.dir } : DEFAULT_PREFS.sort;
}
/** a saved view without the columns that are gone (REMOVED_COLUMNS): out of the hidden list and the order, and a sort, filter or type of one dropped (the sort goes back to the default) */
export function withoutRemovedColumns(view: View): View {
  const gone = (k: string): boolean => REMOVED_COLUMNS.indexOf(k) >= 0;
  const keep = <T,>(map: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(map).filter(([k]) => !gone(k)));
  return { hidden: view.hidden.filter((k) => !gone(k)), columns: view.columns.filter((k) => !gone(k)), sort: gone(view.sort.key) ? DEFAULT_PREFS.sort : view.sort, filters: keep(view.filters), types: keep(view.types) };
}
/**
 * A saved order from before a version of MOVED_COLUMNS_BY_V: those columns right after (or right before) their anchor. An
 * empty order is the default one, which has them there already; an order without the anchor stays as it is
 */
export function withMovedColumns(columns: string[], v: unknown): string[] {
  const seen = typeof v === 'number' ? v : 1;
  return Object.keys(MOVED_COLUMNS_BY_V).map(Number).filter((n) => n > seen).sort((a, b) => a - b).reduce((order, n) => {
    const { keys, after, before } = MOVED_COLUMNS_BY_V[n]!;
    const rest = order.filter((k) => keys.indexOf(k) < 0);
    const anchor = rest.indexOf((after ?? before)!);
    if (anchor < 0) return order;
    const at = after !== undefined ? anchor + 1 : anchor;
    return rest.slice(0, at).concat(keys, rest.slice(at));
  }, columns);
}
type View = Pick<Prefs, 'hidden' | 'columns' | 'sort' | 'filters' | 'types'>;
/** `from` renamed to `to` in a map, unless `to` has its own value already */
function renamed<T>(map: Record<string, T>, from: string, to: string): Record<string, T> {
  if (!Object.prototype.hasOwnProperty.call(map, from)) return map;
  const out: Record<string, T> = {};
  Object.keys(map).forEach((k) => { if (k !== from) out[k] = map[k]!; });
  if (!Object.prototype.hasOwnProperty.call(map, to)) out[to] = map[from]!;
  return out;
}
/** an order with `r.to` in the place of `r.from`; without `r.from`: after the first of `r.after` there, else before the first of `r.before`, else as it is */
function replacedOrder(columns: string[], r: ReplacedColumn): string[] {
  if (!columns.length) return columns; // the default order has it there already
  const rest = columns.filter((k) => k !== r.to);
  if (rest.indexOf(r.from) >= 0) return rest.map((k) => (k === r.from ? r.to : k));
  const after = r.after.find((k) => rest.indexOf(k) >= 0);
  if (after !== undefined) { const at = rest.indexOf(after) + 1; return rest.slice(0, at).concat(r.to, rest.slice(at)); }
  const before = r.before.find((k) => rest.indexOf(k) >= 0);
  if (before !== undefined) { const at = rest.indexOf(before); return rest.slice(0, at).concat(r.to, rest.slice(at)); }
  return columns;
}
/**
 * A view saved before a version of REPLACED_COLUMNS_BY_V (owner 2026-12-07: 52W range % takes the place of 1Y range among
 * our ranges, in ascending order): the new column where the old one stood, the old one gone; a view that showed the old
 * one shows the new one, a hidden old one hides nothing (`savedHidden`: the hidden list is the owner's own, not the
 * defaults); its sort, filter and type go over to the new one (the same numbers)
 */
export function withReplacedColumns(view: View, v: unknown, savedHidden = true): View {
  const seen = typeof v === 'number' ? v : 1;
  return Object.keys(REPLACED_COLUMNS_BY_V).map(Number).filter((n) => n > seen).sort((a, b) => a - b).reduce<View>((all, n) => REPLACED_COLUMNS_BY_V[n]!.reduce<View>((x, r) => {
    const shown = savedHidden && x.hidden.indexOf(r.from) < 0;
    return {
      hidden: x.hidden.filter((k) => k !== r.from && !(shown && k === r.to)),
      columns: replacedOrder(x.columns, r),
      sort: x.sort.key === r.from ? { key: r.to, dir: x.sort.dir } : x.sort,
      filters: renamed(x.filters, r.from, r.to),
      types: renamed(x.types, r.from, r.to),
    };
  }, all), view);
}
/** a hidden list saved before a version: the columns added since then (NEW_COLUMNS_BY_V) and the ones hidden since then (HIDDEN_COLUMNS_BY_V) hidden once */
function withNewColumns(hidden: string[], v: unknown): string[] {
  const seen = typeof v === 'number' ? v : 1;
  const since = (by: Record<number, string[]>): string[] => Object.keys(by).map(Number).filter((n) => n > seen).sort((a, b) => a - b).reduce<string[]>((all, n) => all.concat(by[n]!), []);
  const added = since(NEW_COLUMNS_BY_V).concat(since(HIDDEN_COLUMNS_BY_V));
  return hidden.concat(added.filter((k, i) => hidden.indexOf(k) < 0 && added.indexOf(k) === i));
}

/** the own screens as the browser keeps them; null when it cannot say: nothing saved, a broken text, a screen it cannot read */
export function storedScreens(storage: Pick<Storage, 'getItem'>): OwnScreen[] | null {
  try {
    const list = (JSON.parse(storage.getItem(KEY) ?? 'null') as Partial<Prefs> | null)?.screensOwn;
    const own = asOwn(list);
    return Array.isArray(list) && own.length === list.length ? own : null;
  } catch { return null; }
}
/** at start: screens that could not be read were not deleted by the owner, so the sheet must give them back (screens-sync.ts) */
export function forgetLostScreens(storage: Pick<Storage, 'getItem' | 'removeItem'>): void {
  if (!storedScreens(storage)) storage.removeItem(SCREENS_SYNCED_KEY);
}
try { if (globalThis.localStorage) forgetLostScreens(globalThis.localStorage); } catch { /* private window */ }

export const prefs = createStore<Prefs>(loadPrefs());
let saved = true; // the browser took the last write
let adopting = false;
prefs.subscribe(() => {
  if (adopting) return;
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(prefs.get())); saved = true; } catch { saved = false; /* private window */ }
});

export const setPrefs = (p: Partial<Prefs>): void => prefs.set({ ...prefs.get(), ...p });

let adopted: OwnScreen[] | null = null;
/** the list last taken from another tab: that tab writes it to the sheet itself */
export const adoptedScreens = (): OwnScreen[] | null => adopted;
/**
 * The own screens saved by another tab of this browser: every tab writes the whole view from its memory, so an old tab would
 * put its old list back over them. Only the screens are taken (each tab keeps its own page and filters) and nothing is
 * written here, so the view the other tab saved stays
 */
export function adoptStoredScreens(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): void {
  const own = saved && storage ? storedScreens(storage) : null;
  if (!own || JSON.stringify(own) === JSON.stringify(asOwn(prefs.get().screensOwn))) return;
  adopted = own;
  adopting = true;
  try { setPrefs(ownPatch(prefs.get(), own)); } finally { adopting = false; }
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === KEY) adoptStoredScreens(); });
  // a tab the browser had put to sleep
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') adoptStoredScreens(); });
}

// what "Reset view" clears: the look and the remembered choices, never the setup (owner 2026-11-23)
export const VIEW_KEYS = [KEY, 'accounts.strip-scroll', 'accounts.periods-scroll.period', 'accounts.periods-scroll.period.big', 'accounts.periods-scroll.adpPeriod', 'accounts.periods-scroll.adpPeriod.big', 'accounts.periods-scroll.mixPeriod', 'accounts.periods-scroll.mixPeriod.big', 'accounts-theme', 'accounts-palette', 'accounts.lang', 'accounts-panel-settings', 'accounts-settings-sections', 'accounts.watch', 'accounts.notify', 'accounts.panel-open', 'accounts.scrollbars'];

/** Reset view: account, tab, sort, columns, theme, language and open panels back to their defaults; the page reloads. The own
 * screens go with the view and come back from the sheet: with the list of the last sync gone too, their absence deletes nothing */
export function resetView(storage: Pick<Storage, 'removeItem'> | undefined = globalThis.localStorage, reload: () => void = () => location.reload()): void {
  try { VIEW_KEYS.concat(SCREENS_SYNCED_KEY).forEach((k) => storage?.removeItem(k)); } catch { /* private window */ }
  reload();
}

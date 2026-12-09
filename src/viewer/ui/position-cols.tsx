/// <reference lib="esnext" />
// The columns of the Positions table: our own and Fidelity's, with their cells (split out of Positions.tsx, review TS8)
import { TONE_CLASS } from './taxTone';
import type { Account, Position } from '../../shared/model';
import { dripMin, dripMinAdj, dripMinAdjUsd, rowDrip, rowDripAdj, rowDripAdjUsd } from '../app/drip';
import { weightedRate } from '../app/dividends';
import { totalsOf } from '../app/derive';
import { ATH_COL, FIELD_COLUMNS, LEVEL_COLUMNS, RANGE_KEYS, SWEEP_COL, fieldText, fieldValue, type FieldGroup } from '../app/position-columns';
import { RANGE_WINDOWS } from '../../shared/price-ranges';
import { candleToday } from '../app/price-candles';
import { SWEEP_CHIPS, sweeps } from '../../shared/price-candles';
import { ATH_HINT, ATH_LABEL, LEVEL_HINT, SWEEP_HINT, SWEEP_LABEL, levelLabel } from './LevelHints';
import { AthCell, LevelCell } from './LevelCell';
import { SweepChips } from './SweepChips';
import { RangeCell } from './RangeCell';
import { RANGE_HINT, RANGE_LABEL } from './RangeHints';
import { RangePctCell } from './RangePct';
import { type MergeKind } from '../app/merge';
import { type ChoiceMatch } from '../../shared/choice-filter';
import { t } from '../app/i18n';
import { prefs } from '../app/prefs';
import { FundamentalsCell } from './Fundamentals';
import { DRIP_ADJ_HINT, DRIP_ADJ_USD_HINT, DRIP_HINT, DRIP_MIN_ADJ_HINT, DRIP_MIN_ADJ_USD_HINT, DRIP_MIN_HINT, DRIP_MIN_USD_HINT, DRIP_USD_HINT, DripValue } from './Drip';
import { QUALIFIED_TONE_FIELD, type TaxTone } from '../app/qualified';
import { DASH, bigUsd, pct, qty, signedPct, signedUsd, signedUsdPct, siteDate, tone, usd } from '../app/format';
const toneOf = (v: unknown): TaxTone => (v === 'free' || v === 'qualified' || v === 'ordinary' ? v : 'plain');
// `merge`: how the column joins a ticker's rows of several accounts when merge is on (app/merge.ts), chosen with the column
export interface Col { key: string; label: string; group: string; ours?: true; merge: MergeKind; hint?: string; noFilter?: boolean; center?: boolean; full?: string; choices?: readonly string[]; match?: ChoiceMatch; cell: (p: Position) => React.ReactNode; total?: (ps: Position[], a: Account[]) => React.ReactNode; weighed?: boolean }

const sum = (ps: Position[], f: (p: Position) => number | undefined) => ps.reduce((s, p) => s + (f(p) ?? 0), 0);
// a total with nothing to weigh stays empty, not "--": the row is a total, not a position
const rateCell = (rate: number | undefined): string => (rate === undefined ? '' : pct(rate));
const glCell = (v: number | undefined, text: string) => <span className={tone(v)}>{text}</span>;

const dripOf = (p: Position, f: (d: { shares: number; usd: number }) => React.ReactNode, of = rowDrip) => { const d = of(p); return d ? f(d) : DASH; };

// the groups of the columns window, in Fidelity's words where it has them; the column names are short (owner 2026-11-25:
// Today's gain/loss -> Today's, Total gain/loss -> Total, Est. annual income -> Est. income, Payment frequency -> Frequency;
// then "in both i18n", the same way: words the column does not need go, Fidelity's full name stays as the hint)
// Our columns are several topic sections of the columns window (owner 2026-12-07: "our columns setup we also must separate
// by topic"); `own` marks a column as ours, which is what the table's one divider looks at, never the group name
const FLAGS = () => t('Our columns: Flags');
const DRIPS = () => t('Our columns: DRIP');
const RANGES_GROUP = () => t('Our columns: Ranges');
const LEVELS = () => t('Our columns: Candle levels');
const SIGNALS = () => t('Our columns: Signals');
const own = (group: () => string) => ({ group: group(), ours: true as const });
const GL = () => t('Gain/loss');
const ACCT = () => t('Account specifics');
const QUOTE = () => t('Quote data');
const DIV = () => t('Dividends and yield');
const FUND = () => t('Fundamentals');
const PERF = () => t('Performance');
const OTHER = () => t('Other');
const FIELD_GROUP: Record<FieldGroup, () => string> = { acct: ACCT, quote: QUOTE, div: DIV, fund: FUND, perf: PERF, other: OTHER };
// the names of the field columns, in Fidelity's words where it has them
const FIELD_LABEL = (): Record<string, [string, string]> => ({
  avgCost: [t('Average cost'), t('Average cost basis')], acctType: [t('Account type'), t('Account type')], costMethod: [t('Cost method'), t('Cost basis method')],
  hardToBorrow: [t('Hard to borrow'), t('Hard to borrow')], lastChange: [t('Change $'), t('Last price change')], lastChangePct: [t('Change %'), t('Last price change %')],
  open: [t('Open'), t('Open')], prevClose: [t('Previous close'), t('Previous close')], bid: [t('Bid'), t('Bid')], bidSize: [t('Bid size'), t('Bid size')],
  ask: [t('Ask'), t('Ask')], askSize: [t('Ask size'), t('Ask size')], volume: [t('Volume'), t('Volume')],
  avgVolume10: [t('10-day volume'), t('Avg. volume (10 day)')], avgVolume90: [t('90-day volume'), t('Avg. volume (90 day)')],
  high52Price: [t('52-week high'), t('52-week high')], low52Price: [t('52-week low'), t('52-week low')], high52Date: [t('High date'), t('52-week high date')], low52Date: [t('Low date'), t('52-week low date')],
  volatility30: [t('Volatility 30D'), t('Volatility (30 day)')], volatility250: [t('Volatility 1Y'), t('Volatility (1 year)')], dividendAmount: [t('Dividend'), t('Dividend amount')],
  peRatio: [t('P/E'), t('P/E ratio')], shortPct: [t('Short %'), t('Short %')], shortInterest: [t('Short interest'), t('Short interest')], shortRatio: [t('Short ratio'), t('Short interest ratio')],
  sharesOut: [t('Outstanding'), t('Shares outstanding')], earningsDate: [t('Earnings'), t('Earnings date')], analystRating: [t('Analysts'), t('Analyst ratings')],
  industry: [t('Industry'), t('Industry')], subIndustry: [t('Sub-industry'), t('Sub-industry')], morningstar: [t('Morningstar'), t('Morningstar rating')], morningstarCategory: [t('Category'), t('Morningstar category')],
  expenseGross: [t('Gross expense'), t('Gross expense ratio')], expenseNet: [t('Net expense'), t('Net expense ratio')],
  returnYtd: [t('YTD'), t('YTD return')], return1y: [t('1-year'), t('1-year return')], return3y: [t('3-year'), t('3-year return')], return5y: [t('5-year'), t('5-year return')], return10y: [t('10-year'), t('10-year return')],
  distRateDate: [t('Dist. date'), t('Dist. rate date')], secYieldDate: [t('SEC date'), t('SEC yield date')],
  volatility10: [t('Volatility 10D'), t('Volatility (10 day)')], volatility60: [t('Volatility 60D'), t('Volatility (60 day)')], volatility90: [t('Volatility 90D'), t('Volatility (90 day)')], volatility120: [t('Volatility 120D'), t('Volatility (120 day)')],
  prevShortInterest: [t('Prior short'), t('Previous short interest')], industryGroup: [t('Industry group'), t('Industry group')],
  news: [t('News'), t('Latest news headline')], holdingType: [t('Holding'), t('Holding type')], loaned: [t('Loaned'), t('Shares on loan')],
  qualifiedDiv: [t('Qualified'), t("How this position's dividends are taxed. In a Roth or HSA account: Tax-free; in another retirement account: Tax-deferred. Else Qualified once Fidelity's tax info marks one of the security's payments qualified. Until then an estimate: Likely qualified for a US common stock and a plain US stock fund, Likely ordinary (non-qualified) for real estate trusts and other funds. No data: nothing to estimate from. Empty: the security pays no dividend")],
  cusip: [t('CUSIP'), t('CUSIP')], securityType: [t('Type'), t('Security type')], optionable: [t('Optionable'), t('Optionable')], currency: [t('Currency'), t('Currency')],
});
const fieldCols = (): Col[] => {
  const label = FIELD_LABEL();
  return FIELD_COLUMNS.map((c) => ({ key: c.key, group: FIELD_GROUP[c.group](), merge: c.merge, label: label[c.key]?.[0] ?? c.key, hint: label[c.key]?.[1], cell: (p: Position) => {
    const text = fieldText(p, c) || DASH;
    // the news column shows how fresh the latest headline is, the headline itself in the tooltip
    if (c.key === 'news') return <span title={typeof p.fields.text === 'string' ? p.fields.text : undefined}>{text}</span>;
    // the tax kind in its colour, as everywhere in the app (ui/taxTone.ts)
    if (c.key === 'qualifiedDiv') return <span className={TONE_CLASS[toneOf(p.fields[QUALIFIED_TONE_FIELD])]}>{text}</span>;
    return c.format === 'signedPct' || c.format === 'signedUsd' ? glCell(fieldValue(p, c), text) : text;
  } }));
};
// The price ranges in percent (owner 2026-12-06: "1W range, 1M range, 1Q range, 6M range, 1Y range, 2Y range, 3Y range,
// 5Y range, 10Y range" right below the DRIPs; 2026-12-07: "all our ranges also should be % based", 52W range % among them
// "in proper asc column locations order"): one column a window, 1W 1M 1Q 6M 52W 2Y 3Y 5Y 10Y, static over accounts like
// the 52-week range; 52W range % shown by default, the others hidden (app/position-columns.ts DEFAULT_HIDDEN)
const rangeCols = (): Col[] => {
  const label = RANGE_LABEL();
  return RANGE_WINDOWS.map((w) => ({ key: RANGE_KEYS[w], merge: 'static' as MergeKind, ...own(RANGES_GROUP), label: label[w], hint: RANGE_HINT(w), cell: (p: Position) => <RangePctCell p={p} w={w} /> }));
};
// The candle levels (owner 2026-12-07, plan swing-low-screener section 0: "PDL % PDH % PWL % PWH % PML % PMH % PQL % PQH %
// PYL % PYH % ATH % and Sweep"): the last price against the previous candle's lowest and highest daily close, ATH %, and
// the confirmed sweeps as chips, right after our ranges behind a thin line, static over accounts like the ranges; all
// hidden by default (app/position-columns.ts NEW_COLUMNS_BY_V 15). Sweep offers its nine chips in a list; a pick finds
// a cell holding the chip among others (contains)
const levelCols = (): Col[] => [
  ...LEVEL_COLUMNS.map((c) => ({ key: c.key, merge: 'static' as MergeKind, ...own(LEVELS), label: levelLabel(c.tf, c.side), hint: LEVEL_HINT(c.tf, c.side), cell: (p: Position) => <LevelCell p={p} tf={c.tf} side={c.side} /> })),
  { key: ATH_COL, merge: 'static', ...own(LEVELS), label: ATH_LABEL, hint: ATH_HINT(), cell: (p: Position) => <AthCell p={p} /> },
  { key: SWEEP_COL, merge: 'static', ...own(SIGNALS), label: SWEEP_LABEL, hint: SWEEP_HINT(), choices: SWEEP_CHIPS, match: 'contains', cell: (p: Position) => <SweepChips p={p} list={sweeps(p.candles, candleToday())} /> },
];
const lowHigh = (p: Position): string => { const lo = p.fields.day_range_low; const hi = p.fields.day_range_high; return typeof lo === 'number' && typeof hi === 'number' ? `${usd(lo)} - ${usd(hi)}` : DASH; };

// The merge kind of each column (owner 2026-11-25, merge): "Today's $ should have sum of all Today's $ for all accounts.
// same for total. cost bases, value, quantity, also should be sum across accounts", "Today's % should be aggregated", "%
// of account should be aggregated, meaning for all 3 accts in total how much % this ticker is weighed", "last price is the
// same", "Dist rate, sec yield are static. est income aggregated. frequency, marketcap, 52-week, ex-date, pay day, sector -
// static"; DRIP and DRIP $: each account's own number added up, "when we have merge, we want to aggregate drips similarly
// like we do for gains". The ($ and %) pairs sum the dollars, their % is worked out as Today's % and Total %
export const COLUMNS = (): Col[] => [
  // The eight DRIP columns in the owner's order (2026-11-28): four pairs, Min. DRIP $, Min. DRIP, DRIP $, DRIP, and in each
  // pair the plain calculation first (named Non-adj., off unless turned on), then the regular one. The regular column is the
  // adjusted one, the buy or the threshold as an order Fidelity takes, worth at least $1 (derive.ts adjustedDrip), and
  // has the plain name. The keys keep their first meaning (drip = the calculation, dripAdj = the
  // order), so saved views stay as they are. A merged line adds up each account's order; Min. DRIP is the threshold,
  // from the last price and the dividend only, so static. What shows by default: app/position-columns.ts DEFAULT_HIDDEN
  // a stock's ticker page of the Stocks app, in a window over Positions; an ETF's arrow dimmed (owner 2026-12-01; ui/Fundamentals.tsx)
  // first and short (owner 2026-12-02: "fundamentals as a first column and name it Fund. to save some space while tooltip should be clear")
  // one letter, as narrow as it gets (owner 2026-12-02: "instead of Fund. -> F ... arrows should stay below F"); the full name in the columns list
  { key: 'fundamentals', merge: 'static', noFilter: true, center: true, label: 'F', full: t('F (Fundamentals)'), ...own(FLAGS), hint: t('F = Fundamentals: the ↗ of a stock opens its ticker page of the Stocks app (fundamentals, statements, peers, DCF) in a window over Positions, with a link to the same page in a new tab; the ↗ of an ETF or a fund is dimmed until the ETFs hub has a ticker page'), cell: (p) => <FundamentalsCell p={p} empty={DASH} /> },
  { key: 'dripMinUsd', merge: 'static', label: t('Non-adj. min. DRIP $'), ...own(DRIPS), hint: DRIP_MIN_USD_HINT(), cell: (p) => dripOf(p, (d) => <DripValue value={d.usd} as="usd" min />, dripMin) },
  { key: 'dripMinAdjUsd', merge: 'static', label: t('Min. DRIP $'), ...own(DRIPS), hint: DRIP_MIN_ADJ_USD_HINT(), cell: (p) => { const v = dripMinAdjUsd(p); return v === null ? DASH : <DripValue value={v} as="usd" min />; } },
  { key: 'dripMin', merge: 'static', label: t('Non-adj. min. DRIP'), ...own(DRIPS), hint: DRIP_MIN_HINT(), cell: (p) => dripOf(p, (d) => <DripValue value={d.shares} as="shares" min />, dripMin) },
  { key: 'dripMinAdj', merge: 'static', label: t('Min. DRIP'), ...own(DRIPS), hint: DRIP_MIN_ADJ_HINT(), cell: (p) => dripOf(p, (d) => <DripValue value={d.shares} as="shares" min />, dripMinAdj) },
  { key: 'dripUsd', merge: 'sum', label: t('Non-adj. DRIP $'), ...own(DRIPS), hint: DRIP_USD_HINT(), cell: (p) => dripOf(p, (d) => <DripValue value={d.usd} as="usd" />) },
  { key: 'dripAdjUsd', merge: 'sum', label: 'DRIP $', ...own(DRIPS), hint: DRIP_ADJ_USD_HINT(), cell: (p) => { const v = rowDripAdjUsd(p); return v === null ? DASH : <DripValue value={v} as="usd" />; } },
  { key: 'drip', merge: 'sum', label: t('Non-adj. DRIP'), ...own(DRIPS), hint: DRIP_HINT(), cell: (p) => dripOf(p, (d) => <DripValue value={d.shares} as="shares" />) },
  { key: 'dripAdj', merge: 'sum', label: 'DRIP', ...own(DRIPS), hint: DRIP_ADJ_HINT(), cell: (p) => { const d = rowDripAdj(p); return d === null ? DASH : <DripValue value={d.shares} as="shares" />; } },
  ...rangeCols(),
  ...levelCols(),
  { key: 'todayGlPct', merge: 'recomputed', group: GL(), label: t("Today's %"), hint: t("Today's gain/loss %"), cell: (p) => glCell(p.todayGlPct, signedPct(p.todayGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGlPct ?? undefined, signedPct(x.todayGlPct)); } },
  { key: 'todayGl', merge: 'sum', group: GL(), label: t("Today's $"), hint: t("Today's gain/loss $"), cell: (p) => glCell(p.todayGl, signedUsd(p.todayGl)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGl, signedUsd(x.todayGl)); } },
  { key: 'totalGlPct', merge: 'recomputed', group: GL(), label: t('Total %'), hint: t('Total gain/loss %'), cell: (p) => glCell(p.totalGlPct, signedPct(p.totalGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGlPct ?? undefined, signedPct(x.totalGlPct)); } },
  { key: 'totalGl', merge: 'sum', group: GL(), label: t('Total $'), hint: t('Total gain/loss $'), cell: (p) => glCell(p.totalGl, signedUsd(p.totalGl)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGl, signedUsd(x.totalGl)); } },
  { key: 'costBasisTotal', merge: 'sum', group: ACCT(), label: t('Cost basis'), hint: t('Cost basis total'), cell: (p) => usd(p.costBasisTotal) },
  { key: 'currentValue', merge: 'sum', group: ACCT(), label: t('Value'), hint: t('Current value'), cell: (p) => usd(p.currentValue), total: (_ps, a) => usd(totalsOf(a).balance) },
  { key: 'quantity', merge: 'sum', group: ACCT(), label: t('Quantity'), cell: (p) => qty(p.quantity) },
  { key: 'lastPrice', merge: 'static', group: QUOTE(), label: t('Last price'), cell: (p) => usd(p.lastPrice) },
  { key: 'percentOfAccount', merge: 'recomputed', group: ACCT(), label: t('Account %'), hint: t('The share of the account this position is; of all the shown accounts on a merged line'), cell: (p) => pct(p.percentOfAccount) },
  // their totals are the rates weighed by value over every security, one without the rate ("--") counting as 0
  // (derive.ts weightedRate)
  { key: 'distRate', merge: 'static', group: DIV(), label: t('Dist. rate'), cell: (p) => pct(p.distRate), total: (ps) => rateCell(weightedRate(ps, (p) => p.distRate)), weighed: true },
  { key: 'secYield', merge: 'static', group: DIV(), label: t('SEC yield'), cell: (p) => pct(p.secYield), total: (ps) => rateCell(weightedRate(ps, (p) => p.secYield)), weighed: true },
  { key: 'estAnnualIncome', merge: 'sum', group: DIV(), label: t('Est. income'), hint: t('Est. annual income'), cell: (p) => usd(p.estAnnualIncome), total: (ps) => usd(sum(ps, (p) => p.estAnnualIncome)) },
  { key: 'paymentFrequency', merge: 'static', group: DIV(), label: t('Frequency'), hint: t('Payment frequency'), cell: (p) => p.paymentFrequency ?? DASH },
  { key: 'marketCap', merge: 'static', group: QUOTE(), label: t('Market cap'), cell: (p) => (p.marketCapText ?? bigUsd(p.marketCap)) },
  // Fidelity's 52-week range, back among its columns after Market cap (owner 2026-12-06: "remove that 52w % and then move
  // 52w $ range column where its previously was ... rename 52w $ to 52W range"; prefs MOVED_COLUMNS_BY_V 11)
  { key: 'high52', merge: 'static', group: QUOTE(), label: t('52W range'), hint: t('52-week range: the low and high prices, the diamond is the last price'), cell: (p) => <RangeCell last={p.lastPrice} low={p.low52} high={p.high52} title={`${usd(p.low52)} - ${usd(p.high52)}`} /> },
  { key: 'exDate', merge: 'static', group: DIV(), label: t('Ex-date'), cell: (p) => siteDate(p.exDate) },
  { key: 'payDate', merge: 'static', group: DIV(), label: t('Pay date'), cell: (p) => siteDate(p.payDate) },
  { key: 'sector', merge: 'static', group: QUOTE(), label: t('Sector'), cell: (p) => p.sector ?? DASH },
  // the rest of Fidelity's columns, hidden until turned on (prefs NEW_COLUMN_KEYS)
  { key: 'todayGlBoth', merge: 'sum', group: GL(), label: t("Today's $ & %"), hint: t("Today's gain/loss ($ and %)"), cell: (p) => glCell(p.todayGl, p.todayGl === undefined ? DASH : signedUsdPct(p.todayGl, p.todayGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGl, signedUsdPct(x.todayGl, x.todayGlPct)); } },
  { key: 'totalGlBoth', merge: 'sum', group: GL(), label: t('Total $ & %'), hint: t('Total gain/loss ($ and %)'), cell: (p) => glCell(p.totalGl, p.totalGl === undefined ? DASH : signedUsdPct(p.totalGl, p.totalGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGl, signedUsdPct(x.totalGl, x.totalGlPct)); } },
  { key: 'dayRange', merge: 'static', group: QUOTE(), label: t("Day's range"), cell: lowHigh },
  ...fieldCols(),
];

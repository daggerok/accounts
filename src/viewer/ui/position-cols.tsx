/// <reference lib="esnext" />
// The columns of the Positions table: our own and Fidelity's, with their cells (split out of Positions.tsx, review TS8)
import { TONE_CLASS } from './taxTone';
import type { Account, Position } from '../../shared/model';
import { dripMin, dripMinAdj, dripMinAdjUsd, rowDrip, rowDripAdj, rowDripAdjUsd } from '../app/drip';
import { weightedRate } from '../app/dividends';
import { totalsOf } from '../app/derive';
import { ATH_COL, FIELD_COLUMNS, LEVEL_COLUMNS, RANGE_KEYS, RATE_KEYS, SWEEP_COL, TR_KEYS, fieldText, fieldValue, type FieldGroup } from '../app/position-columns';
import { xirrText } from '../app/rate-text';
import { trTotal, xirrTotal } from '../app/total-return';
import { AdjustedCostCell, RateCell, TrCell } from './TrCell';
import { RATE_HINT, TR_HINT, rateFullLabel, rateLabel, trLabel, trFullLabel } from './TrHints';
import { RANGE_WINDOWS } from '../../shared/price-ranges';
import { candleToday } from '../app/price-candles';
import { SWEEP_CHIPS, sweeps } from '../../shared/price-candles';
import { ATH_HINT, ATH_LABEL, LEVEL_HINT, SWEEP_HINT, SWEEP_LABEL, levelLabel } from './LevelHints';
import { AthCell, LevelCell } from './LevelCell';
import { SweepChips } from './SweepChips';
import { priceCell } from './PriceMark';
import { RangeCell } from './RangeCell';
import { RANGE_HINT, RANGE_LABEL } from './RangeHints';
import { RangePctCell } from './RangePct';
import { ADJ_COST } from '../app/position-columns';
import { adjustedCost, fdYield, yieldOnCost, yieldOnCostTotal } from '../app/dividend-columns';
import { GrowthCell } from './GrowthCell';
import { qualityCols } from './quality-cols';
import { type MergeKind } from '../app/merge';
import { type ChoiceMatch } from '../../shared/choice-filter';
import { t } from '../app/i18n';
import { prefs } from '../app/prefs';
import { DRIP_ADJ_HINT, DRIP_ADJ_USD_HINT, DRIP_HINT, DRIP_MIN_ADJ_HINT, DRIP_MIN_ADJ_USD_HINT, DRIP_MIN_HINT, DRIP_MIN_USD_HINT, DRIP_USD_HINT, DripValue } from './Drip';
import { QUALIFIED_TONE_FIELD, type TaxTone } from '../app/qualified';
import { DASH, bigUsd, pct, qty, signedPct, signedUsd, signedUsdPct, siteDate, tone, usd } from '../app/format';
const DGR_NOTE = () => t('From the yearly dividends the Stocks app publishes, split adjusted, special payments included. Empty for a fund (no published file has its yearly payments), and for a stock with fewer than 7 full years of dividends or a year without one');
const toneOf = (v: unknown): TaxTone => (v === 'free' || v === 'qualified' || v === 'ordinary' ? v : 'plain');
// `merge`: how the column joins a ticker's rows of several accounts when merge is on (app/merge.ts), chosen with the column
export interface Col { key: string; label: string; group: string; ours?: true; merge: MergeKind; hint?: string; noFilter?: boolean; levels?: boolean; computed?: boolean; examples?: readonly string[]; center?: boolean; /** words: the name and the values at the left, every other column is numbers, at the right */ text?: true; full?: string; choices?: readonly string[]; match?: ChoiceMatch; choiceName?: (choice: string) => string; choiceHint?: (choice: string) => string | undefined; /** what to measure the width by, when the cell draws something other than its text */ widthText?: (p: Position) => string; cell: (p: Position) => React.ReactNode; total?: (ps: Position[], a: Account[]) => React.ReactNode; weighed?: boolean }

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
const DRIPS = () => t('Our DRIP');
const RANGES_GROUP = () => t('Our Ranges');
const LEVELS = () => t('Our Candle levels');
const SIGNALS = () => t('Our Signals');
const TR_GROUP = () => t('Our Total return');
const own = (group: () => string) => ({ group: group(), ours: true as const });
const GL = () => t('Gain/loss');
const ACCT = () => t('Account specifics');
const QUOTE = () => t('Quote data');
const DIV = () => t('Dividends and yield');
const FUND = () => t('Fundamentals');
const PERF = () => t('Performance');
const OTHER = () => t('Other');
const FIELD_GROUP: Record<FieldGroup, () => string> = { acct: ACCT, quote: QUOTE, div: DIV, fund: FUND, perf: PERF, other: OTHER };
// the names of the field columns, in Fidelity's words where it has them, and what each shows (owner 2026-12-09: "How for
// example I can know what is SEC yield?"): the hint starts with Fidelity's full name when the head shows a short one, then
// says in plain words what the number is, where it comes from and how to read it (column-hints.test.ts keeps it so)
const volatility = (name: string, span: string): string => t('{name}: how much the price swung over {span}: the spread of the daily price changes, scaled to a year, in percent. Higher means a bumpier price. From Fidelity', { name, span });
const recent = (name: string, span: string): string => t("{name}: the security's return over {span}, as Fidelity reports it", { name, span });
const longReturn = (name: string, span: string): string => t("{name}: the security's return over {span}, as Fidelity reports it; long returns of funds are usually yearly averages (annualized)", { name, span });
const FIELD_LABEL = (): Record<string, [label: string, hint: string, full?: string]> => ({
  avgCost: [t('Average cost'), t('Average cost basis: the cost basis divided by the shares, what one share cost on average. From Fidelity'), t('Average cost (AVG cost basis)')],
  acctType: [t('Account type'), t('The kind of the account as Fidelity names it, for example Brokerage or ROTH IRA. Empty on a merged line')],
  costMethod: [t('Cost method'), t('Cost basis method: how Fidelity picks the shares a sale takes for the taxable gain, for example FIFO (first in, first out) or Average cost. On a merged line only when every account uses the same')],
  hardToBorrow: [t('Hard to borrow'), t("Fidelity's ✓: the shares are scarce to borrow, so selling them short is hard or costly. Matters only to short sellers")],
  lastChange: [t('Change $'), t("Last price change: how many dollars one share's price moved since the previous close. From Fidelity")],
  lastChangePct: [t('Change %'), t('Last price change %: Change $ as a percent of the previous close. From Fidelity')],
  open: [t('Open'), t("The price of the first trade of today's session. From Fidelity")],
  prevClose: [t('Previous close'), t('The last price of the previous trading day; Change $ and Change % are counted from it. From Fidelity')],
  bid: [t('Bid'), t('The highest price a buyer offers right now: a market order to sell fills near it. The gap up to Ask is the spread, a cost of trading. From Fidelity')],
  bidSize: [t('Bid size'), t('How many shares buyers want at the Bid price right now. From Fidelity')],
  ask: [t('Ask'), t('The lowest price a seller asks right now: a market order to buy fills near it. The gap down to Bid is the spread, a cost of trading. From Fidelity')],
  askSize: [t('Ask size'), t('How many shares sellers offer at the Ask price right now. From Fidelity')],
  volume: [t('Volume'), t('The shares traded today so far; next to the 10-day and 90-day volume it shows an unusual day. From Fidelity')],
  avgVolume10: [t('10-day volume'), t('Avg. volume (10 day): the shares traded on an average day of the last 10 trading days. From Fidelity')],
  avgVolume90: [t('90-day volume'), t('Avg. volume (90 day): the shares traded on an average day of the last 90 trading days. From Fidelity')],
  high52Price: [t('52-week high'), t('The highest price of the last 52 weeks, prices inside a day included. From Fidelity')],
  low52Price: [t('52-week low'), t('The lowest price of the last 52 weeks, prices inside a day included. From Fidelity')],
  high52Date: [t('High date'), t('52-week high date: the day the price reached its 52-week high. From Fidelity')],
  low52Date: [t('Low date'), t('52-week low date: the day the price fell to its 52-week low. From Fidelity')],
  volatility30: [t('Volatility 30D'), volatility(t('Volatility (30 day)'), t('the last 30 days'))],
  volatility250: [t('Volatility 1Y'), volatility(t('Volatility (1 year)'), t('the last 250 trading days, about a year'))],
  dividendAmount: [t('Dividend per share'), t('Dividend per share: the latest payment per share Fidelity lists. Times the payments a year and divided by the price it gives the Dist. rate')],
  peRatio: [t('P/E'), t("P/E ratio: the price divided by the company's earnings per share of the last 12 months: the dollars paid for $1 of a year's profit. Empty when there is no profit. From Fidelity")],
  shortPct: [t('Short %'), t('Short interest as a percent of the float (the shares free to trade): the shares sold short and not yet bought back. High means many bet on a fall. Reported twice a month; from Fidelity')],
  shortInterest: [t('Short interest'), t('The number of shares sold short and not yet bought back. Reported twice a month; from Fidelity')],
  shortRatio: [t('Short ratio'), t('Short interest ratio (days to cover): the short interest divided by the average daily volume, how many days of usual trading it takes to buy every short share back. From Fidelity')],
  sharesOut: [t('Outstanding'), t("Shares outstanding: all the company's shares held by investors; Market cap is these times the price. From Fidelity")],
  earningsDate: [t('Earnings'), t('Earnings date: the day the company announces (or announced) its quarterly results, as Fidelity lists it')],
  analystRating: [t('Analysts'), t("Analyst ratings: Fidelity's Equity Summary Score, one rating from Very bearish to Very bullish built from many independent analysts' ratings weighed by their past accuracy (LSEG StarMine). Sorted by the score. An opinion, not advice")],
  industry: [t('Industry'), t("The company's industry as Fidelity classifies it: narrower than Sector and Industry group, wider than Sub-industry")],
  subIndustry: [t('Sub-industry'), t("The narrowest group of the company's business as Fidelity classifies it, inside Industry")],
  morningstar: [t('Morningstar'), t("Morningstar rating: 1 to 5 stars for a fund's past returns after risk and costs, against the funds of its Morningstar category. It looks back, it is no forecast; funds only")],
  morningstarCategory: [t('Category'), t('Morningstar category: the group of similar funds Morningstar puts the fund in, for example Large Blend; the stars compare the fund within it')],
  expenseGross: [t('Gross expense'), t("Gross expense ratio: the fund's yearly costs as a percent of its assets, before fee waivers. Taken out of the fund's value, never billed to you")],
  expenseNet: [t('Net expense'), t("Net expense ratio: the fund's yearly costs you really pay, after the fund company's fee waivers or reimbursements, as a percent of its assets. The SEC yield is already counted after them")],
  returnYtd: [t('YTD'), recent(t('YTD return'), t('this year so far'))],
  return1y: [t('1-year'), recent(t('1-year return'), t('the last 12 months'))],
  return3y: [t('3-year'), longReturn(t('3-year return'), t('the last 3 years'))],
  return5y: [t('5-year'), longReturn(t('5-year return'), t('the last 5 years'))],
  return10y: [t('10-year'), longReturn(t('10-year return'), t('the last 10 years'))],
  distRateDate: [t('Dist. date'), t('Dist. rate date: the day Fidelity last worked out the distribution rate (Dist. rate)')],
  secYieldDate: [t('SEC date'), t('SEC yield date: the day the SEC yield is measured to, as the fund reports it')],
  volatility10: [t('Volatility 10D'), volatility(t('Volatility (10 day)'), t('the last 10 days'))],
  volatility60: [t('Volatility 60D'), volatility(t('Volatility (60 day)'), t('the last 60 days'))],
  volatility90: [t('Volatility 90D'), volatility(t('Volatility (90 day)'), t('the last 90 days'))],
  volatility120: [t('Volatility 120D'), volatility(t('Volatility (120 day)'), t('the last 120 days'))],
  prevShortInterest: [t('Prior short'), t('Previous short interest: the short interest of the report before the latest; next to Short interest it shows whether short selling grows or shrinks. From Fidelity')],
  industryGroup: [t('Industry group'), t('The group of industries between Sector and Industry, as Fidelity classifies the company')],
  news: [t('News'), t('Latest news headline: how fresh the newest headline about the security on Fidelity is; the headline itself is in the cell tooltip')],
  holdingType: [t('Holding'), t('Holding type: how the shares are held in the account, for example Cash (paid in full) or Margin (bought partly with borrowed money). On a merged line only when every account agrees')],
  loaned: [t('Loaned'), t('Shares on loan: ✓ when Fidelity lends out shares of this position (its Fully Paid Lending program). On a merged line ✓ when any account lends')],
  qualifiedDiv: [t('Qualified'), t("How this position's dividends are taxed. In a Roth or HSA account: Tax-free; in another retirement account: Tax-deferred. Else Qualified once Fidelity's tax info marks one of the security's payments qualified. Until then an estimate: Likely qualified for a US common stock and a plain US stock fund, Likely ordinary (non-qualified) for real estate trusts and other funds. No data: nothing to estimate from. Empty: the security pays no dividend")],
  cusip: [t('CUSIP'), t('The 9-character code that identifies a US or Canadian security, used on tax forms and in transfers')],
  securityType: [t('Type'), t('Security type: what the security is as Fidelity names it, for example Equity, ETF or Mutual fund')],
  optionable: [t('Optionable'), t('✓: options are traded on this security')],
  currency: [t('Currency'), t('The currency the security is priced in, as Fidelity gives it')],
});
const fieldCols = (): Col[] => {
  const label = FIELD_LABEL();
  return FIELD_COLUMNS.map((c) => ({ key: c.key, group: FIELD_GROUP[c.group](), merge: c.merge, ...(c.format === 'text' ? { text: true as const } : {}), label: label[c.key]?.[0] ?? c.key, full: label[c.key]?.[2], hint: label[c.key]?.[1], cell: (p: Position) => {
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
// The TR columns (owner 2026-12-14, plan personal-perf-columns sections 7.3 and 9): the owner's own total return per
// ticker from his transactions, in percent and in dollars, for the 17 periods of Summary in its order (WTD ... 10Y, All),
// right after Sweep; worked out again for a merged line over its accounts (app/total-return.ts withTr), so blank in the
// merge. A total row adds the dollars up and puts them over the summed bases, never an average of percents
const trCols = (): Col[] => TR_KEYS.map((c) => ({
  key: c.key, merge: 'blank' as MergeKind, ...own(TR_GROUP), label: trLabel(c.period, c.unit), full: trFullLabel(c.period, c.unit), hint: TR_HINT(c.period, c.unit),
  cell: (p: Position) => <TrCell p={p} period={c.period} unit={c.unit} off={p.trOff} />, weighed: true,
  total: (ps: Position[]) => {
    const x = trTotal(ps.map((p) => p.tr?.[c.period]));
    const v = c.unit === 'pct' ? x.pct : x.usd;
    return glCell(v ?? undefined, v === null ? '' : c.unit === 'pct' ? signedPct(v) : signedUsd(v));
  },
}));
// XIRR and TWR of a year and longer (owner 2026-12-22), after the TR columns and in their group; worked out again for a
// merged line. A total row puts the money of all the lines together for the XIRR; the TWR of several tickers does not add up
const rateCols = (): Col[] => RATE_KEYS.map((c) => ({
  key: c.key, merge: 'blank' as MergeKind, ...own(TR_GROUP), label: rateLabel(c.period, c.kind), full: rateFullLabel(c.period, c.kind), hint: RATE_HINT(c.period, c.kind),
  cell: (p: Position) => <RateCell p={p} period={c.period} kind={c.kind} off={p.trOff} />, weighed: true,
  total: (ps: Position[]) => {
    const x = c.kind === 'xirr' ? xirrTotal(ps.map((p) => p.tr?.[c.period])) : null;
    return glCell(x?.pct, x ? xirrText(x) : '');
  },
}));
const lowHigh = (p: Position): string => { const lo = p.fields.day_range_low; const hi = p.fields.day_range_high; return typeof lo === 'number' && typeof hi === 'number' ? `${usd(lo)} - ${usd(hi)}` : DASH; };

// The merge kind of each column (owner 2026-11-25, merge): "Today's $ should have sum of all Today's $ for all accounts.
// same for total. cost bases, value, quantity, also should be sum across accounts", "Today's % should be aggregated", "%
// of account should be aggregated, meaning for all 3 accts in total how much % this ticker is weighed", "last price is the
// same", "Dist rate, sec yield are static. est income aggregated. frequency, marketcap, 52-week, ex-date, pay day, sector -
// static"; DRIP and DRIP $: each account's own number added up, "when we have merge, we want to aggregate drips similarly
// like we do for gains". The ($ and %) pairs sum the dollars, their % is worked out as Today's % and Total %
/** a column's name by its key, for texts that name a column (the Screens details); the key itself when nothing names it */
export const columnLabel = (key: string): string => COLUMNS().find((c) => c.key === key)?.label ?? FIELD_LABEL()[key]?.[0] ?? key;

export const COLUMNS = (): Col[] => [
  // The eight DRIP columns in the owner's order (2026-11-28): four pairs, Min. DRIP $, Min. DRIP, DRIP $, DRIP, and in each
  // pair the plain calculation first (named Non-adj., off unless turned on), then the regular one. The regular column is the
  // adjusted one, the buy or the threshold as an order Fidelity takes, worth at least $1 (derive.ts adjustedDrip), and
  // has the plain name. The keys keep their first meaning (drip = the calculation, dripAdj = the
  // order), so saved views stay as they are. A merged line adds up each account's order; Min. DRIP is the threshold,
  // from the last price and the dividend only, so static. What shows by default: app/position-columns.ts DEFAULT_HIDDEN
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
  ...trCols(),
  ...rateCols(),
  ...qualityCols(),
  { key: 'todayGlPct', merge: 'recomputed', group: GL(), label: t("Today's %"), hint: t("Today's gain/loss %: how much the position's value moved today, as a percent of its value at the previous close. From Fidelity"), cell: (p) => glCell(p.todayGlPct, signedPct(p.todayGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGlPct ?? undefined, signedPct(x.todayGlPct)); } },
  { key: 'todayGl', merge: 'sum', group: GL(), label: t("Today's $"), hint: t("Today's gain/loss $: the dollars the position gained or lost today, the shares times the price move since the previous close. From Fidelity"), cell: (p) => glCell(p.todayGl, signedUsd(p.todayGl)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGl, signedUsd(x.todayGl)); } },
  { key: 'totalGlPct', merge: 'recomputed', group: GL(), label: t('Total %'), hint: t('Total gain/loss %: Total $ as a percent of the cost basis, how far the position is up or down since it was bought. From Fidelity'), cell: (p) => glCell(p.totalGlPct, signedPct(p.totalGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGlPct ?? undefined, signedPct(x.totalGlPct)); } },
  { key: 'totalGl', merge: 'sum', group: GL(), label: t('Total $'), hint: t('Total gain/loss $: the value minus the cost basis, the profit (green) or loss (red) not yet taken by a sale. From Fidelity'), cell: (p) => glCell(p.totalGl, signedUsd(p.totalGl)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGl, signedUsd(x.totalGl)); } },
  { key: 'costBasisTotal', merge: 'sum', group: ACCT(), label: t('Cost basis'), hint: t('Cost basis total: what the shares held cost, reinvested dividends included, as Fidelity keeps it for the taxes. Total $ is counted from it'), cell: (p) => usd(p.costBasisTotal) },
  { key: ADJ_COST, merge: 'blank', group: ACCT(), label: t('Adjusted CB'), full: t('Adjusted CB (cost basis less dividends)'), hint: t('Adjusted cost basis: the Cost basis less every dividend your transactions show for the ticker since the first buy of the shares held now, what the holding still costs you after its payouts; below 0 the dividends have paid it back. A reinvested dividend is in the Cost basis as a purchase, so it is taken off too. Worked out by the app, not a tax number. Empty when the transactions do not reach back to the first buy or do not add up to the shares held'), weighed: true,
    cell: (p) => <AdjustedCostCell p={p} />, total: (ps) => { const costed = ps.filter((p) => (p.costBasisTotal ?? 0) > 0); return costed.length && costed.every((p) => adjustedCost(p) !== undefined) ? usd(sum(costed, adjustedCost)) : ''; } },
  { key: 'currentValue', merge: 'sum', group: ACCT(), label: t('Value'), hint: t('Current value: Quantity times Last price, from Fidelity. On a merged line the sum over the shown accounts'), cell: (p) => usd(p.currentValue), total: (_ps, a) => usd(totalsOf(a).balance) },
  { key: 'quantity', merge: 'sum', group: ACCT(), label: t('Quantity'), hint: t('The shares (or fund units) held in the account, from Fidelity. On a merged line the sum over the shown accounts'), cell: (p) => qty(p.quantity) },
  { key: 'lastPrice', merge: 'static', group: QUOTE(), label: t('Last price'), hint: t('The latest price of one share Fidelity gives; a mutual fund has one price a day, its last NAV. Value, Today\'s and Total are counted from it'), cell: (p) => priceCell(p.lastPrice) },
  { key: 'percentOfAccount', merge: 'recomputed', group: ACCT(), label: t('Account %'), hint: t('The share of the account this position is; of all the shown accounts on a merged line'), cell: (p) => pct(p.percentOfAccount) },
  // their totals are the rates weighed by value over every security, one without the rate ("--") counting as 0
  // (derive.ts weightedRate)
  { key: 'distRate', merge: 'static', group: DIV(), label: t('Dist. rate'), hint: t("Dist. rate (Fidelity's distribution yield): the latest payment per share times the payments a year, divided by today's price. The payments can include option premium, return of capital or capital gains, so it can be much higher than what the fund earns. A Dist. rate far above the SEC yield means the payouts come from more than the fund's income (option income, return of capital), typical for covered-call funds"), cell: (p) => pct(p.distRate), total: (ps) => rateCell(weightedRate(ps, (p) => p.distRate)), weighed: true },
  { key: 'fdYield', merge: 'static', group: DIV(), label: t('FD Yield'), full: t('FD Yield (forward dividend yield)'), hint: t("Forward dividend yield: the latest regular payment per share times the payments a year, over the Last price of now. The Dist. rate is the same idea worked out by Fidelity on the day of Dist. date, so the two can differ when the price has moved since. Empty when Fidelity gives no payment or no frequency"), cell: (p) => pct(fdYield(p)), total: (ps) => rateCell(weightedRate(ps, fdYield)), weighed: true },
  { key: 'yoc', merge: 'recomputed', group: DIV(), label: t('YoC'), full: t('YoC (yield on cost)'), hint: t('Yield on cost: the same forward dividend (the latest regular payment per share times the payments a year) over your Average cost, what the money you paid earns in a year. Over the FD Yield when you bought cheaper than now'), cell: (p) => pct(yieldOnCost(p)), total: (ps) => rateCell(yieldOnCostTotal(ps)), weighed: true },
  { key: 'avgDgr5y', merge: 'static', group: DIV(), label: t('AVG DGR 5Y'), full: t('AVG DGR 5Y (average dividend growth rate)'), hint: `${t('Average dividend growth rate, 5 years: the mean of the five year-over-year changes of the yearly dividend per share over the last 5 full calendar years')}. ${DGR_NOTE()}`, cell: (p) => <GrowthCell p={p} of="avg" /> },
  { key: 'minDgr5y', merge: 'static', group: DIV(), label: t('Min DGR 5Y'), full: t('Min DGR 5Y (lowest dividend growth rate)'), hint: `${t('Lowest dividend growth rate, 5 years: the worst of the five year-over-year changes of the yearly dividend per share over the last 5 full calendar years; below 0 the dividend was cut in that year')}. ${DGR_NOTE()}`, cell: (p) => <GrowthCell p={p} of="min" /> },
  { key: 'secYield', merge: 'static', group: DIV(), label: t('SEC yield'), hint: t("SEC yield: the standardized 30-day yield the SEC prescribes for funds: the dividends and interest the fund earned over the last 30 days, after its expenses, annualized and divided by the price. One formula for every fund, so funds compare fairly. Fidelity shows it for funds, stocks have none. A Dist. rate far above the SEC yield means the payouts come from more than the fund's income (option income, return of capital), typical for covered-call funds"), cell: (p) => pct(p.secYield), total: (ps) => rateCell(weightedRate(ps, (p) => p.secYield)), weighed: true },
  { key: 'estAnnualIncome', merge: 'sum', group: DIV(), label: t('Est. income'), hint: t("Est. annual income: Fidelity's estimate of the dividends or interest this position pays in a year at today's rate, the shares times the yearly payment per share Fidelity expects. An estimate, not a promise; on a merged line the sum over the accounts"), cell: (p) => usd(p.estAnnualIncome), total: (ps) => usd(sum(ps, (p) => p.estAnnualIncome)) },
  { key: 'paymentFrequency', merge: 'static', text: true, group: DIV(), label: t('Frequency'), hint: t('Payment frequency: how often the security pays, as Fidelity lists it, for example Monthly or Quarterly. The Dist. rate multiplies the latest payment by the payments a year'), cell: (p) => p.paymentFrequency ?? DASH },
  { key: 'marketCap', merge: 'static', group: QUOTE(), label: t('Market cap'), hint: t("Market capitalization: the market value of all the company's shares, the price times the shares outstanding. From Fidelity; empty when it gives none, often for funds"), cell: (p) => (p.marketCapText ?? bigUsd(p.marketCap)) },
  // Fidelity's 52-week range, back among its columns after Market cap (owner 2026-12-06: "remove that 52w % and then move
  // 52w $ range column where its previously was ... rename 52w $ to 52W range"; prefs MOVED_COLUMNS_BY_V 11)
  { key: 'high52', merge: 'static', group: QUOTE(), label: t('52W range'), hint: t('52-week range: the lowest and highest price of the last 52 weeks from Fidelity, prices inside a day included; the diamond is the last price. Our 52W range % uses daily closes instead'), cell: (p) => <RangeCell last={p.lastPrice} low={p.low52} high={p.high52} title={`${usd(p.low52)} - ${usd(p.high52)}`} /> },
  { key: 'exDate', merge: 'static', group: DIV(), label: t('Ex-date'), hint: t('Ex-dividend date: to get the dividend the shares must be owned before this day; a buy on it or later gets only the next one. From Fidelity'), cell: (p) => siteDate(p.exDate) },
  { key: 'payDate', merge: 'static', group: DIV(), label: t('Pay date'), hint: t('The day the dividend of that ex-date is paid into the account. From Fidelity'), cell: (p) => siteDate(p.payDate) },
  { key: 'sector', merge: 'static', text: true, group: QUOTE(), label: t('Sector'), hint: t('The widest group of the economy the company belongs to, as Fidelity classifies it (the Stocks app where Fidelity gives none), for example Technology or Health Care; narrower: Industry group, Industry, Sub-industry'), cell: (p) => p.sector ?? DASH },
  // the rest of Fidelity's columns, hidden until turned on (prefs NEW_COLUMN_KEYS)
  { key: 'todayGlBoth', merge: 'sum', group: GL(), label: t("Today's $ & %"), hint: t("Today's gain/loss ($ and %): Today's $ and Today's % in one cell"), cell: (p) => glCell(p.todayGl, p.todayGl === undefined ? DASH : signedUsdPct(p.todayGl, p.todayGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.todayGl, signedUsdPct(x.todayGl, x.todayGlPct)); } },
  { key: 'totalGlBoth', merge: 'sum', group: GL(), label: t('Total $ & %'), hint: t('Total gain/loss ($ and %): Total $ and Total % in one cell'), cell: (p) => glCell(p.totalGl, p.totalGl === undefined ? DASH : signedUsdPct(p.totalGl, p.totalGlPct)), total: (_ps, a) => { const x = totalsOf(a); return glCell(x.totalGl, signedUsdPct(x.totalGl, x.totalGlPct)); } },
  { key: 'dayRange', merge: 'static', group: QUOTE(), label: t("Day's range"), hint: t("The lowest and highest price of today's trading so far, from Fidelity"), cell: lowHigh },
  ...fieldCols(),
];

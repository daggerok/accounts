/// <reference lib="esnext" />
import { isValidElement, useEffect, useMemo, useRef, useState } from 'react';
import { animate } from './animate';
import { useFlip } from './useFlip';
import { ClearFilters } from './ClearFilters';
import { PositionsHeadCard } from './PositionsHeadCard';
import { ICON_BUTTON, ResetIcon, SlidersIcon } from './icons';
import type { Account, Dataset, Position } from '../../shared/model';
import { isOne, kindCounts, positionsIn, securities } from '../app/derive';
import { cashFound } from '../app/cash-search';
import { isCandleKey, isDgrKey, isRangeKey, positionColumn, ratePeriodOf, sortPositions, trPeriodOf } from '../app/position-columns';
import { TR_PERIODS, trCloseOn, trIndex, trSymbol, withTr } from '../app/total-return';
import { trOffOf, withTrOff } from '../app/tr-check';
import { RANGES, withRanges } from '../app/price-ranges';
import { heldSymbols } from '../app/feeds';
import { CANDLES, candleToday, withCandles } from '../app/price-candles';
import { useFeed } from './useFeed';
import { useFeedless } from './useFeedless';
import { mergeOn, mergePositions, totalPosition, type MergeKind } from '../app/merge';
import { enumColumns } from '../../shared/choice-filter';
import { rangeColumns } from '../../shared/named-ranges';
import { activeFilters, columnTypes, nextSort, rowTest, withFilter, withType } from '../../shared/typed-columns';
import { NoMatch, TypedHead, quickList, type HeadColumn, type TableControl } from './TypedHead';
import { lang, t } from '../app/i18n';
import { DEFAULT_PREFS, prefs, setPrefs } from '../app/prefs';
import { totalPlaces } from '../app/account-total';
import { clearedView } from '../app/screens';
import { buildRegistry, treeNeeds } from '../app/screen-predicates';
import { editedNeeds, screenRows, screenUniverse } from '../app/screen-universe';
import { countRules } from '../../shared/filter-tree';
import { usePrefs, useStore } from './useStore';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useFill } from './useFill';
import { PHONE_EDGE, PHONE_SYMBOL_W, VALUE_PAD, columnWidth, nameRoom, phoneColumnWidth, phoneFit } from '../app/fit';
import { Zoom } from './Zoom';
import { CellScroll } from './CellScroll';
import { usePulse } from './usePulse';
import { pulseKey } from '../app/pulse';
import { ColumnPicker } from './ColumnPicker';
import { ReloadButton, useReadNote } from './ReloadButton';
import { ourBorders, shownKeys } from '../app/columns';
import { closes, realized, transactions } from '../app/data';
import { withQualified } from '../app/qualified';
import { qualifiedBySymbol, shelterOf } from '../../shared/tax';
import { rowWindow, sameWindow } from '../app/row-window';
import { roomAfterFold, squashAsk } from '../app/squash';
import { watchScrollFade } from '../app/scroll-fade';
import { useFoldClip } from './usePhoneFold';
import { uniqueKeys } from '../app/unique-keys';
import { GutterScrollbars } from './GutterScrollbars';
import { maskAccount, readTime, signedUsd, usd } from '../app/format';
import { COLUMNS, columnLabel, type Col } from './position-cols';
import { CRITERIA, withBuy } from '../app/criteria-feed';
import { criteriaCols } from './criteria-cols';
import { etfCols } from './etf-cols';
import { FilterChips } from './FilterChips';
import { ETF_CHIPS } from '../app/etf-chips';
import { isEtfKey } from '../../shared/etf-profile';
import { isComputedKey } from '../../shared/compounder-score';
import { hasKeepNa, hideNewKeys, isBuyKey } from '../../shared/criteria-columns';
import { COMPOUNDERS, COMPOUNDERS_CHECK_MS, withCompounders } from '../app/compounders-feed';
import { ANNUAL, heldStocks, withAnnual } from '../app/annual-feed';
import { DPS, withDps } from '../app/dps-feed';
import { withBeta } from '../app/beta-of';
import { QUALITY, withQuality } from '../app/quality-feed';
import { isQualityKey } from '../app/quality-columns';
import { useFeedState } from './useFeedState';
import { compounderCols } from './compounder-cols';
import { isCsKey } from '../../shared/compounders';
import { TickerButton } from './TickerButton';
import { TradeChips } from './TradeChips';
import { chipRoom } from '../app/trade-chip';
import { nyDay } from '../../shared/dates';
import { tradeOf, tradeWindow, tradedIn } from '../../shared/trades-today';
import { mergeSold, soldOut } from '../../shared/sold-today';
import { TickerText } from './TickerText';
import { memoWords, useMemoWords } from './memoWords';

// Positions: the columns of Fidelity's "My View", sortable, one block per account with its cash and its total, and a
// grand total when several accounts are shown (merged: one line per ticker over them, app/merge.ts). Our own columns come first (owner 2026-11-24: DRIP and DRIP $), then
// Fidelity's. Columns are chosen in a window like the ⤢ of the cards and remembered. Every column has a detected type,
// sorts by it and has a filter under its name (owner 2026-11-24; TypedHead, what a column reads: app/position-columns.ts)

// Only the rows in view are drawn (owner 2026-11-24: Positions lagged and the tabs stopped answering): 1,100 positions
// were 21,000 cells, drawn again on every new copy from 👀 Watch. Rows have one fixed height, the columns fixed widths,
// spacer rows stand for the rows above and below the window
const ROW = 50;
// the Symbol column: narrower than the 240 it was (owner 2026-11-24: "that column width can be 2 less, if we have that
// scroll"; then "make it little bit wider" so the name, its badge and the columns icon share one line),
// a long name scrolls inside its cell (CellScroll)
const SYMBOL_W = 150;
const OVERSCAN = 12;
// our own columns (owner 2026-12-12) have no least width and no design width: as wide as the longer of their name and
// their widest value; only the columns that draw a bar keep a design width; a column of text is as wide as its widest value (owner
// 2026-11-28: Frequency was 160 px for the word Quarterly)
const WIDE: Record<string, number> = { high52: 150, dayRange: 160 };
// a criterion column carries the level buttons under its filter (ui/LevelButtons.tsx): wide enough for Any OK Good Great in two lines
const BUY_W = 116;
const BUY_PHONE_W = 104;
// on a phone the Sweep chips stand in one line, three of them in view (a fourth scrolls inside the cell): the plain phone
// column (60 to 84 px) wrapped them one under another and made the row taller than the others. The ETF badges the same:
// a fixed width, more of them scroll inside the cell
const PHONE_WIDE: Record<string, number> = { sweep: 112, 'etf:strategy': 150, 'etf:benchmark': 130, 'etf:weighting': 130, 'etf:tax': 130, 'etf:role': 112 };
// every column name on one line (owner 2026-11-25: "they all must be one-liners"): a column is at least as wide as its
// name in the header font, plus the cell padding, the type badge and room for the sort arrow, in any language
let ruler: CanvasRenderingContext2D | null | undefined;
const nameWidth = (text: string): number => {
  if (ruler === undefined) ruler = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ruler) return text.length * 7;
  ruler.font = '600 12px Inter, ui-sans-serif, system-ui, sans-serif';
  return ruler.measureText(text).width;
};
// on a phone the name wraps between its words
const longestWord = (name: string): number => name.split(' ').reduce((most, word) => Math.max(most, nameWidth(word)), 0);
// the head holds a name alone, in one or two lines (app/fit.ts nameRoom): the cell padding around it, and the room of
// the sort arrow only in the sorted column. The type badge lives in the filter input (ui/TypedHead.tsx)
const HEAD_PAD = 16;
const ARROW = 14;
// the longest value of a column, in the cell font, with the cell padding
// every text is measured once (the font never changes): the widest value of a column is looked for over all its rows
const measured = new Map<string, number>();
// `bold`: a total row's own type
const valueWidth = (text: string, bold = false): number => {
  const id = bold ? `b|${text}` : text;
  const known = measured.get(id);
  if (known !== undefined) return known;
  const w = measureValue(text, bold);
  if (measured.size > 50000) measured.clear();
  measured.set(id, w);
  return w;
};
const measureValue = (text: string, bold: boolean): number => {
  if (ruler === undefined) ruler = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
  if (!ruler) return text.length * 8 + 16;
  ruler.font = `${bold ? 600 : 400} 14px Inter, ui-sans-serif, system-ui, sans-serif`;
  // the cells use tabular figures, a little wider than the ones the canvas measures, and the page font may not be in
  // yet when this runs: every digit is measured as the widest one and 8% is added (measured in the browser: without
  // it "$12,345.67" was cut by 3 px)
  return ruler.measureText(text.replace(/\d/g, '0')).width * 1.08 + VALUE_PAD;
};
/** the design width of a phone column that draws chips, level buttons or a bar; undefined: a plain one */
const phoneFixed = (c: { key: string; levels?: boolean }): number | undefined => PHONE_WIDE[c.key] ?? (c.levels ? BUY_PHONE_W : WIDE[c.key] ? Math.round(WIDE[c.key]! * 0.62) : undefined);
// `phone` is the width of a plain column on a phone (app/fit.ts phoneColumnWidth), 0 elsewhere: there the names wrap
// and the type badges are hidden (index.css .pos-table.compact), so a column needs no room for them; a wide one keeps
// its share
// elsewhere a column is as wide as what it holds (app/fit.ts columnWidth, owner 2026-11-28): `widest` is the width of
// its widest value among the positions, `sorted` says the sort arrow stands in its head
const width = (c: { key: string; label: string; noFilter?: boolean; levels?: boolean; ours?: boolean }, phone = 0, widest = 0, sorted = false, icon = 0): number => (phone
  ? phoneFit({ plain: phoneFixed(c) ?? phone, value: phoneFixed(c) === undefined ? widest : 0, word: longestWord(c.label), icon })
  : columnWidth({ head: nameRoom(c.label, nameWidth, sorted ? ARROW : 0) + HEAD_PAD, value: c.noFilter ? 0 : widest, fixed: WIDE[c.key] ?? (c.levels && !c.ours ? BUY_W : undefined), min: c.noFilter ? 0 : c.ours ? OWN_FILTER_MIN : undefined }));
// an own column is as narrow as its name, but its filter input still shows `>-1,?` (six characters: 27 px of text at 12 px, 56 px of the input's own padding, 16 px of the cell; measured in the browser)
const OWN_FILTER_MIN = 100;
const SYMBOL = 'symbol';
// what a total of found rows shows: the columns that add up or are worked out from sums, when they hold money or percents
const TOTALLED: MergeKind[] = ['sum', 'recomputed'];
const MONEY: string[] = ['currency', 'percent'];
/** a cell of the total of found rows: `sum` is app/merge.ts totalPosition of them */
const foundCell = (c: Col, found: Position[], of: Account[], sum: Position | null, type: string | undefined): React.ReactNode =>
  (c.weighed && c.total ? c.total(found, of) : sum && TOTALLED.indexOf(c.merge) >= 0 && MONEY.indexOf(type ?? '') >= 0 ? c.cell(sum) : '');
/** the text a cell shows, to measure it: plain text, the text in one coloured span, else what `other` says */
const cellText = (cell: React.ReactNode, other: () => string): string => {
  if (typeof cell === 'string') return cell;
  const inside = isValidElement<{ children?: unknown }>(cell) ? cell.props.children : undefined;
  return typeof inside === 'string' ? inside : other();
};
/** what folding gives the rows: the navbar, the tabs panel (its thin line stays, so a little less) and the head of the card */
const foldGain = (): number => Array.from(document.querySelectorAll<HTMLElement>('[data-navbar],[data-tabs-wrap],[data-positions-fold]')).reduce((sum, el) => sum + el.offsetHeight, 0);
// the first and the last cell sit one card padding (24 px) from the box edge, like the logo, Summary and the card titles
// (owner 2026-11-25: "we need to fix spacing here as well"); a cell has 8 px of its own, the edge columns get the rest
const EDGE = 16;
/** what the widths follow besides the names: the width of each column's widest value, the sorted column, the room of the
 *  chips and the columns with a quick list */
type Needs = { widest: Record<string, number>; sorted: string; chips: number; lists: ReadonlySet<string> };
const NO_NEEDS: Needs = { widest: {}, sorted: '', chips: 0, lists: new Set() };
const LIST_ICON = 22; // the icon of a quick list before the name (18 px) and the gap after it
const TOTAL_ROOM = 22; // two more digits and a comma at 14 px
const colWidth = (cols: { key: string; label: string; noFilter?: boolean; levels?: boolean; ours?: boolean }[], i: number, phone = 0, needs: Needs = NO_NEEDS): number =>
  width(cols[i]!, phone, needs.widest[cols[i]!.key], needs.sorted === cols[i]!.key, needs.lists.has(cols[i]!.key) ? LIST_ICON : 0) + (i === cols.length - 1 ? (phone ? PHONE_EDGE : EDGE) : 0);
/** the line on the left of each shown column that starts the other side (ours / Fidelity), in the head and the rows; +2: Symbol is the first cell, nth-child counts from 1 */
const dividerCss = (starts: number[]): string =>
  (starts.length ? `${starts.map((i) => `[data-positions-box] .pos-table tr>:nth-child(${i + 2})`).join(',')}{box-shadow:inset 1px 0 0 var(--pos-divide)}` : '');
// on a phone the chips of today's trades stand before the name, in the second line, and take no width of their own (owner 2026-12-27)
const symbolWidth = (phone: number, chips = 0): number => (phone ? PHONE_SYMBOL_W + PHONE_EDGE : SYMBOL_W + EDGE + chips);
/** the column widths both tables share: Symbol, then every chosen column (memo: the widths measure the names in a canvas) */
const Cols = memoWords(function Cols({ cols, phone, needs }: { cols: { key: string; label: string; levels?: boolean }[]; phone: number; needs: Needs }) {
  return <colgroup><col style={{ width: symbolWidth(phone, needs.chips) }} />{cols.map((c, i) => <col key={c.key} style={{ width: colWidth(cols, i, phone, needs) }} />)}</colgroup>;
});

// The header table, a child of its own so a scroll of the rows does not draw it again: its props stay the same until the
// columns (new with the language too), the sort, the filters or the counts change
const PositionsHead = memoWords(function PositionsHead({ cols, control, tableWidth, phone, needs, shown, total, narrowed, showCols, colsButton, onCols }: { cols: Col[]; control: TableControl; tableWidth: number; phone: number; needs: Needs; shown: number; total: number; narrowed: boolean; showCols: boolean; colsButton: React.RefObject<HTMLButtonElement | null>; onCols: (open: boolean) => void }) {
  const head: HeadColumn[] = [{ key: SYMBOL, label: t('Symbol'), wrap: true }];
  cols.forEach((c) => head.push({ key: c.key, label: c.label, hint: c.hint, full: c.full, noFilter: c.noFilter, center: c.center, right: !c.text, choices: c.choices, match: c.match, choiceName: c.choiceName, choiceHint: c.choiceHint, levels: c.levels, computed: c.computed, examples: c.examples }));
  return (
    <table className={`pos-table border-separate border-spacing-0 text-sm ${phone ? 'compact' : ''}`} style={{ tableLayout: 'fixed', width: tableWidth, minWidth: '100%' }}>
      <Cols cols={cols} phone={phone} needs={needs} />
      {/* the Symbol filter is the search by symbol or name (owner 2026-11-24), the number of positions sits inside it on
          the right and follows the filters; the columns icon stands before the Symbol name (Clear Filters floats above the
          table, it belongs to every column) */}
      <TypedHead control={control} guide="positions"
        cols={head}
        // the narrow Symbol field of a phone has room for the count only, its name stands right above
        inputs={{ [SYMBOL]: { placeholder: phone ? '' : t('Symbol'), note: narrowed ? `${shown}/${total}` : String(total), noteTitle: narrowed ? t('{n} of {total} positions', { n: shown, total }) : t('{n} positions', { n: total }) } }}
        extras={{ [SYMBOL]: (
          <span className="-ml-1 flex flex-none items-center">
            {/* an icon, not a word (owner 2026-11-24: "so it will be clear that we are configuring"), at the left, right
                before the word Symbol (owner 2026-11-25: floating between the name and the badge "looks ugly"; the word stays,
                it is what sorts by symbol: a bare sort mark in its place "looks ugly" too). As tall as a type badge (18 px),
                so the icon, the name and the badge stand on one line: a 24 px box lifted the icon above them */}
            <button ref={colsButton} type="button" className={`hit grid h-[18px] w-6 place-items-center rounded text-muted hover:text-slate-900 dark:hover:text-white ${showCols ? 'bg-slate-200 dark:bg-slate-700' : ''}`} title={t('Columns: choose what the table shows')} aria-label={t('Columns: choose what the table shows')} onClick={() => onCols(true)} aria-haspopup="dialog" data-columns-button><SlidersIcon /></button>
          </span>
        ) }} />
    </table>
  );
});

interface Line { key: string; cls: string; cells: () => React.ReactNode }

// Memoised with stable props from App (the accounts under useMemo), so App drawing again on a status message of the script
// does not draw the table again
// `onAsk`: what a scroll of the rows asks of the page on a phone (app/squash.ts); `folded`: the rows are
// scrolled and everything above them is folded, the card's own head too; the table then measures its room again
export const Positions = memoWords(function Positions({ ds, accounts, onAsk, folded = false }: { ds: Dataset; accounts: Account[]; onAsk?: (ask: 'squash' | 'open') => void; folded?: boolean }) {
  const isPhone = useMedia(PHONE_QUERY);
  const foldClip = useFoldClip(folded);
  const pr = usePrefs('buySeen', 'columns', 'filters', 'hidden', 'merge', 'positionsOf', 'soldToday', 'tradedToday', 'screenTree', 'search', 'grandTotal', 'sort', 'totalAtBottom', 'types');
  // the column names are words: built again on a switch of the language only, not on every draw (~93 columns, ~250 t())
  const language = useStore(lang);
  const [showCols, setShowCols] = useState(false);
  const colsButton = useRef<HTMLButtonElement>(null);
  // the buy criteria columns come from the definitions of the published files (app/criteria-feed.ts), restored from the cache
  // on the first draw: the columns window lists them once a file was read, and a new one starts hidden (hideNewKeys)
  const buyState = useStore(CRITERIA.store);
  useEffect(() => { void CRITERIA.restore(); }, []);
  // the compounder columns the same way, from the data repo compounders-scores (app/compounders-feed.ts)
  const csState = useStore(COMPOUNDERS.store);
  useEffect(() => { void COMPOUNDERS.restore(); }, []);
  // the computed compounder columns follow the N/A switch of their own filter (shared/compounder-score.ts)
  const keepSig = Object.keys(pr.filters).filter((k) => isComputedKey(k) && hasKeepNa(pr.filters[k]!)).sort().join(',');
  const keepNa = useMemo(() => new Set(keepSig ? keepSig.split(',') : []), [keepSig]);
  const every = useMemoWords(() => COLUMNS().concat(etfCols(buyState, language), criteriaCols(buyState, language), compounderCols(csState, language, keepNa)), [language, buyState, csState, keepNa]);
  const buyKeys = useMemo(() => every.filter((c) => isBuyKey(c.key) || isEtfKey(c.key) || isCsKey(c.key)).map((c) => c.key), [every]);
  const hiddenNow = useMemo(() => hideNewKeys(pr.hidden, pr.buySeen, buyKeys).hidden, [pr.hidden, pr.buySeen, buyKeys]);
  useEffect(() => {
    const cur = prefs.get();
    const next = hideNewKeys(cur.hidden, cur.buySeen, buyKeys);
    if (next.seen !== cur.buySeen) setPrefs({ hidden: next.hidden, buySeen: next.seen });
  }, [buyKeys]);
  // the app's own columns: switched on, they go to the front of the table (ui/ColumnPicker.tsx)
  const ownKeys = useMemo(() => every.filter((c) => c.ours).map((c) => c.key), [every]);
  const cols = useMemo(() => {
    const byKey = new Map(every.map((c) => [c.key, c]));
    return shownKeys(every.map((c) => c.key), pr.columns, hiddenNow).map((k) => byKey.get(k)!);
  }, [every, pr.columns, hiddenNow]);
  const colKeys = cols.map((c) => c.key).join(',');
  // each position also says how its ticker's dividends were taxed this year, from the transactions history
  const txns = useStore(transactions);
  const qualified = useMemo(() => qualifiedBySymbol(txns?.rows ?? []), [txns]);
  const shelters = useMemo(() => new Map(ds.accounts.map((a) => [a.number, shelterOf(a)] as [string, ReturnType<typeof shelterOf>])), [ds.accounts]);
  const base = useMemoWords(() => withQualified(positionsIn(ds, accounts), qualified, shelters, t), [ds, accounts, qualified, shelters, language]);
  // the price ranges 1W to 10Y (app/price-ranges.ts): read only while a range column is shown, sorted by or filtered;
  // looked for over every held symbol, so a switch of the accounts shown asks for nothing new
  const held = useMemo(() => heldSymbols(ds.positions), [ds.positions]);
  const inUse = (is: (key: string) => boolean): boolean => cols.some((c) => is(c.key)) || is(pr.sort.key) || Object.keys(pr.filters).some((k) => is(k) && !!pr.filters[k]!.trim());
  const rangesState = useFeed(RANGES, inUse(isRangeKey), held);
  // the candles (app/price-candles.ts): read the same way, only while a candle column is shown, sorted by or filtered
  // the named rules of the applied tree and of the one being edited turn their feeds on (plan composable-screener, step 3)
  const ruleNeeds = treeNeeds(pr.screenTree).concat(useStore(editedNeeds));
  const candlesState = useFeed(CANDLES, inUse(isCandleKey) || ruleNeeds.indexOf('candles') >= 0, held);
  // the buy criteria and the ETF strategy badges: read on this page, the quick filters above the table need them
  // (app/criteria-feed.ts keeps them 6 hours)
  useFeed(CRITERIA, held.length > 0, held);
  // the compounder measures: the same rule, for the compounder columns; a column turned on earlier counts too, so the
  // columns come back after the cache is gone (the window lists them only once the dataset was read)
  const csTurnedOn = pr.buySeen.some((k) => isCsKey(k) && pr.hidden.indexOf(k) < 0);
  useFeed(COMPOUNDERS, showCols || csTurnedOn || inUse(isCsKey), held, COMPOUNDERS_CHECK_MS, true);
  // the annual numbers of the held stocks (app/annual-feed.ts): read only while a fundamentals rule is applied or being edited
  const stocksHeld = useMemo(() => heldStocks(ds.positions), [ds.positions]);
  // the yearly dividends of the held stocks (app/dps-feed.ts): only while a DGR column is used
  const dpsState = useFeed(DPS, inUse(isDgrKey), stocksHeld);
  // the quality facts of the held stocks (app/quality-feed.ts): only while a quality column or rule is used
  const qualityState = useFeedState(QUALITY, inUse(isQualityKey) || ruleNeeds.indexOf('quality') >= 0);
  const annualState = useFeed(ANNUAL, ruleNeeds.indexOf('annual') >= 0, stocksHeld);
  // ↻ in the columns window reads the compounder data again at once, whatever the version says (owner 2026-12-12)
  const csBusy = useStore(COMPOUNDERS.busy);
  const csNote = useReadNote(COMPOUNDERS.result);
  // the shipped columns back, each in its place: an icon in the window's head before ✕ (owner 2026-12-15: "default button in columns
  // settings must be replaced with icon", "must stay before X in the same row"; it was the Default button above the chosen columns)
  const defaultColumns = <button type="button" className={ICON_BUTTON} title={t('The default columns back, each in its default place')} aria-label={t('The default columns back, each in its default place')} onClick={() => setPrefs({ columns: [], hidden: DEFAULT_PREFS.hidden.concat(buyKeys) })} data-columns-default><ResetIcon /></button>;
  const csReload = <ReloadButton name="compounders" label={t('Compounder data')} reading={csBusy} note={csNote} onClick={() => void COMPOUNDERS.ensure(held, undefined, undefined, true)}
    title={csState?.version ? t('Read the compounder data of compounders-scores again now. Data of {date}', { date: readTime(csState.version.generatedAt, language) }) : t('Read the compounder data of compounders-scores again now')} />;
  // the third source: Fidelity's own price history of held funds, read once a day by the userscript (fidelity_price_ranges)
  const ranged = useMemo(() => withRanges(base, rangesState, ds.ranges), [base, rangesState, ds.ranges]);
  // the candles of what no feed has: built by the userscript from the same Fidelity history (fidelity_price_candles)
  const candled = useMemo(() => withCandles(ranged, candlesState, ds.candles), [ranged, candlesState, ds.candles]);
  // the buy criteria of the held symbols, with the texts in the language of the page
  // the TR cells (app/total-return.ts): each account's row from the transactions of that account, worked out only for
  // the periods of a TR column shown, sorted by or filtered
  const trIndexed = useMemo(() => trIndex(txns?.rows ?? []), [txns]);
  // the start values and the shares moved in come from the daily closes of the tab fidelity_price_closes (plan section
  // 9): a close only when the ticker's closes agree with its buy prices (closesTrusted), else the cell says why it has none
  const closesStore = useStore(closes);
  const closeOf = useMemo(() => trCloseOn(closesStore, trIndexed), [closesStore, trIndexed]);
  const trPeriods = useMemo(() => TR_PERIODS.filter((p) => inUse((k) => trPeriodOf(k) === p)), [colKeys, pr.sort.key, pr.filters]);
  // XIRR and TWR of a period only while one of its columns is used
  const ratePeriods = useMemo(() => TR_PERIODS.filter((p) => inUse((k) => ratePeriodOf(k) === p)), [colKeys, pr.sort.key, pr.filters]);
  const all = useMemo(() => withTr(withBeta(withQuality(withDps(withAnnual(withCompounders(withBuy(candled, buyState, language), csState), annualState), dpsState), qualityState), ds.betas), trIndexed, (p) => new Set([p.account]), trPeriods, candleToday(), closeOf, ratePeriods), [candled, buyState, language, csState, annualState, dpsState, qualityState, ds.betas, trIndexed, trPeriods, ratePeriods, closeOf]);
  useFeedless(held, rangesState, candlesState);
  const several = accounts.length > 1;
  // the positions bought or sold today by the New York day (shared/trades-today.ts), from the same transactions as the TR cells
  // the window is the last trading day (tradeWindow: Friday's trades stay on the weekend); the New York day is in the deps, so
  // the tint drops on the next trading day when the page draws again after midnight there
  const tradeDay = nyDay(new Date());
  const trades = useMemo(() => tradedIn(txns?.rows ?? [], tradeWindow(tradeDay)), [txns, tradeDay]);
  // the table glows when a new read changed the shown positions (app/pulse.ts)
  const pulseOn = usePulse({ key: useMemo(() => pulseKey(all.map((p) => [p.account, p.symbol, p.quantity, p.lastPrice])), [all]), version: ds.builtAt, site: 'fidelity' }, t('Positions'));
  // merge (owner 2026-11-25): with several accounts shown and the switch next to the Positions tab on, one line per
  // ticker; everything below (types, filters, sort, the count, the row window) works on these lines
  const merging = mergeOn(pr.merge, accounts.length);
  // a merged line counts from the first buy in any shown account; a move between two of them changes nothing
  const shownSet = useMemo(() => new Set(accounts.map((a) => a.number)), [accounts]);
  // the TR check of Summary for All, per shown account (app/tr-check.ts, plan section 10): the cells of an account that
  // does not add up start with ≈; a merged line takes the biggest difference of its accounts. Only while a TR column is used
  const trOffBy = useMemo(() => (trPeriods.length ? trOffOf(ds, accounts, txns?.rows ?? [], trIndexed, closeOf, candleToday()) : new Map<string, number>()), [trPeriods, txns, ds.positions, ds.history, ds.performance, accounts, trIndexed, closeOf]);
  const rows = useMemo((): Position[] => withTrOff(merging ? withTr(mergePositions(all, accounts), trIndexed, () => shownSet, trPeriods, candleToday(), closeOf, ratePeriods) : all, trOffBy), [all, accounts, merging, trIndexed, shownSet, trPeriods, ratePeriods, closeOf, trOffBy]);
  // the Symbol column and every column of the table, also the hidden ones: a filter keeps working when its column is
  // switched off, as in the investments apps (Clear filters and its number tell that one is on)
  const everyKeys = every.map((c) => c.key).join(',');
  const typed = useMemoWords(() => [SYMBOL].concat(everyKeys.split(',')).map((k) => positionColumn(k, keepNa.has(k))), [everyKeys, keepNa]);
  // types come from all the securities shown, before any filter, so a filter never changes the type of its own column
  const { types, detected } = useMemo(() => columnTypes(typed, securities(rows), pr.types), [typed, rows, pr.types]);
  // the rules of an applied screen's tree (app/screen-predicates.ts): its column rules match exactly as the header filters do
  const registry = useMemoWords(() => buildRegistry({ typed, types, label: columnLabel }), [typed, types]);
  const filters = useMemo(() => withFilter(pr.filters, SYMBOL, pr.search), [pr.filters, pr.search]);
  // the header filters and the rules of an applied screen's tree: Clear Filters counts both, never the head card
  const on = activeFilters(filters) + (pr.screenTree ? countRules(pr.screenTree) : 0);
  // a filter or one of Funds and Stocks narrows the table: the cash lines and the totals wait (owner 2026-12-16)
  const narrowed = on > 0 || isOne(pr.positionsOf) || pr.tradedToday;
  // the securities that pass the head card, the filters and the tree of an applied screen, in the chosen order: filtered and
  // sorted once, then cut by account
  const shown = useMemoWords(() => {
    const found = screenRows(securities(rows), pr.positionsOf, rowTest(typed, types, filters), pr.screenTree, registry);
    // Last trading day: only the rows bought or sold in it (a merged line: in any shown account)
    const kept = pr.tradedToday ? found.filter((p) => tradeOf(trades, p)) : found;
    return sortPositions(kept, pr.sort.key, pr.sort.dir, types[pr.sort.key], keepNa.has(pr.sort.key));
  }, [rows, typed, types, filters, pr.sort.key, pr.sort.dir, pr.positionsOf, pr.tradedToday, trades, pr.screenTree, registry, keepNa]);
  // the tickers sold out in the last trading day (shared/sold-today.ts), only while that view asks for them: drawn among
  // the rows by the same filters and sort, never counted or added up. A ticker no account holds has no kind, so one of
  // Funds and Stocks leaves it out, as on Closed
  const lotsStore = useStore(realized);
  const sold = useMemo((): Position[] => {
    if (!pr.tradedToday || !pr.soldToday) return [];
    const out = soldOut(txns?.rows ?? [], tradeWindow(tradeDay), ds.positions, lotsStore, closesStore);
    return merging ? mergeSold(out, ds.positions, shownSet) : out.filter((p) => shownSet.has(p.account));
  }, [pr.tradedToday, pr.soldToday, txns, tradeDay, ds.positions, lotsStore, closesStore, merging, shownSet]);
  const soldSet = useMemo(() => new Set(sold), [sold]);
  const listed = useMemoWords(() => {
    const found = screenRows(isOne(pr.positionsOf) ? sold.filter((p) => p.securityType) : sold, pr.positionsOf, rowTest(typed, types, filters), pr.screenTree, registry);
    return found.length ? sortPositions(shown.concat(found), pr.sort.key, pr.sort.dir, types[pr.sort.key], keepNa.has(pr.sort.key)) : shown;
  }, [sold, shown, typed, types, filters, pr.sort.key, pr.sort.dir, pr.positionsOf, pr.screenTree, registry, keepNa]);
  // the rows a screen is counted on in the 🔍 panel (app/screen-universe.ts): every security shown, before any filter;
  // nothing while Positions is not on screen
  useEffect(() => { screenUniverse.set({ rows: securities(rows), typed, types }); }, [rows, typed, types]);
  useEffect(() => () => screenUniverse.set(null), []);
  // every security of the shown accounts: the text of the head card does not change with the pills
  const counts = useMemo(() => kindCounts(rows), [rows]);
  // the cash lines the Symbol search finds (app/cash-search.ts): a cash line is no security, the filters above skip it
  const cash = useMemoWords(() => cashFound(rows, filters, t('Cash')), [rows, filters, language]);
  // the quick lists of the enum-like columns (Freq, Qualified, Sector, ...), from every security shown, before the filters;
  // Symbol is the search by symbol or name, never a list
  const enums = useMemo(() => enumColumns(typed.filter((c) => c.key !== SYMBOL), securities(rows)), [typed, rows]);
  const ranges = useMemo(() => rangeColumns(typed, securities(rows)), [typed, rows]);
  const control = useMemo((): TableControl => ({
    sort: pr.sort, filters, types, detected, enums, ranges,
    onSort: (key) => setPrefs({ sort: nextSort(pr.sort, key, types[key] ?? 'string') }),
    onFilter: (key, value) => setPrefs(key === SYMBOL ? { search: value } : { filters: withFilter(prefs.get().filters, key, value) }),
    onType: (key, reset) => setPrefs({ types: withType(prefs.get().types, key, types[key] ?? 'string', detected[key] ?? 'string', reset, typed.find((c) => c.key === key)?.allowed) }),
  }), [pr.sort, filters, types, detected, enums, ranges, typed]);

  const lines = useMemoWords(() => {
    const out: Line[] = [];
    const places = totalPlaces(pr.totalAtBottom, accounts.length, narrowed, pr.grandTotal);
    // the total cells of some positions in the columns of the table: the Account total row, the account's header row and the Grand total
    const totalCells = (of: Position[], accts: Account[]) => cols.map((c) => <td key={c.key}>{c.total ? c.total(of, accts) : ''}</td>);
    const grandLine: Line = { key: 'grand', cls: 'total-row', cells: () => <><td>{t('Grand total')}</td>{totalCells(rows, accounts)}</> };
    // the cash, security and pending rows of one block: an account's, or the merged lines of all of them (`at` keys them)
    // the total of some rows found: the dollars and the percents added up (app/merge.ts totalPosition); shares, prices
    // and texts of different tickers do not add up, their cells stay empty
    const foundTotal = (key: string, label: string, found: Position[], of: Account[]): Line => {
      const sum = totalPosition(found, of);
      return { key, cls: 'total-row', cells: () => <><td>{label}</td>{cols.map((c) => <td key={c.key}>{foundCell(c, found, of, sum, types[c.key])}</td>)}</> };
    };
    // while a filter is on only the rows it found are shown (owner 2026-11-27: "here we should not see cash", "we also
    // should not see cash and grand total"): the cash, the pending line and the totals describe the whole account, not
    // the rows found, so they wait until the filters are cleared
    const block = (at: string, own: Position[], secs: Position[], found: Position[]) => {
      (narrowed ? found : own.filter((p) => p.kind === 'core')).forEach((p) => out.push({ key: `${at}-c-${p.symbol}`, cls: 'cash-row', cells: () => <>
        {/* a cash line reads like any position (owner 2026-11-25: "SPAXX" on top, "CASH HELD IN MONEY MARKET" under it): the
            ticker in bold, then the word Cash with Fidelity's description; cash with no ticker keeps the word on top */}
        <td><div className="font-semibold">{p.symbol ? <TickerText symbol={p.symbol} /> : t('Cash')}</div><CellScroll className="text-xs uppercase text-muted">{p.symbol ? `${t('Cash')} ${p.description}`.trim() : p.description}</CellScroll></td>
        {cols.map((c) => <td key={c.key}>{c.key === 'currentValue' ? usd(p.currentValue) : c.key === 'secYield' || c.key === 'distRate' ? c.cell(p) : ''}</td>)}
      </> }));
      secs.forEach((p) => { const trade = tradeOf(trades, p); out.push({ key: `${at}-${p.symbol}`, cls: soldSet.has(p) ? 'sold-today' : trade ? 'traded-today' : '', cells: () => <>
        <td><div className="flex items-center gap-1 font-semibold"><TickerButton symbol={p.symbol} p={p} className="ticker-fit min-w-0" />{trade && !isPhone && <TradeChips trade={trade} symbol={p.symbol} />}</div><CellScroll className="text-xs text-muted">{trade && isPhone && <TradeChips trade={trade} symbol={p.symbol} inline />}{p.description}</CellScroll></td>
        {cols.map((c) => <td key={c.key} className={c.center ? '!px-0 !text-center' : c.text ? '!text-left' : undefined}>{c.cell(p)}</td>)}
      </> }); });
      if (!narrowed) own.filter((p) => p.kind === 'pending').forEach((p) => out.push({ key: `${at}-p`, cls: '', cells: () => <><td>{t('Pending activity')}</td>{cols.map((c) => <td key={c.key}>{c.key === 'currentValue' ? signedUsd(p.currentValue) : ''}</td>)}</> }));
    };
    if (places.grand === 'top') out.push(grandLine);
    // merged: no account headers and no account totals, the cash on top as in an account's block; nothing when the
    // filters leave no row, like an account
    if (merging) { if (!narrowed || listed.length || cash.length) block('merged', rows, listed, cash); } else accounts.forEach((a) => {
      const own = all.filter((p) => p.account === a.number);
      const secs = listed.filter((p) => p.account === a.number);
      // the totals leave out what was sold out
      const heldSecs = secs.filter((p) => !soldSet.has(p));
      // an account with no row left by the filters is not shown
      const acash = cash.filter((p) => p.account === a.number);
      if (narrowed && !secs.length && !acash.length) return;
      const name = <span className="acct-name"><span className="font-semibold">{a.name}</span> <span className="text-xs text-slate-600 dark:text-slate-400" title={a.number}>{maskAccount(a.number)}</span></span>;
      // the account's total in its header row, in the columns of the table (the same cells as the Account total row, one
      // function: totalCells); bottom: the header is the name alone, spanning the table (the name stays in view while the row scrolls sideways)
      if (places.header) out.push({ key: `${a.number}-h`, cls: 'acct-row acct-total', cells: () => <><td>{name}</td>{totalCells(own, [a])}</> });
      else out.push({ key: `${a.number}-h`, cls: 'acct-row', cells: () => <td colSpan={cols.length + 1}>{name}</td> });
      block(a.number, own, secs, acash);
      // filtered: the total of the rows found in this account, when there is more than one to add up
      if (narrowed && heldSecs.length > 1) out.push(foundTotal(`${a.number}-f`, t('Found in the account: {n}', { n: heldSecs.length }), heldSecs, [a]));
      if (places.bottom) out.push({ key: `${a.number}-t`, cls: 'total-row', cells: () => <><td>{t('Account total')}</td>{totalCells(own, [a])}</> });
    });
    if (narrowed && !listed.length && !cash.length) out.push({ key: 'none', cls: '', cells: () => <NoMatch span={cols.length + 1} text={on > 0 ? undefined : pr.tradedToday ? t('No position was bought or sold on the last trading day') : pr.positionsOf === 'fund' ? t('The shown accounts hold no funds') : t('The shown accounts hold no stocks')} /> });
    // filtered: the total of everything found (owner 2026-11-28: "totals for our searches"), over the positions behind the
    // rows shown: a merged line stands for every account's row of its ticker
    if (narrowed && shown.length) {
      const picked = merging ? new Set(shown.map((p) => `${p.kind}|${p.symbol}`)) : null;
      out.push(foundTotal('found', t('Found: {n}', { n: shown.length }), picked ? all.filter((p) => picked.has(`${p.kind}|${p.symbol}`)) : shown, accounts));
    }
    if (places.grand === 'bottom') out.push(grandLine);
    // one symbol twice in an account (review FT5) keeps two lines with two keys
    return uniqueKeys(out);
    // cols follow colKeys; the rest are the inputs of the rows (no lint in this repo)
  }, [all, rows, shown, listed, soldSet, cash, accounts, narrowed, colKeys, several, merging, types, language, on, pr.positionsOf, pr.tradedToday, trades, pr.totalAtBottom, pr.grandTotal, isPhone]);

  const box = useRef<HTMLDivElement>(null);
  const headBox = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const asks = useRef(onAsk);
  asks.current = onAsk;
  // the window of rows drawn, kept as the first and the end index: a scroll inside one row keeps the same window and the
  // same state, so React skips the draw (a new { top, height } every frame drew the whole table on every frame)
  const [win, setWin] = useState(() => rowWindow(0, 800, ROW, OVERSCAN));
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    let frame = 0;
    let before = el.scrollTop;
    const on = () => {
      const ask = squashAsk(el.scrollTop, before, () => roomAfterFold({ full: el.scrollHeight, view: el.clientHeight, gain: foldGain() }));
      before = el.scrollTop;
      if (ask) asks.current?.(ask);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { const next = rowWindow(el.scrollTop, el.clientHeight, ROW, OVERSCAN); setWin((w) => (sameWindow(w, next) ? w : next)); });
    };
    on();
    el.addEventListener('scroll', on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(el);
    // the header is its own table above the scrolling rows (owner 2026-11-24: the scrollbar starts at the first row, not
    // beside the header): it follows the rows sideways; a sideways swipe or a focused filter on the header moves the rows
    // Only the box the user drives passes its scroll on (the last one touched, pressed or focused; the rows by default), so
    // the copy made on the other box never comes back: a rounded or clamped scrollLeft echoed back used to fight a swipe
    // and could stop the rows' momentum on a phone. The wheel over the header still moves the rows, which drive it
    const head = headBox.current;
    let driver: HTMLElement = el;
    // `sent`: what the header last gave the rows. A scroll of the rows that is not that copy coming back is the user's own
    // (a drag of the rows' scrollbar gives no press event to go by in every browser), so the rows take over again
    let sent = -1;
    const follow = () => {
      if (!head) return;
      if (driver === head && Math.abs(el.scrollLeft - sent) > 1) driver = el;
      if (driver === el && head.scrollLeft !== el.scrollLeft) head.scrollLeft = el.scrollLeft;
    };
    const lead = () => { if (head && driver === head && el.scrollLeft !== head.scrollLeft) { sent = head.scrollLeft; el.scrollLeft = sent; } };
    const wheel = (e: WheelEvent) => { if (!head || !e.deltaX) return; driver = el; el.scrollLeft += e.deltaX; e.preventDefault(); };
    const takeRows = () => { driver = el; };
    const takeHead = () => { if (head) driver = head; };
    const DRIVE = ['pointerdown', 'touchstart', 'focusin', 'wheel'] as const;
    DRIVE.forEach((type) => el.addEventListener(type, takeRows, { passive: true }));
    DRIVE.forEach((type) => { if (type !== 'wheel') head?.addEventListener(type, takeHead, { passive: true }); });
    el.addEventListener('scroll', follow, { passive: true });
    head?.addEventListener('scroll', lead, { passive: true });
    head?.addEventListener('wheel', wheel, { passive: false });
    return () => {
      cancelAnimationFrame(frame); el.removeEventListener('scroll', on); el.removeEventListener('scroll', follow); head?.removeEventListener('scroll', lead); head?.removeEventListener('wheel', wheel); ro.disconnect();
      DRIVE.forEach((type) => { el.removeEventListener(type, takeRows); head?.removeEventListener(type, takeHead); });
    };
  }, []);
  // the head follows the rows sideways and wears the same soft edge
  useEffect(() => watchScrollFade(headBox.current), []);
  // the table reaches down to the footer and knows its own width (ui/useFill.ts)
  const fillKey = [String(folded), language, counts.all, counts.fund, counts.stock].join('|');
  const { fill, width: boxWidth } = useFill(wrap, fillKey);
  // a phone gets the compact table: a narrow Symbol column and four columns across the box (app/fit.ts)
  const phone = isPhone ? phoneColumnWidth(boxWidth || 340) : 0;
  const orderKeys = useMemo(() => lines.map((l) => l.key), [lines]);
  const colKeysNow = useMemo(() => cols.map((c) => c.key), [cols]);
  useFlip(box, headBox, orderKeys, colKeysNow);
  const first = win.first;
  const last = Math.min(lines.length, win.end);
  const total = useMemo(() => rows.filter((p) => p.kind !== 'pending').length, [rows]);
  // the widest value of every shown column over ALL the positions, not the filtered ones: a filter being typed must
  // not make the columns jump. What is measured is what the cell SHOWS (a cell that draws plain text gives it; Market
  // cap shows "Mega cap ($857.63B)" while it sorts by the number), and the widest text, not the longest: "Dec-10-2026"
  // is wider than "Jul-11-2026" (owner 2026-11-28: Market cap and Pay date were cut, Pay date only for some accounts)
  const widestValues = useMemoWords((): Record<string, number> => {
    const widest: Record<string, number> = {};
    const list = securities(rows).concat(sold);
    cols.forEach((c) => {
      const col = positionColumn(c.key, keepNa.has(c.key));
      let best = 0;
      for (let i = 0; i < list.length; i++) {
        const w = valueWidth(c.widthText ? c.widthText(list[i]!) : cellText(c.cell(list[i]!), () => col.text(list[i]!)));
        if (w > best) best = w;
      }
      widest[c.key] = best;
    });
    return widest;
  }, [rows, sold, cols, keepNa]);
  const widestAll = useMemoWords((): Record<string, number> => {
    const widest = { ...widestValues };
    const held = securities(rows);
    cols.forEach((c) => {
      const total = c.total;
      // a column with totals holds sums longer than any of its rows (Account total, Grand total): room for two more
      // digits and their comma. A phone has no room to guess with: there the totals themselves are measured, and the most
      // a filter can find (all the gains or all the losses alone add up to more than the grand total)
      if (!isPhone) { if (total && widest[c.key]) widest[c.key]! += TOTAL_ROOM; return; }
      const col = positionColumn(c.key, keepNa.has(c.key));
      const totals = !total ? [] : [total(rows, accounts)].concat(accounts.map((a) => total(all.filter((p) => p.account === a.number), [a]))).map((x) => cellText(x, () => ''));
      if (c.weighed || TOTALLED.indexOf(c.merge) >= 0) [1, -1].forEach((sign) => {
        const side = held.filter((p) => Number(col.value?.(p) ?? 0) * sign > 0);
        const sum = totalPosition(side, accounts);
        if (sum) totals.push(cellText(foundCell(c, side, accounts, sum, types[c.key]), () => col.text(sum)));
      });
      widest[c.key] = Math.max(widest[c.key]!, ...totals.map((x) => valueWidth(x, true)));
      // the cash and pending lines have only their value
      if (c.key === 'currentValue') rows.forEach((p) => { if (p.kind !== 'position') widest[c.key] = Math.max(widest[c.key]!, valueWidth(p.kind === 'pending' ? signedUsd(p.currentValue) : usd(p.currentValue))); });
    });
    return widest;
  }, [widestValues, rows, all, accounts, cols, types, keepNa, isPhone]);
  // the room the chips of today's trades need in the Symbol column: the widest pair of chips among the rows shown
  const chipsAll = useMemo(() => chipRoom(securities(rows).concat(sold).map((p) => tradeOf(trades, p)), valueWidth), [rows, sold, trades]);
  // a sort click changes only which head holds the arrow: the measured widths above are kept
  const lists = useMemo(() => new Set(cols.filter((c) => quickList({ types, enums, ranges }, c)).map((c) => c.key)), [cols, types, enums, ranges]);
  const needs = useMemo((): Needs => ({ widest: widestAll, sorted: pr.sort.key, chips: chipsAll, lists }), [widestAll, pr.sort.key, chipsAll, lists]);
  const tableWidth = useMemo(() => symbolWidth(phone, needs.chips) + cols.reduce((sum, _c, i) => sum + colWidth(cols, i, phone, needs), 0), [cols, phone, needs]);

  return (
    <section className="card relative flex min-h-0 flex-col gap-3" data-positions>
      {/* on a phone it folds with the navbar while the rows are scrolled (owner 2026-12-27) and comes back with it */}
      <div className={`nav-squash card-fold ${folded ? 'flat' : ''} ${foldClip ? 'clip' : ''}`} inert={folded} data-positions-fold={folded ? 'folded' : 'open'}>
        <div className="flex min-h-0 flex-col gap-3">
          <PositionsHeadCard counts={counts} kind={pr.positionsOf} onChange={(v) => animate(() => setPrefs({ positionsOf: v }))} tradedToday={pr.tradedToday} onTradedToday={(v) => animate(() => setPrefs({ tradedToday: v }))} soldToday={pr.soldToday} onSoldToday={(v) => animate(() => setPrefs({ soldToday: v }))} />
          <FilterChips chips={ETF_CHIPS} filters={pr.filters} state={buyState} onChange={(patch) => animate(() => setPrefs(patch))} />
        </div>
      </div>
      {/* Clear Filters belongs to every column, not to Symbol, and it must not move the page when it comes or goes (owner
          2026-11-25: "button clear filters should not make our panels jump, it must be on top, like in between two panels
          ... when we click it should not change structure of our page"): it sits in an anchor of no height right above the
          table box, so it floats in the middle of the room between the quick filter chips and the table (two card gaps,
          24 px), taking no room; the filters of hidden columns count too. A pill of the
          head card is no filter: no Clear Filters for it. The top gutter bar (Above) runs through the same strip:
          data-over-bars draws the button over it, so it stays whole and takes its own press while the bar shows, is hovered
          or dragged (index.css .gutter-bar) */}
      <div className="relative h-0 flex-none" data-clear-anchor>
        <ClearFilters on={on} onClear={() => animate(() => setPrefs(clearedView(prefs.get(), DEFAULT_PREFS)))} />
      </div>
      <Zoom open={showCols} title={t('Columns')} origin={colsButton} onClose={() => setShowCols(false)} tools={<>{csReload}{defaultColumns}</>} focusOn="[data-column-filter]">
        <ColumnPicker cols={every} order={pr.columns} hidden={hiddenNow} onChange={setPrefs} first={ownKeys} />
      </Zoom>
      {/* one rounded box: the header table on top, the rows below it in their own scroll box; both tables share the column
          widths and neither has a scrollbar of its own (they line up), the rows' bars lie in the gutters (GutterScrollbars) */}
      <div ref={wrap} data-pulse={pulseOn ? 'on' : undefined} className="flex min-h-0 flex-col overflow-hidden" style={{ height: fill ?? '70vh' }} data-positions-box>
        {/* the one divider where our columns meet the Fidelity ones, in both tables (app/columns.ts ourBorders) */}
        <style data-dividers>{dividerCss(ourBorders(cols.map((c) => !!c.ours)))}</style>
        {/* head-scroll: clipped with a mouse, a sideways swipe scrolls it on a touch screen (index.css) */}
        <div ref={headBox} className="head-scroll scroll-fade relative flex-none bg-white dark:bg-[#0f172a]" data-positions-head>
          <PositionsHead cols={cols} control={control} tableWidth={tableWidth} phone={phone} needs={needs} shown={shown.length + cash.length} total={total} narrowed={narrowed} showCols={showCols} colsButton={colsButton} onCols={setShowCols} />
        </div>
      <GutterScrollbars box={box} frame={wrap} />
      <div ref={box} className="scroll-fade scrollbar-hidden relative min-h-0 flex-1 overflow-auto" data-rows={lines.length} data-drawn={last - first}>
        <table className={`pos-table border-separate border-spacing-0 text-sm ${phone ? 'compact' : ''}`} style={{ tableLayout: 'fixed', width: tableWidth, minWidth: '100%' }}>
          <Cols cols={cols} phone={phone} needs={needs} />
          <tbody>
            {first > 0 && <tr aria-hidden="true" className="pos-spacer" style={{ height: first * ROW }}><td colSpan={cols.length + 1} /></tr>}
            {lines.slice(first, last).map((l) => <tr key={l.key} data-key={l.key} className={l.cls} style={{ height: ROW }}>{l.cells()}</tr>)}
            {last < lines.length && <tr aria-hidden="true" className="pos-spacer" style={{ height: (lines.length - last) * ROW }}><td colSpan={cols.length + 1} /></tr>}
          </tbody>
        </table>
      </div>
      </div>
    </section>
  );
});

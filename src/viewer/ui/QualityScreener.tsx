/// <reference lib="esnext" />
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Position } from '../../shared/model';
import { QUALITY_CRITERIA, judge, judgeKill, type QualityCriterion, type QualityFacts } from '../../shared/quality';
import { pct } from '../app/format';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { qualityColumn, qualityTone } from '../app/quality-columns';
import { QUALITY, universeRows } from '../app/quality-feed';
import { DEFAULT_QUALITY_VIEW, pickedScreens, qualityFound, qualityPageKeys, qualityTree, togglePick, type QualityView } from '../app/quality-page';
import { Q_CORE, Q_SAFE, QUALITY_PRESETS, QUALITY_SCREENS, presetHint, qualityHint } from '../app/quality-presets';
import { excludedName, normText, qualityName, qualityValueText, scoreWhy, verdictName } from '../app/quality-texts';
import { buildRegistry } from '../app/screen-predicates';
import { searchItem } from '../app/screen-search';
import { watchScrollFade } from '../app/scroll-fade';
import type { Screen } from '../app/screens';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { FIELD_CLASS } from './ColumnSelect';
import { CombinatorSwitch } from './CombinatorSwitch';
import { DataTable, type DataColumn } from './DataTable';
import { CELL_CLASS } from './DividendRating';
import { Empty } from './Empty';
import { FilterField } from './FilterField';
import { FormulaLine } from './FormulaLine';
import { MoreRows, PAGE_ROWS } from './MoreRows';
import { PickedLine } from './PickedLine';
import { Pills } from './Pills';
import { QualityGuide } from './QualityGuide';
import { criterionHint, qualityCols } from './quality-cols';
import { ScreenList, enterRow, stepRows, type ListedScreen } from './ScreenList';
import { SlideFold } from './SlideFold';
import { Switch } from './Switch';
import { TickerText } from './TickerText';
import { memoWords, useMemoWords } from './memoWords';
import { useFeedState } from './useFeedState';
import { usePrefs } from './useStore';
import { useTypedTable } from './useTypedTable';

// The page /quality (owner 2026-12-25): every company of the Stocks app under the quality criteria of Buffett and Munger. The two
// tabs are two ready screens; the searchable list under them, the one of the 🔍 panel but folded at first because it stands over
// the table, adds more, joined by AND or OR; the formula says what is asked. A click on a company opens its breakdown by criterion. The rules are the ones of the 🔍 panel, the choices are kept (pref `qualityView`)
const TABS = [Q_CORE, Q_SAFE] as const;
const tabName = (id: string): string => (id === Q_CORE ? t('Quality Core (Moat & FCF)') : t('Quality + Dividends'));
const change = (of: (v: QualityView) => QualityView): void => setPrefs({ qualityView: of(prefs.get().qualityView) });
const LIST = 'quality-screens-list';
const isPreset = (s: Screen): boolean => QUALITY_PRESETS.indexOf(s.id) >= 0;
const groupsOf = (found: Screen[]) => [
  { key: 'presets', label: t('Ready combinations'), screens: found.filter(isPreset) },
  { key: 'rules', label: t('One rule each'), screens: found.filter((s) => !isPreset(s)) },
];
const NO_FILTERS = { sort: null, filters: {}, types: {} };
const BUTTON = 'rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';

const COLS = (keys: readonly string[]): DataColumn<Position>[] => {
  const drawn = qualityCols();
  return [
    { key: 'company', label: t('Company'), hint: t('The ticker and the name of the company; a click on the row opens its criteria'), text: (p) => `${p.symbol} ${p.description}`, className: 'max-w-[18rem]', cell: (p) => <><div className="font-semibold"><TickerText symbol={p.symbol} /></div><div className="truncate text-xs text-muted">{p.description}</div></> },
    ...keys.map((k): DataColumn<Position> => { const c = drawn.find((x) => x.key === k)!; return { ...qualityColumn(k), label: c.label, hint: c.hint, right: true, cell: c.cell }; }),
    { key: 'dividendYield', label: t('Dividend yield'), text: (p) => pct(p.quality?.dividendYield ?? undefined), value: (p) => p.quality?.dividendYield ?? undefined, type: 'percent', right: true },
    { key: 'sector', label: t('Sector'), text: (p) => p.sector ?? '-', allowed: ['string'] },
    { key: 'industry', label: t('Industry'), text: (p) => p.quality?.industry ?? '-', allowed: ['string'] },
  ];
};

export const QualityScreener = memoWords(function QualityScreener() {
  const { qualityView: view, tables } = usePrefs('qualityView', 'tables');
  const state = useFeedState(QUALITY);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [listed, setListed] = useState(false); // the list of filters is unfolded
  const [last, setLast] = useState<string | null>(null); // the filter added last, the chip to show
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const rows = useMemo(() => universeRows(state), [state]);
  const registry = useMemoWords(() => buildRegistry({ typed: [], types: {}, label: (k) => k }), []);
  const tree = useMemo(() => qualityTree(view), [view]);
  const found = useMemo(() => qualityFound(rows, tree, registry), [rows, tree, registry]);
  const asked = search.trim().toLowerCase();
  const searched = useMemo(() => (asked ? found.filter((p) => `${p.symbol} ${p.description}`.toLowerCase().includes(asked)) : found), [found, asked]);
  const keys = qualityPageKeys(view);
  const cols = useMemoWords(() => COLS(keys), [keys.join(',')]);
  const table = useTypedTable(cols, searched, null, 'quality');
  const shown = table.rows.slice(0, limit);
  const set = (of: (v: QualityView) => QualityView): void => { change(of); setLimit(PAGE_ROWS); };
  const apply = (id: string): void => { set((v) => ({ ...v, picks: [id], op: 'AND' })); setLast(null); };
  const press = (s: Screen): void => { const on = view.picks.indexOf(s.id) < 0; set((v) => togglePick(v, s.id)); setLast((l) => (on ? s.id : l === s.id ? null : l)); };
  const reset = (): void => { set((v) => ({ ...DEFAULT_QUALITY_VIEW, guide: v.guide })); setSearch(''); setQuery(''); setLast(null); setPrefs({ tables: { ...prefs.get().tables, quality: NO_FILTERS } }); };
  const touched = JSON.stringify({ ...view, guide: false }) !== JSON.stringify(DEFAULT_QUALITY_VIEW) || !!search || JSON.stringify(tables.quality ?? NO_FILTERS) !== JSON.stringify(NO_FILTERS);
  const tab = view.picks.length === 1 && (TABS as readonly string[]).indexOf(view.picks[0]!) >= 0 ? view.picks[0]! : '';
  const filters = QUALITY_SCREENS.map((s): ListedScreen => { const hint = qualityHint(s.id); return { s, hint, on: view.picks.indexOf(s.id) >= 0, item: searchItem(s, hint) }; });
  const hit = enterRow(filters, query);
  // the formula of a filter, under its explanation in full
  const details = (s: Screen) => <div id={`quality-${s.id}-details`} className="px-[var(--panel-pad-x)] pb-3 pl-[calc(var(--panel-pad-x)+2*var(--screen-btn)+2*var(--screen-gap))]"><FormulaLine tree={s.def.tree} /></div>;
  // Esc with no text in the field folds the list (FilterField clears a text first)
  const onEsc = (e: React.KeyboardEvent): void => { if (e.key === 'Escape' && listed) { e.preventDefault(); e.stopPropagation(); field.current?.focus(); setListed(false); } };
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 lg:gap-x-6 ${PAGE_END}`} data-quality-page>
      <Card id="quality-table" title={t('Quality screener')} titleHint={t('Companies in the style of Buffett and Munger: predictable cash, a moat, little debt, a clear business. Data: the Stocks app and compounders-scores, by fiscal years')}
        tools={<button type="button" className={BUTTON} aria-expanded={view.guide} aria-controls="quality-guide" onClick={() => change((v) => ({ ...v, guide: !v.guide }))} data-quality-guide-toggle>{t('How to use & combine filters')}</button>}>
        <SlideFold id="quality-guide" open={view.guide}>{view.guide && <QualityGuide onApply={(s) => apply(s.id)} active={view.picks} />}</SlideFold>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Pills<string> items={TABS} value={tab} label={t('Quality screener')} labelOf={tabName} titleOf={presetHint} onChange={apply} />
          <Switch checked={view.clear} onChange={(clear) => set((v) => ({ ...v, clear }))} className="text-xs text-slate-600 dark:text-slate-300" trackClassName={view.clear ? 'text-brand' : ''}>{t('Clear business sectors only')}</Switch>
          <Switch checked={view.keepNa} onChange={(keepNa) => set((v) => ({ ...v, keepNa }))} className="text-xs text-slate-600 dark:text-slate-300" trackClassName={view.keepNa ? 'text-brand' : ''}>{t('Keep N/A')}</Switch>
          <CombinatorSwitch value={view.op} onChange={(op) => set((v) => ({ ...v, op }))} off={view.picks.length < 2} offHint={t('Select two or more screens to join them')} />
        </div>
        <div className="flex flex-col gap-3" onKeyDown={onEsc} data-quality-filters>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <FilterField query={query} onQuery={setQuery} open={listed} onOpen={setListed} listId={LIST} field={field}
                onEnter={() => { const r = filters.find((x) => x.s.id === hit); if (r) press(r.s); }}
                onDown={() => { flushSync(() => setListed(true)); stepRows(list.current, field.current, null, 'ArrowDown'); }} />
              <div role="status" className="flex h-5 min-w-0 items-center gap-1 whitespace-nowrap text-xs text-muted" data-quality-picked>
                <span className="font-medium text-slate-700 dark:text-slate-200">{view.picks.length ? t('Selected: {n}', { n: view.picks.length }) : t('Nothing selected')}</span>
                {rows.length > 0 && <><span aria-hidden>·</span><span>{t('Matches: {n} / {total}', { n: found.length, total: rows.length })}</span></>}
              </div>
            </div>
            <PickedLine picked={pickedScreens(view)} op={view.op} last={last} onRemove={press} />
          </div>
          <SlideFold id="quality-filters" open={listed}>
            {/* the frame stands outside the box that scrolls, whose edges fade */}
            <div className="overflow-hidden rounded-xl border border-slate-200 [--panel-pad-x:.75rem] dark:border-slate-700/60">
              <div ref={watchScrollFade} className="scroll-fade scrollbar-hidden max-h-[min(24rem,60vh)] overflow-y-auto pb-1" data-list-box>
                <ScreenList id={LIST} list={list} field={field} open={listed} query={query} rows={filters} groupsOf={groupsOf} enter={hit} onToggle={press} details={details} detailsId={(id) => `quality-${id}-details`} scroller="[data-list-box]" />
              </div>
            </div>
          </SlideFold>
        </div>
        <FormulaLine tree={tree ?? { id: 'n0', kind: 'group', combinator: 'AND', children: [] }} />
        <div className="flex flex-wrap items-center gap-2">
          <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_ROWS); }} placeholder={t('Search')} aria-label={t('Search')} className={`${FIELD_CLASS} w-40`} data-quality-search />
          <button type="button" className={`${BUTTON} disabled:opacity-40`} disabled={!touched} onClick={reset} data-quality-reset>{t('Reset')}</button>
          <span className="text-xs text-muted" data-quality-count>{t('Search result: {n}, rows displayed: {m}', { n: table.rows.length, m: shown.length })}</span>
        </div>
        {rows.length ? (
          <>
            <DataTable name="quality-list" cols={cols} table={table} shown={shown} keyOf={(p) => p.symbol} onRow={(p) => setOpen(open === p.symbol ? null : p.symbol)}
              fold={{ open, of: (p) => <div className="fold-tint px-2 pb-3"><Breakdown f={p.quality!} /></div> }} />
            <MoreRows shown={shown.length} of={table.rows.length} onMore={() => setLimit(limit + PAGE_ROWS)} name="quality" />
          </>
        ) : <Empty text={t('Reading the companies of the Stocks app')} name="quality-table" />}
      </Card>
    </div>
  );
});

/** a line of the breakdown: a criterion of the table, or one of the two kill switches that are no number */
interface Line { id: string; name: string; hint: string; value: string; norm: string; result: string; tone: keyof typeof CELL_CLASS | null }
function lineOf(c: QualityCriterion, f: QualityFacts): Line {
  const killed = judgeKill(c, f) === 'pass';
  const v = judge(c, f);
  return {
    id: c.id, name: qualityName(c.id), hint: criterionHint(c), value: qualityValueText(c, c.value(f, {})) || t('n/a'), norm: normText(c), result: killed ? t('Kill switch') : verdictName(v),
    tone: killed ? 'red' : v === 'fail' ? 'yellow' : v !== 'pass' ? null : c.strict !== null && qualityTone(c.id, f) === 'strong' ? 'dark' : 'light',
  };
}
const lines = (f: QualityFacts): Line[] => QUALITY_CRITERIA.map((c) => lineOf(c, f)).concat([
  { id: 'form', name: t('Tax form'), hint: t('Tax form: 1099, or K-1 for a partnership (by its name and a list of proven funds)'), value: f.form === 'k1' ? 'K-1' : '1099', norm: '1099', result: f.form === 'k1' ? t('Kill switch') : t('Meets'), tone: f.form === 'k1' ? 'red' : 'light' },
  { id: 'sector', name: t('Risky sectors'), hint: t('Risky sectors: biotech, airlines, metals and mining, crypto mining. Their profit hangs on one drug, a price or a coin, so Quality Core leaves them out with a !'), value: f.excludedBy ? excludedName(f.excludedBy) : f.industry ?? t('n/a'), norm: t('none of them'), result: f.excludedBy ? t('Kill switch') : f.excludedBy === null ? t('Meets') : t('no data'), tone: f.excludedBy ? 'red' : f.excludedBy === null ? 'light' : null },
]);

const LINE_COLS = (): DataColumn<Line>[] => [
  { key: 'criterion', className: 'max-sm:whitespace-normal', label: t('Criterion'), text: (l) => l.name, cell: (l) => <span title={l.hint}>{l.name}</span> },
  { key: 'value', label: t('Metric value'), text: (l) => l.value, right: true, allowed: ['string'] },
  { key: 'norm', label: t('Norm'), text: (l) => l.norm, allowed: ['string'] },
  { key: 'result', label: t('Result'), text: (l) => l.result, allowed: ['string'], cell: (l) => (l.tone ? <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${CELL_CLASS[l.tone]}`} data-quality-result={l.tone}>{l.result}</span> : <span className="text-muted" data-quality-result="none">{l.result}</span>) },
];

/** the breakdown of one company: why it has its score, then each criterion with its value, norm and result */
function Breakdown({ f }: { f: QualityFacts }) {
  const cols = useMemoWords(() => LINE_COLS(), []);
  const rows = useMemoWords(() => lines(f), [f]);
  const table = useTypedTable(cols, rows, null, 'quality-criteria');
  return <><p className="px-0 py-2 text-xs" data-quality-why>{scoreWhy(f)}</p><DataTable name="quality-breakdown" className="text-xs" cols={cols} table={table} keyOf={(l) => l.id} /></>;
}

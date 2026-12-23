/// <reference lib="esnext" />
import { memo, useMemo, useState } from 'react';
import { distinctSectors, byRating, filterRated, ratingNum, ratingTone, rateAll, type Cell, type Judged, type RatedStock, type RatingParams } from '../app/dividend-rating';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { RATING } from '../app/rating-feed';
import { Card } from './Card';
import { PAGE_END } from './CardRow';
import { FIELD_CLASS } from './ColumnSelect';
import { DataTable, type DataColumn } from './DataTable';
import { Empty } from './Empty';
import { FilterIcon, ICON_BUTTON } from './icons';
import { RatingThresholds } from './RatingThresholds';
import { SlideFold } from './SlideFold';
import { useFeedState } from './useFeedState';
import { usePrefs, useStore } from './useStore';
import { useTypedTable } from './useTypedTable';

// The tool Top dividend stocks by rating (owner 2026-12-21): every stock of the Stocks universe judged by the criteria of
// the owner's screens (app/dividend-rating.ts). The table is the ratings, a click on a row slides open the breakdown by criterion
// with the four colours; the borders, the yellow width, the dark-green share and the badge cuts are tuned in the Thresholds card
const PAGE_ROWS = 100;
/** the four colours of a cell (owner words: red does not meet, yellow almost, light green meets, dark green beats) */
export const CELL_CLASS: Record<Cell, string> = {
  red: 'bg-rose-500/25 text-rose-800 dark:bg-rose-500/30 dark:text-rose-200',
  yellow: 'bg-amber-400/30 text-amber-900 dark:bg-amber-400/25 dark:text-amber-200',
  light: 'bg-emerald-400/25 text-emerald-900 dark:bg-emerald-400/25 dark:text-emerald-200',
  dark: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-900',
};
const CELL_NAME = (c: Cell): string => ({ red: t('Does not meet'), yellow: t('Almost meets'), light: t('Meets'), dark: t('Beats') })[c];
const num = ratingNum;

const Badge = ({ cell, children, name }: { cell: Cell; children: React.ReactNode; name?: string }) => <span className={`num inline-block min-w-[2.75rem] rounded-full px-2 py-0.5 text-center text-xs font-semibold ${CELL_CLASS[cell]}`} title={CELL_NAME(cell)} data-rating-cell={name ?? cell}>{children}</span>;

const valueCol = (key: string, label: string, unit: string): DataColumn<RatedStock> => ({ key, label, text: (r) => num(r.values[key], unit), value: (r) => r.values[key] ?? undefined, type: unit === '%' ? 'percent' : 'number', right: true });
const COLS = (params: RatingParams): DataColumn<RatedStock>[] => [
  { key: 'company', label: t('Company'), hint: t('The ticker and the name of the company; a click on the row opens its criteria'), text: (r) => `${r.ticker} ${r.name}`, className: 'max-w-[18rem]', cell: (r) => <><div className="font-semibold">{r.ticker}</div><div className="truncate text-xs text-muted">{r.name}</div></> },
  { key: 'sector', label: t('Sector'), text: (r) => r.sector || '-', allowed: ['string'] },
  { key: 'rating', label: t('Rating'), text: (r) => String(r.rating), value: (r) => r.rating, type: 'number', right: true, cell: (r) => <><Badge cell={ratingTone(r.rating, params)} name="rating">{r.rating}</Badge> <span className="text-xs text-muted" data-rating-checked>{t('checked {n} of {m}', { n: r.checked, m: r.of })}</span></> },
  valueCol('dividendYield', t('Dividend yield'), '%'), valueCol('dividendGrowth5y', t('Dividend growth 5Y'), '%'), valueCol('dividendStreak', t('Dividend growth streak'), ''),
];
const BEST_FIRST = { key: 'rating', dir: -1 } as const;

export const DividendRating = memo(function DividendRating() {
  const language = useStore(lang);
  const pr = usePrefs('ratingParams', 'ratingTuning', 'allocTab');
  const params = pr.ratingParams;
  const state = useFeedState(RATING);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const stocks = state?.stocks ?? [];
  const rated = useMemo(() => rateAll(stocks, params), [stocks, params]);
  const sectors = useMemo(() => distinctSectors(rated), [rated]);
  const sector = sectors.find((c) => c === pr.allocTab['rating-sector']) ?? '';
  const setSector = (c: string) => setPrefs({ allocTab: { ...prefs.get().allocTab, 'rating-sector': c } });
  const picked = useMemo(() => byRating(filterRated(rated, { search, sector })), [rated, search, sector]);
  const cols = useMemo(() => COLS(params), [params, language]);
  const table = useTypedTable(cols, picked, BEST_FIRST, 'rating');
  const found = table.rows;
  const shown = found.slice(0, limit);
  const tuning = pr.ratingTuning;
  const hint = t('Each stock is judged by the criteria of your screens that have data: red does not meet the border, yellow almost meets it (within the yellow width), light green meets it, dark green beats it (in the better share of all stocks). Only light and dark green count: rating = 100 x passed / counted criteria, a criterion with no data for a stock is not passed, a criterion no stock has data for is left out. Borders without a number on your screens, the yellow width, the dark-green share and the colour cuts of the rating badge are our variant, not from the screens: tune them in Thresholds');
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 lg:gap-x-6 ${PAGE_END}`} data-dividend-rating>
      <Card id="rating-table" title={t('Top dividend stocks by rating')} titleHint={hint}
        tools={<button type="button" className={`${ICON_BUTTON}${tuning ? ' !text-brand' : ''}`} title={t('Thresholds: adjust the borders and see the ratings change')} aria-label={t('Thresholds')} aria-expanded={tuning} aria-controls="rating-thresholds" onClick={() => setPrefs({ ratingTuning: !tuning })} data-rating-tune><FilterIcon /></button>}>
        <SlideFold id="rating-thresholds" open={tuning}>
          <RatingThresholds />
        </SlideFold>
        {stocks.length ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_ROWS); }} placeholder={t('Search')} aria-label={t('Search')} className={`${FIELD_CLASS} w-40`} data-rating-search />
              <select aria-label={t('Sector')} className={`${FIELD_CLASS} cursor-pointer`} value={sector} onChange={(e) => { setSector(e.target.value); setLimit(PAGE_ROWS); }} data-rating-sector>
                <option value="">{t('Sector')}: {t('All')}</option>{sectors.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="text-xs text-muted" data-rating-count>{t('Search result: {n}, rows displayed: {m}', { n: found.length, m: shown.length })}</span>
            </div>
            <DataTable name="rating-list" cols={cols} table={table} shown={shown} keyOf={(r) => r.ticker} onRow={(r) => setOpen(open === r.ticker ? null : r.ticker)}
              fold={{ open, of: (r) => <div className="bg-slate-50/60 px-2 pb-3 dark:bg-slate-800/30"><Breakdown r={r} /></div> }} />
            {shown.length < found.length && <button type="button" className="self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" onClick={() => setLimit(limit + PAGE_ROWS)} data-rating-more>{t('Show more')}</button>}
          </>
        ) : <Empty text={t('Reading the stocks of the Stocks app')} name="rating-table" />}
      </Card>
    </div>
  );
});

const CRITERIA_COLS = (): DataColumn<Judged>[] => [
  { key: 'criterion', label: t('Criterion'), text: (j) => t(j.spec.name) },
  { key: 'value', label: t('Metric value'), text: (j) => (j.spec.yesNo ? (j.value === null ? '--' : j.value >= 1 ? t('Yes') : t('No')) : num(j.value, j.spec.unit)), value: (j) => j.value ?? undefined, type: 'number', right: true },
  { key: 'border', label: t('Threshold'), text: (j) => (j.spec.yesNo ? t('Yes') : `${j.spec.dir === 'above' ? '≥' : '≤'} ${num(j.border, j.spec.unit)}`), value: (j) => j.border ?? undefined, type: 'number', right: true },
  { key: 'result', label: t('Result'), text: (j) => (j.cell ? CELL_NAME(j.cell) : t('no data')), allowed: ['string'], cell: (j) => (j.cell ? <Badge cell={j.cell}>{CELL_NAME(j.cell)}</Badge> : <span className="text-muted" data-rating-cell="none">{t('no data')}</span>) },
];

/** the breakdown of one stock: criterion, value, border and the colour; its sort and filters are kept from one stock to the next */
function Breakdown({ r }: { r: RatedStock }) {
  const language = useStore(lang);
  const cols = useMemo(() => CRITERIA_COLS(), [language]);
  const table = useTypedTable(cols, r.judged, null, 'rating-criteria');
  return <DataTable name="rating-breakdown" className="text-xs" cols={cols} table={table} keyOf={(j) => j.spec.id} />;
}

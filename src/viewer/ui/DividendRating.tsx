/// <reference lib="esnext" />
import { Fragment, memo, useMemo, useState } from 'react';
import { distinctSectors, filterRated, ratingNum, ratingTone, rateAll, sortRated, type Cell, type RatedStock, type SortKey } from '../app/dividend-rating';
import { lang, t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { RATING } from '../app/rating-feed';
import { Card } from './Card';
import { FIELD_CLASS } from './ColumnSelect';
import { Empty } from './Empty';
import { FilterIcon, ICON_BUTTON } from './icons';
import { RatingThresholds } from './RatingThresholds';
import { SlideFold } from './SlideFold';
import { useFeedState } from './useFeedState';
import { usePrefs, useStore } from './useStore';

// The tool Top dividend stocks by rating (owner 2026-12-21): every stock of the Stocks universe judged by the criteria of
// the owner's screens (app/dividend-rating.ts). The table is the ratings, a click on a row opens the breakdown by criterion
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

export const DividendRating = memo(function DividendRating() {
  const language = useStore(lang);
  const pr = usePrefs('ratingParams', 'ratingTuning');
  const params = pr.ratingParams;
  const state = useFeedState(RATING);
  const [search, setSearch] = useState('');
  const [sector, setSector] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'rating', dir: -1 });
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const stocks = state?.stocks ?? [];
  const rated = useMemo(() => rateAll(stocks, params), [stocks, params]);
  const found = useMemo(() => sortRated(filterRated(rated, { search, sector }), sort.key, sort.dir), [rated, search, sector, sort]);
  const shown = found.slice(0, limit);
  const sectors = useMemo(() => distinctSectors(rated), [rated]);
  const heads: Array<{ key: SortKey; label: string; right?: boolean }> = [
    { key: 'company', label: t('Company') }, { key: 'sector', label: t('Sector') }, { key: 'rating', label: t('Rating') },
    { key: 'dividendYield', label: t('Dividend yield'), right: true }, { key: 'dividendGrowth5y', label: t('Dividend growth 5Y'), right: true }, { key: 'dividendStreak', label: t('Dividend growth streak'), right: true },
  ];
  const tuning = pr.ratingTuning;
  const hint = t('Each stock is judged by the criteria of your screens that have data: red does not meet the border, yellow almost meets it (within the yellow width), light green meets it, dark green beats it (in the better share of all stocks). Only light and dark green count: rating = 100 x passed / counted criteria, a criterion with no data for a stock is not passed, a criterion no stock has data for is left out. Borders without a number on your screens, the yellow width, the dark-green share and the colour cuts of the rating badge are our variant, not from the screens: tune them in Thresholds');
  void language;
  return (
    <div className="grid items-start gap-x-4 lg:gap-x-6" data-dividend-rating>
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
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-sm [&_td]:px-2 [&_td]:py-1.5">
                <thead className="text-xs text-muted"><tr>{heads.map((h) => (
                  <th key={h.key} className={`px-2 pb-1 font-medium ${h.right ? 'text-right' : 'text-left'}`} aria-sort={sort.key === h.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    <button type="button" className="cursor-pointer" onClick={() => setSort({ key: h.key, dir: sort.key === h.key ? (sort.dir === 1 ? -1 : 1) : h.key === 'company' || h.key === 'sector' ? 1 : -1 })} data-rating-sort={h.key}>{h.label}{sort.key === h.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button>
                  </th>))}</tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <Fragment key={r.ticker}>
                      <tr className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40" data-row-key={r.ticker} aria-expanded={open === r.ticker} onClick={() => setOpen(open === r.ticker ? null : r.ticker)}>
                        <td className="max-w-[18rem]"><div className="flex items-center gap-2"><span className="flex size-7 flex-none items-center justify-center rounded-full bg-slate-200 text-[0.65rem] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200" aria-hidden>{r.ticker.slice(0, 2).toUpperCase()}</span><div className="min-w-0"><div className="font-semibold">{r.ticker}</div><div className="truncate text-xs text-muted">{r.name}</div></div></div></td>
                                        <td>{r.sector || '-'}</td>
                        <td><Badge cell={ratingTone(r.rating, params)} name="rating">{r.rating}</Badge> <span className="text-xs text-muted" data-rating-checked>{t('checked {n} of {m}', { n: r.checked, m: r.of })}</span></td>
                        <td className="num text-right">{num(r.values.dividendYield, '%')}</td>
                        <td className="num text-right">{num(r.values.dividendGrowth5y, '%')}</td>
                        <td className="num text-right">{num(r.values.dividendStreak)}</td>
                      </tr>
                      {open === r.ticker && <tr data-rating-detail={r.ticker}><td colSpan={heads.length} className="bg-slate-50/60 px-2 pb-3 dark:bg-slate-800/30"><Breakdown r={r} /></td></tr>}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {shown.length < found.length && <button type="button" className="self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" onClick={() => setLimit(limit + PAGE_ROWS)} data-rating-more>{t('Show more')}</button>}
            {!found.length && <Empty text={t('No stock matches')} name="rating-none" />}
          </>
        ) : <Empty text={t('Reading the stocks of the Stocks app')} name="rating-table" />}
      </Card>
    </div>
  );
});

/** the breakdown of one stock: criterion, value, border and the colour */
function Breakdown({ r }: { r: RatedStock }) {
  return (
    <table className="w-full text-xs" data-rating-breakdown>
      <thead className="text-muted"><tr><th className="px-2 py-1 text-left font-medium">{t('Criterion')}</th><th className="px-2 py-1 text-right font-medium">{t('Metric value')}</th><th className="px-2 py-1 text-right font-medium">{t('Threshold')}</th><th className="px-2 py-1 text-center font-medium">{t('Result')}</th></tr></thead>
      <tbody>{r.judged.map((j) => (
        <tr key={j.spec.id} className="border-t border-slate-100 dark:border-slate-800" data-rating-criterion={j.spec.id}>
          <td className="px-2 py-1">{t(j.spec.name)}</td>
          <td className="num px-2 py-1 text-right">{j.spec.yesNo ? (j.value === null ? '--' : j.value >= 1 ? t('Yes') : t('No')) : num(j.value, j.spec.unit)}</td>
          <td className="num px-2 py-1 text-right">{j.spec.yesNo ? t('Yes') : `${j.spec.dir === 'above' ? '≥' : '≤'} ${num(j.border, j.spec.unit)}`}</td>
          <td className="px-2 py-1 text-center">{j.cell ? <Badge cell={j.cell}>{CELL_NAME(j.cell)}</Badge> : <span className="text-muted" data-rating-cell="none">{t('no data')}</span>}</td>
        </tr>))}</tbody>
    </table>
  );
}

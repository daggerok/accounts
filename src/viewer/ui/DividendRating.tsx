/// <reference lib="esnext" />
import { Fragment, memo, useEffect, useMemo, useState } from 'react';
import { DEFAULT_PARAMS, RATING_SPECS, counted, distinct, filterRated, hasCountry, ratingTone, rateAll, sortRated, statsOf, type Cell, type RatedStock, type SortKey } from '../app/dividend-rating';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { RATING } from '../app/rating-feed';
import { Card } from './Card';
import { FIELD_CLASS } from './ColumnSelect';
import { Empty } from './Empty';
import { FilterIcon, ICON_BUTTON } from './icons';
import { SlideFold } from './SlideFold';
import { useFeedState } from './useFeedState';
import { usePrefs, useStore } from './useStore';

// The tool Top dividend stocks by rating (owner 2026-12-21): every stock of the Stocks universe judged by the criteria of
// the owner's screens (app/dividend-rating.ts). The table is the ratings, a click on a row opens the breakdown by criterion
// with the four colours; the borders, the yellow width and the dark-green share are tuned in the Thresholds card
const PAGE_ROWS = 100;
/** the four colours of a cell (owner words: red does not meet, yellow almost, light green meets, dark green beats) */
export const CELL_CLASS: Record<Cell, string> = {
  red: 'bg-rose-500/25 text-rose-800 dark:bg-rose-500/30 dark:text-rose-200',
  yellow: 'bg-amber-400/30 text-amber-900 dark:bg-amber-400/25 dark:text-amber-200',
  light: 'bg-emerald-400/25 text-emerald-900 dark:bg-emerald-400/25 dark:text-emerald-200',
  dark: 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-900',
};
const CELL_NAME = (c: Cell): string => ({ red: t('Does not meet'), yellow: t('Almost meets'), light: t('Meets'), dark: t('Beats') })[c];
const num = (x: number | null | undefined, unit = ''): string => (typeof x === 'number' && Number.isFinite(x) ? `${(Math.round(x * 100) / 100).toLocaleString('en-US')}${unit === '%' ? '%' : unit === 'x' ? 'x' : ''}` : '--');

const Badge = ({ cell, children, name }: { cell: Cell; children: React.ReactNode; name?: string }) => <span className={`num inline-block min-w-[2.75rem] rounded-full px-2 py-0.5 text-center text-xs font-semibold ${CELL_CLASS[cell]}`} title={CELL_NAME(cell)} data-rating-cell={name ?? cell}>{children}</span>;

/** one number box of the Thresholds card: keeps every usable number at once, a box that reads as none is framed red */
function Border({ id, value, placeholder, onSave }: { id: string; value: number | undefined; placeholder: string; onSave: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => { setText(value === undefined ? '' : String(value)); }, [value]);
  const bad = text.trim() !== '' && !Number.isFinite(Number(text));
  return <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={text} placeholder={placeholder} aria-label={id} aria-invalid={bad || undefined} data-rating-border={id}
    className={`tap-text num h-7 w-24 rounded-md border bg-white px-2 text-right dark:bg-slate-900 ${bad ? 'border-rose-500' : 'border-slate-300 dark:border-slate-600'}`}
    onChange={(e) => { setText(e.target.value); const v = e.target.value.trim(); if (v === '') onSave(null); else if (Number.isFinite(Number(v))) onSave(Number(v)); }} />;
}

export const DividendRating = memo(function DividendRating() {
  const language = useStore(lang);
  const pr = usePrefs('ratingParams', 'ratingTuning');
  const params = pr.ratingParams;
  const state = useFeedState(RATING);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [sector, setSector] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'rating', dir: -1 });
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const stocks = state?.stocks ?? [];
  const rated = useMemo(() => rateAll(stocks, params), [stocks, params]);
  const stats = useMemo(() => statsOf(stocks, params), [stocks, params]);
  const found = useMemo(() => sortRated(filterRated(rated, { search, country, sector }), sort.key, sort.dir), [rated, search, country, sector, sort]);
  const shown = found.slice(0, limit);
  const countries = useMemo(() => distinct(rated, 'country'), [rated]);
  const sectors = useMemo(() => distinct(rated, 'sector'), [rated]);
  const used = useMemo(() => counted(stats), [stats]);
  // no stock has a country in the feed: no Country column and no Country filter, they return when the field appears
  const withCountry = useMemo(() => hasCountry(rated), [rated]);
  const heads: Array<{ key: SortKey; label: string; right?: boolean }> = [
    { key: 'company', label: t('Company') }, ...(withCountry ? [{ key: 'country' as const, label: t('Country') }] : []), { key: 'sector', label: t('Sector') }, { key: 'rating', label: t('Rating') },
    { key: 'dividendYield', label: t('Dividend yield'), right: true }, { key: 'dividendGrowth5y', label: t('Dividend growth 5Y'), right: true }, { key: 'dividendStreak', label: t('Dividend growth streak'), right: true },
  ];
  const tuning = pr.ratingTuning;
  const setBorder = (id: string, n: number | null) => { const cur = prefs.get().ratingParams; const borders = { ...cur.borders }; if (n === null) delete borders[id]; else borders[id] = n; setPrefs({ ratingParams: { ...cur, borders } }); };
  const setShare = (key: 'yellow' | 'dark') => (n: number | null) => { const cur = prefs.get().ratingParams; setPrefs({ ratingParams: { ...cur, [key]: n === null ? DEFAULT_PARAMS[key] : Math.min(1, Math.max(0, n / 100)) } }); };
  const hint = t('Each stock is judged by the criteria of your screens that have data: red does not meet the border, yellow almost meets it (within the yellow width), light green meets it, dark green beats it (in the better share of all stocks). Only light and dark green count: rating = 100 x passed / counted criteria, a criterion with no data for a stock is not passed, a criterion no stock has data for is left out. Borders without a number on your screens, the yellow width and the dark-green share are our variant, not from the screens: tune them in Thresholds');
  void language;
  return (
    <div className="grid items-start gap-x-4 lg:gap-x-6" data-dividend-rating>
      <Card id="rating-table" title={t('Top dividend stocks by rating')} titleHint={hint}
        tools={<button type="button" className={`${ICON_BUTTON}${tuning ? ' !text-brand' : ''}`} title={t('Thresholds: adjust the borders and see the ratings change')} aria-label={t('Thresholds')} aria-expanded={tuning} aria-controls="rating-thresholds" onClick={() => setPrefs({ ratingTuning: !tuning })} data-rating-tune><FilterIcon /></button>}>
        <SlideFold id="rating-thresholds" open={tuning}>
          <div className="flex flex-col gap-2 pb-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold" title={t('The border of every criterion, in the unit of its metric. Empty means the default: the number of your screens, or for our variant the median of all stocks that have data. The yellow width (percent of the border) and the dark-green share (percent of all stocks) are our variant too')}>{t('Thresholds')}</span>
              <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" onClick={() => setPrefs({ ratingParams: DEFAULT_PARAMS })} data-rating-reset>{t('Reset')}</button>
            </div>
        <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
          {RATING_SPECS.map((s) => {
            const st = stats.find((x) => x.spec.id === s.id);
            const off = !used.some((x) => x.spec.id === s.id);
            return (
              <label key={s.id} className={`flex items-center justify-between gap-2 text-xs ${off ? 'opacity-50' : ''}`} data-rating-spec={s.id}>
                <span className="min-w-0 truncate" title={off ? t('No stock has data: left out') : undefined}>{t(s.name)} <span className="text-muted">{s.yesNo ? '' : s.dir === 'above' ? '≥' : '≤'}{s.border === null ? ` (${t('our variant')})` : ''}</span></span>
                {s.yesNo ? <span className="text-muted" data-rating-yesno={s.id}>{t('Passes on Yes, no border')}</span> : <Border id={s.id} value={params.borders[s.id]} placeholder={num(st?.border ?? s.border)} onSave={(n) => setBorder(s.id, n)} />}
              </label>
            );
          })}
          <label className="flex items-center justify-between gap-2 text-xs"><span>{t('Yellow width, % of the border')} <span className="text-muted">({t('our variant')})</span></span><Border id="yellow" value={params.yellow === DEFAULT_PARAMS.yellow ? undefined : params.yellow * 100} placeholder={String(DEFAULT_PARAMS.yellow * 100)} onSave={setShare('yellow')} /></label>
          <label className="flex items-center justify-between gap-2 text-xs"><span>{t('Dark green share, % of stocks')} <span className="text-muted">({t('our variant')})</span></span><Border id="dark" value={params.dark === DEFAULT_PARAMS.dark ? undefined : params.dark * 100} placeholder={String(DEFAULT_PARAMS.dark * 100)} onSave={setShare('dark')} /></label>
        </div>
          </div>
        </SlideFold>
        {stocks.length ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <input type="search" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_ROWS); }} placeholder={t('Search')} aria-label={t('Search')} className={`${FIELD_CLASS} w-40`} data-rating-search />
              {withCountry && <select aria-label={t('Country')} className={`${FIELD_CLASS} cursor-pointer`} value={country} onChange={(e) => { setCountry(e.target.value); setLimit(PAGE_ROWS); }} data-rating-country>
                <option value="">{t('Country')}: {t('All')}</option>{countries.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>}
              <select aria-label={t('Sector')} className={`${FIELD_CLASS} cursor-pointer`} value={sector} onChange={(e) => { setSector(e.target.value); setLimit(PAGE_ROWS); }} data-rating-sector>
                <option value="">{t('Sector')}: {t('All')}</option>{sectors.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="text-xs text-muted" data-rating-count>{t('Search result: {n}, rows displayed: {m}', { n: found.length, m: shown.length })}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-sm [&_td]:px-2 [&_td]:py-1.5">
                <thead className="text-xs text-muted"><tr>{heads.map((h) => (
                  <th key={h.key} className={`px-2 pb-1 font-medium ${h.right ? 'text-right' : 'text-left'}`} aria-sort={sort.key === h.key ? (sort.dir === 1 ? 'ascending' : 'descending') : undefined}>
                    <button type="button" className="cursor-pointer" onClick={() => setSort({ key: h.key, dir: sort.key === h.key ? (sort.dir === 1 ? -1 : 1) : h.key === 'company' || h.key === 'country' || h.key === 'sector' ? 1 : -1 })} data-rating-sort={h.key}>{h.label}{sort.key === h.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}</button>
                  </th>))}</tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <Fragment key={r.ticker}>
                      <tr className="cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40" data-row-key={r.ticker} aria-expanded={open === r.ticker} onClick={() => setOpen(open === r.ticker ? null : r.ticker)}>
                        <td className="max-w-[18rem]"><div className="flex items-center gap-2"><span className="flex size-7 flex-none items-center justify-center rounded-full bg-slate-200 text-[0.65rem] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200" aria-hidden>{r.ticker.slice(0, 2).toUpperCase()}</span><div className="min-w-0"><div className="font-semibold">{r.ticker}</div><div className="truncate text-xs text-muted">{r.name}</div></div></div></td>
                        {withCountry && <td>{r.country || '-'}</td>}
                        <td>{r.sector || '-'}</td>
                        <td><Badge cell={ratingTone(r.rating)} name="rating">{r.rating}</Badge> <span className="text-xs text-muted" data-rating-checked>{t('checked {n} of {m}', { n: r.checked, m: r.of })}</span></td>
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

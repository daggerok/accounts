/// <reference lib="esnext" />
import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_PARAMS, RATING_SPECS, counted, ratingNum, statsOf, withBorder, withShare, withTone, type RatingParams, type ShareKey, type ToneKey } from '../app/dividend-rating';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { RATING } from '../app/rating-feed';
import { useFeedState } from './useFeedState';
import { usePrefs } from './useStore';

// The Thresholds of Top dividend stocks (owner 2026-12-21: in the card of the page and in the 🔍 panel, one component, one
// logic): a border per criterion, the yellow width, the dark-green share and the three cuts of the rating badge. Every number
// is the owner's to type; an empty box is the default of app/dividend-rating.ts. The rules are withBorder, withShare and withTone there
const num = ratingNum;

/** one number box: keeps every usable number at once, a box that reads as none is framed red */
function Border({ id, label, value, placeholder, onSave }: { id: string; label: string; value: number | undefined; placeholder: string; onSave: (n: number | null) => void }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  useEffect(() => { setText(value === undefined ? '' : String(value)); }, [value]);
  const bad = text.trim() !== '' && !Number.isFinite(Number(text));
  return <input type="text" inputMode="decimal" autoComplete="off" spellCheck={false} value={text} placeholder={placeholder} aria-label={label} aria-invalid={bad || undefined} data-rating-border={id}
    className={`tap-text num h-7 w-24 rounded-md border bg-white px-2 text-right dark:bg-slate-900 ${bad ? 'border-rose-500' : 'border-slate-300 dark:border-slate-600'}`}
    onChange={(e) => { setText(e.target.value); const v = e.target.value.trim(); if (v === '') onSave(null); else if (Number.isFinite(Number(v))) onSave(Number(v)); }} />;
}

const save = (next: (p: RatingParams) => RatingParams) => setPrefs({ ratingParams: next(prefs.get().ratingParams) });
const SHARES: Array<{ key: ShareKey; label: string }> = [{ key: 'yellow', label: 'Yellow width, % of the border' }, { key: 'dark', label: 'Dark green share, % of stocks' }];
const TONES: Array<{ key: ToneKey; label: string }> = [{ key: 'toneDark', label: 'Rating badge: dark green from' }, { key: 'toneLight', label: 'Rating badge: light green from' }, { key: 'toneYellow', label: 'Rating badge: yellow from' }];

export function RatingThresholds() {
  const params = usePrefs('ratingParams').ratingParams;
  const state = useFeedState(RATING);
  const stocks = state?.stocks ?? [];
  const stats = useMemo(() => statsOf(stocks, params), [stocks, params]);
  const used = useMemo(() => counted(stats), [stats]);
  return (
    <div className="flex flex-col gap-2 pb-1" data-rating-thresholds>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold" title={t('The border of every criterion, in the unit of its metric. Empty means the default: the number of your screens, or for our variant the median of all listed payers that have data. The yellow width (percent of the border), the dark-green share (percent of all listed payers) and the badge cuts are our variant too')}>{t('Thresholds')}</span>
        <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300" onClick={() => setPrefs({ ratingParams: DEFAULT_PARAMS })} data-rating-reset>{t('Reset')}</button>
      </div>
      <div className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
        {RATING_SPECS.map((s) => {
          const st = stats.find((x) => x.spec.id === s.id);
          const off = !used.some((x) => x.spec.id === s.id);
          return (
            <label key={s.id} className={`flex items-center justify-between gap-2 text-xs ${off ? 'opacity-50' : ''}`} data-rating-spec={s.id}>
              <span className="min-w-0 truncate" title={off ? t('No stock has data: left out') : undefined}>{t(s.name)} <span className="text-muted">{s.yesNo ? '' : s.dir === 'above' ? '≥' : '≤'}{s.border === null ? ` (${t('our variant')})` : ''}</span></span>
              {s.yesNo ? <span className="text-muted" data-rating-yesno={s.id}>{t('Passes on Yes, no border')}</span> : <Border id={s.id} label={t(s.name)} value={params.borders[s.id]} placeholder={num(st?.border ?? s.border)} onSave={(n) => save((p) => withBorder(p, s.id, n))} />}
            </label>
          );
        })}
        {SHARES.map(({ key, label }) => (
          <label key={key} className="flex items-center justify-between gap-2 text-xs"><span>{t(label)} <span className="text-muted">({t('our variant')})</span></span>
            <Border id={key} label={t(label)} value={params[key] === DEFAULT_PARAMS[key] ? undefined : params[key] * 100} placeholder={String(DEFAULT_PARAMS[key] * 100)} onSave={(n) => save((p) => withShare(p, key, n))} /></label>
        ))}
        {TONES.map(({ key, label }) => (
          <label key={key} className="flex items-center justify-between gap-2 text-xs"><span>{t(label)} <span className="text-muted">({t('our variant')})</span></span>
            <Border id={key} label={t(label)} value={params[key] === DEFAULT_PARAMS[key] ? undefined : params[key]} placeholder={String(DEFAULT_PARAMS[key])} onSave={(n) => save((p) => withTone(p, key, n))} /></label>
        ))}
      </div>
    </div>
  );
}

/// <reference lib="esnext" />
import { LEVELS, hasKeepNa, levelFilter, levelOf, toggleKeepNa, type LevelId } from '../../shared/criteria-columns';
import { t } from '../app/i18n';

// The one-click levels under the filter of a criterion column (plan buy-scorecards A1): Any clears it, OK or better `>-1`,
// Good `>0`, Great `>1`; the keep N/A switch appends `,?` (comma = OR, ? = no data) so rows with no data pass too. Typing a
// custom filter stays possible: no level is lit then. The tooltips are written in the language of the page

const BTN = 'hit rounded border px-1 text-[10px] font-semibold leading-4 transition-colors';
const OFF = 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800';
const ON = 'border-brand-ring bg-brand-soft text-brand-ink';

const LABEL = (id: LevelId): string => (id === 'ok' ? t('OK') : id === 'good' ? t('Good') : t('Great'));
const TITLE = (id: LevelId): string => (id === 'ok' ? t('>-1: so-so or better') : id === 'good' ? t('>0: good or better') : t('>1: great'));

export const COMPUTED_KEEP_NA_TITLE = (): string => t('Keep N/A: on, a criterion with no level is left out (the score, average and median use the known ones only) and ,? keeps rows with no number; off, every criterion counts and N/A counts as 0');
export const KEEP_NA_TITLE = (): string => t('Keep N/A: N/A means the criterion has no integer for this row, either not applicable to its business type or no data. On adds ,? to the filter (comma = OR, ? = no data), so those rows stay. Off, rows with no data do not pass any filter');

/** `only`: a computed column (its number is out of the criteria's levels): Any and the keep N/A switch only, the filter is typed */
export function LevelButtons({ name, value, onChange, only }: { name: string; value: string; onChange: (filter: string) => void; only?: boolean }) {
  const level = levelOf(value);
  const keep = hasKeepNa(value);
  const any = value.trim() === '';
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1" data-levels={name}>
      <button type="button" className={`${BTN} ${any ? ON : OFF}`} title={t('Any value: no filter on this column')} aria-pressed={any} onClick={() => onChange('')} data-level="any">{t('Any')}</button>
      {!only && LEVELS.map((l) => (
        <button key={l.id} type="button" className={`${BTN} ${level === l.id ? ON : OFF}`} title={TITLE(l.id)} aria-pressed={level === l.id} onClick={() => onChange(levelFilter(l.id, keep))} data-level={l.id}>{LABEL(l.id)}</button>
      ))}
      <button type="button" role="switch" aria-checked={keep} className={`${BTN} ${keep ? ON : OFF} ${any ? 'opacity-50' : ''}`} title={only ? COMPUTED_KEEP_NA_TITLE() : KEEP_NA_TITLE()} onClick={() => onChange(toggleKeepNa(value, !keep))} data-keep-na={keep ? 'on' : 'off'}>{t('keep N/A')}</button>
    </div>
  );
}

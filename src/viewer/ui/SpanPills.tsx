/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { SPANS, toggleSpan, type Span } from '../app/spans';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

/** a span's name over its number in the card: the chips say MTD ... All, the columns MTD ... All time */
export const spanName = (s: Span): string => ({ MTD: t('MTD'), QTD: t('QTD'), YTD: t('YTD'), '1Y': t('1Y'), All: t('All time') })[s];

// The time span chips of a card, several on at once (app/spans.ts): MTD QTD YTD 1Y All, or the spans `of` the card
// offers with their own words (`labelOf`); the card shows the ones on, every span when none is (owner 2026-12-01, ADP
// Summary's Contributions and Dividends and earnings, Fidelity Summary's Income)
export function SpanPills({ value, label, onChange, of = SPANS, labelOf }: { value: readonly Span[]; label: string; onChange: (v: Span[]) => void; of?: readonly Span[]; labelOf?: (s: Span) => string }) {
  return (
    <div role="group" aria-label={label} data-spans={value.join(' ')} className={`flex flex-none items-center ${PILL_GAP}`} title={t('Several at once; none on: every span')}>
      {of.map((s) => {
        const on = value.indexOf(s) >= 0;
        return <button key={s} type="button" aria-pressed={on} className={pillClass(on)} style={pillStyle(on)} onClick={() => onChange(toggleSpan(value, s, of))}>{labelOf ? labelOf(s) : s === 'All' ? t('All') : s}</button>;
      })}
    </div>
  );
}

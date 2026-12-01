/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { SPANS, toggleSpan, type Span } from '../app/spans';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

/** a span's name over its number in the card: the chips say MTD ... All, the columns MTD ... All time */
export const spanName = (s: Span): string => ({ MTD: t('MTD'), QTD: t('QTD'), YTD: t('YTD'), '1Y': t('1Y'), All: t('All time') })[s];

// The time span chips of a card, several on at once (app/spans.ts): MTD QTD YTD 1Y All, or the spans `of` the card
// offers with their own words (`labelOf`); the card shows the ones on, every span when none is (owner 2026-12-01, ADP
// Summary's Contributions and Dividends and earnings, Fidelity Summary's Income)
// `place`: where the group stands in the card head (passed as the card's `lead`): in the middle between the title and the
// tools (Income) or at the right; on a phone always a line of its own under the title's, at the right edge, never torn
// over two lines (owner 2026-12-01: "make sure it will properly work on mobile, tablets")
export function SpanPills({ value, label, onChange, of = SPANS, labelOf, place }: { value: readonly Span[]; label: string; onChange: (v: Span[]) => void; of?: readonly Span[]; labelOf?: (s: Span) => string; place?: 'middle' | 'right' }) {
  const group = <SpanGroup value={value} label={label} onChange={onChange} of={of} labelOf={labelOf} />;
  if (!place) return group;
  return <div className={`flex flex-1 gap-1 ${place === 'middle' ? 'justify-center' : 'justify-end'} max-sm:order-last max-sm:basis-full max-sm:justify-end`} data-span-line={place}>{group}</div>;
}

function SpanGroup({ value, label, onChange, of, labelOf }: { value: readonly Span[]; label: string; onChange: (v: Span[]) => void; of: readonly Span[]; labelOf?: (s: Span) => string }) {
  return (
    <div role="group" aria-label={label} data-spans={value.join(' ')} className={`flex flex-none items-center ${PILL_GAP}`} title={t('Several at once; none on: every span')}>
      {of.map((s) => {
        const on = value.indexOf(s) >= 0;
        return <button key={s} type="button" aria-pressed={on} className={pillClass(on)} style={pillStyle(on)} onClick={() => onChange(toggleSpan(value, s, of))}>{labelOf ? labelOf(s) : s === 'All' ? t('All') : s}</button>;
      })}
    </div>
  );
}

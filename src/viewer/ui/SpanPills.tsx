/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { SPANS, type Span } from '../app/spans';
import { HeadGroup } from './HeadGroup';
import { MultiPills } from './MultiPills';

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
  return <HeadGroup place={place} name="spans">{group}</HeadGroup>;
}

function SpanGroup({ value, label, onChange, of, labelOf }: { value: readonly Span[]; label: string; onChange: (v: Span[]) => void; of: readonly Span[]; labelOf?: (s: Span) => string }) {
  return <MultiPills items={of} value={value} label={label} onChange={onChange} name="spans" title={t('Several at once; none on: every span')} labelOf={(s) => (labelOf ? labelOf(s) : s === 'All' ? t('All') : s)} />;
}

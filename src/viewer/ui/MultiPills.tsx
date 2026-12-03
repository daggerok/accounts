/// <reference lib="esnext" />
import { togglePicked, toggleIn } from '../app/multi';
import { PILL_GAP, pillClass, pillStyle, segmentClass, TRACK } from './Pills';

// Chips several of which can be on at once (rules: app/multi.ts): the time spans of a card (SpanPills), the intervals of
// the price chart (Fundamentals). Each chip is a toggle button; `name` marks the group for the card head's CSS
// `picked`: what the chips choose follows the order of the clicks (the chart intervals: their charts stand in that order),
// otherwise the set's order
// `track`: drawn like a choice of one (Pills: one track, the chips on it raised), the look the owner asked for the chart
// intervals (2026-12-03: "use our option style"), instead of filled chips
export function MultiPills<T extends string>({ items, value, label, labelOf, onChange, title, name, picked = false, track = false }: { items: readonly T[]; value: readonly T[]; label: string; labelOf: (v: T) => string; onChange: (v: T[]) => void; title?: string; name?: string; picked?: boolean; track?: boolean }) {
  return (
    <div role="group" aria-label={label} data-multi={name} data-spans={name === 'spans' ? value.join(' ') : undefined} className={`flex flex-none items-center ${track ? TRACK : PILL_GAP}`} title={title}>
      {items.map((s) => {
        const on = value.indexOf(s) >= 0;
        const next = () => onChange(picked ? togglePicked(value, s) : toggleIn(value, s, items));
        return <button key={s} type="button" aria-pressed={on} className={track ? segmentClass(on) : pillClass(on)} style={track ? undefined : pillStyle(on)} onClick={next} data-chip={s}>{labelOf(s)}</button>;
      })}
    </div>
  );
}

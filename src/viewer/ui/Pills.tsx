import { t } from '../app/i18n';
import { rovingEnabled } from '../app/focus';
import { EdgeScrollRow } from './EdgeScrollRow';
import { TipPill } from './TipPill';

/** the pill look, shared by every pill row (single choice here, on and off pills in KindFilter) */
// every pill has a background (owner 2026-11-24: consistent spacing between chips: a pill without one looked further
// from its neighbours than two filled ones); rows keep one 4 px gap. The chosen pill is white on the brand colour in the
// light theme and dark on it in the dark one, where the brand colour is light (white on it was 2.3-3.0:1, slate-900 is
// 6-7.8:1). `hit`: a taller invisible hit area on touch screens (index.css)
export const pillClass = (on: boolean, dense = false): string => `hit whitespace-nowrap rounded-full ${dense ? 'px-1.5' : 'px-2.5'} py-0.5 text-xs font-medium transition-colors ${on ? 'text-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`;
export const PILL_GAP = 'gap-1';
/** between groups of controls of one place: the app's gutter, as between the cards (owner 2026-12-01: "add our theme app
 * spacing" between the report's filters, its menu and Export) */
export const GROUP_GAP = 'gap-x-4 gap-y-2 lg:gap-x-6';
// A 28 px round icon button (the run icon, the + and the sort arrows of the Screens panel): filled with the brand color when `on`
export const roundClass = (on: boolean): string => `hit flex h-7 w-7 flex-none items-center justify-center rounded-full transition-colors ${on ? 'text-white dark:text-slate-900' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'}`;
export const pillStyle = (on: boolean): React.CSSProperties | undefined => (on ? { background: 'var(--brand)' } : undefined);

/**
 * A choice of one looks like the % $ switch (ui/Toggle.tsx), not like the chips (owner 2026-12-01: "why we haven't styled
 * these buttons as option ... now it looks like multiselect which is not true"): one shared track, the chosen segment a
 * raised thumb, the others plain text on the track. The same weight in both states, so the track never changes width;
 * the hit areas do not spill on the neighbour segment (`--hit-x: 0`)
 */
/** the plate under a track, also under a lone control that stands next to tracks (the switch of the chart window head) */
export const PLATE = 'rounded-xl bg-slate-100 dark:bg-slate-800';
export const TRACK = `${PLATE} p-0.5 [--hit-x:0px]`;
export const segmentClass = (on: boolean, dense = false): string => `hit whitespace-nowrap rounded-full ${dense ? 'px-1.5' : 'px-2.5'} py-0.5 text-xs font-medium transition-colors ${on ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-600 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`;

/**
 * The keys of one choice drawn as radio pills (WAI-ARIA radio group), for Pills and for a choice spread over several
 * places (the Accounts column heads, ui/AccountRow.tsx): one Tab stop (the chosen pill, else the first one that is on),
 * the arrows move and choose. The radios under the element that gets `onKeyDown` must stand in the order of `items`
 */
export function radioKeys<T extends string>(items: readonly T[], value: T, onChange: (v: T) => void, disabledOf?: (v: T) => string | null): { stop: number; onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void } {
  const enabled = items.map((v) => (disabledOf?.(v) ?? null) === null);
  const stop = items.includes(value) ? items.indexOf(value) : Math.max(0, enabled.indexOf(true));
  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>): void => {
    if (!(e.target as HTMLElement).closest('[role=radio]')) return;
    const to = rovingEnabled(enabled, Math.max(0, items.indexOf(value)), e.key);
    if (to === null) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus();
    if (items[to] !== value) onChange(items[to]!);
  };
  return { stop, onKeyDown };
}

// A row of options, one chosen (the balance periods, the Accounts order, the Upcoming dividends window), drawn as a track
// with a thumb (TRACK, segmentClass). One component for every such row (rules/reusable-components.md)
// `dense`: one line for a long row (the periods, owner 2026-11-24: "single line only", never on top of each other): tight
// pills spread over the width with at least 2 px between them; a row wider than its box scrolls sideways
// `edges`: a dense row too long for a phone (the 25 periods of the balance chart, on the card and in its ⤢ copy) scrolls in an EdgeScrollRow, whose
// fading sides and ‹ › tell that more pills hide there
// `wide`: an edge-scrolled row with the padding of a normal track, for a strip that stands next to a normal track (the sections in the Fundamentals window head)
// `storeKey`: an edge-scrolled row keeps its scroll position across reloads (EdgeScrollRow)
// `prevLabel`, `nextLabel`: what the ‹ › of an edge-scrolled row say (the periods by default; the ticker page sections in
// the Fundamentals window head say sections)
// `fill`: the track takes the whole width and the pills share it equally (the mode tabs of the Upcoming card on a phone)
// `titleOf`: the tooltip of a pill that is on
// `nameOf`: the full name read out for a pill whose label is short; `tipOf`: the themed tooltip of a pill (ui/TipPill.tsx)
// `disabledOf`: the hint why a pill is off, null when it is on; an off pill is dimmed, a click on it changes nothing and
// the hint is its tooltip (aria-disabled, so the hint still shows on hover and the keys still reach it)
export function Pills<T extends string>({ items, value, label, labelOf, onChange, className = '', dense = false, edges = false, wide = false, storeKey, titleOf, nameOf, tipOf, disabledOf, prevLabel, nextLabel, fill = false }: { items: readonly T[]; value: T; label: string; labelOf: (v: T) => string; onChange: (v: T) => void; className?: string; dense?: boolean; edges?: boolean; wide?: boolean; storeKey?: string; titleOf?: (v: T) => string; nameOf?: (v: T) => string; tipOf?: (v: T) => React.ReactNode; disabledOf?: (v: T) => string | null; prevLabel?: string; nextLabel?: string; fill?: boolean }) {
  const { stop, onKeyDown } = radioKeys(items, value, onChange, disabledOf);
  const pills = items.map((v, i) => {
    const hint = disabledOf?.(v) ?? null;
    const props = {
      role: 'radio', 'aria-checked': v === value, tabIndex: i === stop ? 0 : -1, 'aria-disabled': hint === null ? undefined : true,
      'aria-label': nameOf?.(v), title: hint ?? titleOf?.(v),
      onClick: () => { if (hint === null) onChange(v); },
      className: `${dense ? 'flex-none ' : ''}${fill ? 'flex-1 ' : ''}${segmentClass(v === value, dense && !wide)}${hint === null ? '' : ' cursor-not-allowed opacity-50'}`,
    } as const;
    return tipOf
      ? <TipPill key={v} {...props} tip={tipOf(v)}>{labelOf(v)}</TipPill>
      : <button key={v} type="button" {...props}>{labelOf(v)}</button>;
  });
  if (dense && edges) {
    return (
      <EdgeScrollRow label={label} items="[role=radio]" storeKey={storeKey} prevLabel={prevLabel ?? t('Previous periods')} nextLabel={nextLabel ?? t('Next periods')} reveal="[aria-checked=true]" revealKey={value} className={className}>
        {/* as wide as the row at least, the pills spread over it when they fit (owner 2026-12-01: "if we have such a wide
            view please spread all the values for the 100% plate width"); a row too narrow for them scrolls as before */}
        <div className={`flex min-w-full flex-none justify-between ${TRACK}`} role="radiogroup" aria-label={label} data-pills onKeyDown={onKeyDown}>{pills}</div>
      </EdgeScrollRow>
    );
  }
  return (
    <div className={`flex ${fill ? 'w-full' : 'w-fit max-w-full'} ${TRACK} ${dense ? 'hit-room scrollbar-hidden flex-nowrap overflow-x-auto' : 'flex-wrap'} ${className}`} role="radiogroup" aria-label={label} data-pills onKeyDown={onKeyDown}>
      {pills}
    </div>
  );
}

// A row of pill buttons where several are chosen in an order (the Upcoming dividends sort): each chosen pill is filled
// and, once there is more than one, says its place (1, 2, ...); a click adds a pill after the chosen ones or takes it out
export function OrderPills<T extends string>({ items, value, label, labelOf, onToggle, className = '' }: { items: readonly T[]; value: readonly T[]; label: string; labelOf: (v: T) => string; onToggle: (v: T) => void; className?: string }) {
  return (
    <div className={`flex flex-wrap ${PILL_GAP} ${className}`} role="group" aria-label={label} data-order-pills>
      {items.map((v) => {
        const at = value.indexOf(v);
        return (
          <button key={v} type="button" aria-pressed={at >= 0} onClick={() => onToggle(v)} className={pillClass(at >= 0)} style={pillStyle(at >= 0)} data-order={at >= 0 ? at + 1 : undefined}>
            {labelOf(v)}{at >= 0 && value.length > 1 && <span className="num ml-1 text-[10px] font-bold opacity-80">{at + 1}</span>}
          </button>
        );
      })}
    </div>
  );
}

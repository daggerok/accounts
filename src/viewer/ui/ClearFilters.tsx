/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { t } from '../app/i18n';

// Clear Filters of Positions (owner 2026-11-25: it floats in the gutter and must not move the page; owner 2026-12-14: "add a
// little bit of animations to positions" when it appears and disappears, and when it clears): it fades in and, once the
// last filter is gone, fades out before it leaves the page. Only the opacity moves, the translate that centers it in the
// gutter stays as it was; with reduced motion asked by the system it simply comes and goes (index.css .clear-filters)
const FADE_MS = 160;

export function ClearFilters({ on, onClear }: { on: number; onClear: () => void }) {
  const [last, setLast] = useState(on); // the count while it fades out, so its title keeps a number
  const [gone, setGone] = useState(on === 0);
  useEffect(() => {
    if (on > 0) { setLast(on); setGone(false); return; }
    const id = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(id);
  }, [on]);
  if (gone && on === 0) return null;
  return (
    <button type="button" data-leaving={on === 0 ? '' : undefined} tabIndex={on === 0 ? -1 : undefined} aria-hidden={on === 0 ? true : undefined}
      className="clear-filters hit absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[calc(50%+0.5rem)] rounded-md border border-brand-ring bg-white px-2 text-xs font-medium leading-5 text-brand-strong hover:bg-brand-soft dark:bg-slate-900 lg:-translate-y-[calc(50%+0.75rem)]"
      title={t('Clear all {n} filters', { n: on || last })} onClick={onClear} data-clear-filters data-over-bars>{t('Clear Filters')}</button>
  );
}

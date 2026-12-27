/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { t } from '../app/i18n';
import { panelRoom, pressCloses, zoomOpen } from '../app/overlay';
import { GutterScrollbars } from './GutterScrollbars';
import { CloseIcon, CORNER_BUTTON } from './icons';
import { Z } from './layers';
import { useOutsidePress } from './useOutsidePress';

// A panel that slides down under the toolbar and back up (pattern slide-down-panels, its overlay form): it lies OVER the
// page (owner 2026-12-03: "do not move whole page content when we open settings ... slide down like now, but on top of
// current site ... less blinks and jumps"), so the tabs, the cards and the tables stay where they are and measure nothing
// again. It takes no room (a sticky box of no height under the navbar), is as tall as its content up to the footer strip
// and scrolls inside past that. ⚙️, ✕, Esc and a press on the page under it close it. `tools` sit right after the title, `endTools` right before the ✕
// (the Settings resets, owner 2026-11-24). `sub` is a second line of the head that stays above the scrolling body (the field of the 🔍 panel). Above the gutter scrollbars (z 15), under the ⤢ windows (z 50) and the 🔔 popups (z 60), the ladder is ui/layers.ts
export function SlidePanel({ open, title, icon, onClose, id, children, tools, endTools, sub }: { open: boolean; title: string; icon?: string; onClose: () => void; id: string; children?: React.ReactNode; tools?: React.ReactNode; endTools?: React.ReactNode; sub?: React.ReactNode }) {
  const box = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<number | undefined>(undefined);
  const close = useRef(onClose);
  close.current = onClose;

  // the height it may take: from its own top down to the footer strip; its top moves on a phone where the page scrolls, and
  // on one held sideways where the navbar folds above it (the end of its transition)
  useEffect(() => {
    if (!open) return undefined;
    const measure = () => {
      const el = box.current;
      if (!el) return;
      const foot = document.querySelector('footer')?.getBoundingClientRect().height ?? 0;
      setRoom(panelRoom(el.getBoundingClientRect().top, window.innerHeight, foot));
    };
    measure();
    window.addEventListener('resize', measure);
    document.addEventListener('scroll', measure, { capture: true, passive: true });
    document.addEventListener('transitionend', measure, true);
    return () => { document.removeEventListener('transitionend', measure, true); window.removeEventListener('resize', measure); document.removeEventListener('scroll', measure, { capture: true }); };
  }, [open]);

  // a press on the page under it closes it (the press still does its own thing there); Esc closes it, except while a ⤢
  // window is open above (its Esc is its own). Focus inside goes back to the button that opened it
  useOutsidePress([box], (e) => {
    const at = e.target instanceof Element ? e.target : null;
    // its own button may stand on the page (🔍 in the tabs panel): that press is the button's toggle, not a press away
    if (at?.closest(`[aria-controls="${id}"]`)) return;
    if (pressCloses({ panel: false, page: !!at?.closest('[data-scroll], footer') })) close.current();
  }, open);
  useEffect(() => {
    if (!open) return undefined;
    const done = () => {
      if (box.current?.contains(document.activeElement)) document.querySelector<HTMLElement>(`[aria-controls="${id}"]`)?.focus();
      close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || zoomOpen(document)) return;
      done();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, id]);

  return (
    <div className={`sticky top-0 ${Z.panel} h-0`} data-overlay={id}>
      {/* the gap above is padding inside the sliding part, so it opens and closes with the panel in one motion (owner
          2026-11-23: the gap vanished first and the panel slid up after it, a visible jump); closed it is inert, like the
          folded accounts strip: its fields leave the Tab order and the screen reader */}
      <div id={id} className={`panel-wrap absolute inset-x-0 top-0 ${open ? 'open' : ''}`} inert={!open}>
        <div>
          {/* the gutters are inside the sliding part, so its halo has room on every side; they let a press through to the
              page under them */}
          <div className="pointer-events-none p-4 lg:p-6">
          {/* a soft halo one gutter wide around the panel (owner 2026-12-03: "a little blurring fade out from our settings
              menu border ... on approx same distance as we have for our spacings"): the page under it blurred and dimmed
              at the border, clear again at the gutter's end (index.css .panel-halo) */}
          <div className="pointer-events-auto relative">
          <span aria-hidden className="panel-halo" />
          {/* the look of the navbar and the tabs panel (owner 2026-11-27): the same background, border and corner, plus a
              shadow that lifts it off the page under it */}
          <section ref={box} style={{ maxHeight: room }} className="relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/15 dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/60">
            {/* ✕ never wraps: it stands on the title's line at the far end. On a phone the tools go under that line, right-aligned;
                on a wider screen they share it (owner 2026-11-24: tools right after the title, endTools right before the ✕) */}
            <div className="panel-head shrink-0 flex-wrap">
              {/* every head is as tall as the Settings one, whose 36 px buttons set the height (owner 2026-12-15: "this is Settings panel header ... why in screener not the same style and size"): the --tb-size min height (index.css) keeps a head with only a title the same */}
              <h2 className="flex min-h-[var(--tb-size)] min-w-0 items-center gap-2 text-sm font-semibold max-sm:flex-1">
                {/* the icon sits in a 28 px box, the width of the checkbox cell of a list row below it (ScreenRow), so they share one centre line (owner 2026-12-15 screenshot) */}
                {icon && <span className="flex w-7 flex-none justify-center" aria-hidden="true">{icon}</span>}
                {title}
              </h2>
              {(tools || endTools) && (
                <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 max-sm:order-last max-sm:w-full sm:ml-2 sm:min-w-0 sm:flex-1">
                  {tools && <div className="mr-auto flex items-center gap-x-4 max-sm:contents">{tools}</div>}
                  {endTools}
                </div>
              )}
              {/* the same corner ✕ as the ⤢ windows (owner 2026-12-14: "ugly spacing ... not fixed as i wanted", follow Zoom): its
                  stroke ends at the head's padding, in line with the chevrons below */}
              <div className="ml-auto flex flex-none items-center pl-1">
                <button type="button" className={CORNER_BUTTON} title={t('Close')} aria-label={t('Close')} onClick={onClose}><CloseIcon /></button>
              </div>
            </div>
            {sub && <div className="shrink-0 border-b border-slate-200 px-[var(--panel-pad-x)] py-3 last:border-b-0 dark:border-slate-700/50" data-panel-sub>{sub}</div>}
            {/* its scrollbar runs in the gutter right of the panel, like the page's and the tables' (owner 2026-12-03: "our
                configuration should be applied to the whole site"), drawn in this layer so the halo does not cover it */}
            {/* a panel with only its head (🔍 with its list folded) draws no empty body */}
            {children != null && <div ref={body} className="scroll-fade scrollbar-hidden min-h-0 overflow-y-auto px-[var(--panel-pad-x)] py-4" data-panel-body>{children}</div>}
            {open && children != null && <GutterScrollbars box={body} frame={box} />}
          </section>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}

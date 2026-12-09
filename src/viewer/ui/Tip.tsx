/// <reference lib="esnext" />
import { useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tipSpot, type TipSpot } from '../app/tip-spot';
import { Z } from './layers';

/** the tooltip's look: the see-through surface of the popups, small text, bold words a step brighter */
export const TIP_CLASS = `how-tip fixed ${Z.tip} flex flex-col gap-1.5 overflow-auto glass rounded-xl border border-slate-200 px-4 py-3 text-xs text-slate-600 shadow-lg dark:border-slate-700 dark:text-slate-300 [&_b]:font-semibold [&_b]:text-slate-800 dark:[&_b]:text-slate-100`;

/**
 * A tooltip over the page at its anchor (owner 2026-12-06: "better to show tooltip on hover, not change a size of the
 * plate"): drawn while it is mounted, on the side of the anchor with more room (app/tip-spot.ts), kept inside the window
 * and following the anchor on a scroll or a resize. It goes into the ⤢ window that holds the anchor, else into the body,
 * so a clipped table head (Positions) or a window never cuts it. The owner of the anchor decides when it shows and wires
 * `id` into the anchor's `aria-describedby`. Used by How it is computed (HowCheck.tsx) and the table filters
 * (TypedHead.tsx FilterInput; review UX4, 2026-12-08: a red filter never said why on a phone, a title does not show there)
 * and the column explanations of the table heads and the columns window (ColumnHelp.tsx, owner 2026-12-09)
 */
export function Tip({ id, anchor, width = 384, children, onPointerEnter, onPointerLeave, passive, ...data }: {
  id: string;
  anchor: HTMLElement | null;
  width?: number;
  children: ReactNode;
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
  /** the pointer passes through it: a tip that must never stand in the way of a click (the table heads, ui/ColumnHelp.tsx) */
  passive?: boolean;
} & { [k: `data-${string}`]: string | boolean | undefined }) {
  const [spot, setSpot] = useState<TipSpot | null>(null);
  const [wide, setWide] = useState(width);
  useLayoutEffect(() => {
    if (!anchor) return undefined;
    let frame = 0;
    const place = () => {
      frame = 0;
      const w = Math.min(width, window.innerWidth - 16);
      setWide(w);
      setSpot(tipSpot({ anchor: anchor.getBoundingClientRect(), width: w, view: { width: window.innerWidth, height: window.innerHeight } }));
    };
    const later = () => { if (!frame) frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(place) : (place(), 0); };
    place();
    window.addEventListener('scroll', later, true);
    window.addEventListener('resize', later);
    return () => {
      if (frame && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      window.removeEventListener('scroll', later, true);
      window.removeEventListener('resize', later);
    };
  }, [anchor, width]);
  if (!anchor || !spot) return null;
  return createPortal(
    <div id={id} role="tooltip" className={passive ? `${TIP_CLASS} pointer-events-none` : TIP_CLASS} style={{ left: spot.left, top: spot.top, bottom: spot.bottom, maxHeight: spot.maxHeight, width: wide }}
      onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave} {...data}>
      {children}
    </div>,
    anchor.closest('[role="dialog"]') ?? document.body,
  );
}

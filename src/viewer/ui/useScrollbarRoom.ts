/// <reference lib="esnext" />
import { useEffect } from 'react';
import { scrollbarRoom } from '../app/scrollbar-room';

// Puts the width of a box's own scrollbar into its `--bar` (app/scrollbar-room.ts), measured again whenever the box
// changes size (a window resize, a zoom, a mouse plugged in); its CSS takes that off the right padding
export function useScrollbarRoom(box: React.RefObject<HTMLElement | null>, on: boolean): void {
  useEffect(() => {
    const el = box.current;
    if (!el || !on) return undefined;
    const measure = (): void => { el.style.setProperty('--bar', `${scrollbarRoom(el.offsetWidth, el.clientWidth)}px`); };
    measure();
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    seen?.observe(el);
    window.addEventListener('resize', measure);
    return () => { seen?.disconnect(); window.removeEventListener('resize', measure); el.style.removeProperty('--bar'); };
  }, [box, on]);
}

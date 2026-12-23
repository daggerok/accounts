/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';

const REST_MS = 300; // the pointer rests on a name this long before its tooltip shows, so a pass over shows nothing

/** when a tooltip of a name shows (ui/ColumnHelp.tsx, ui/CardHead.tsx): after the pointer rests, at once on a call with no
 * wait; Esc and a scroll close it */
export function useRestTip(): { shown: boolean; show: (wait?: number) => void; rest: () => void; hide: () => void } {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (wait = 0) => { clearTimeout(timer.current); if (wait) timer.current = setTimeout(() => setShown(true), wait); else setShown(true); };
  const hide = () => { clearTimeout(timer.current); setShown(false); };
  useEffect(() => {
    if (!shown) return undefined;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', hide, true);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('scroll', hide, true); };
  }, [shown]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { shown, show, rest: () => show(REST_MS), hide };
}

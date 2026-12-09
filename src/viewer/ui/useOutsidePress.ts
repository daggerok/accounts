/// <reference lib="esnext" />
import { useEffect, useRef } from 'react';
import { isOutside } from '../app/outside-press';

/**
 * `onAway` runs for a press outside every box while `active` (a popup is open). `kind` keeps what each popup did before
 * (review RE6): 'pointer' = pointerdown in the capture phase (it sees presses that stop at a child), 'mouse' =
 * mousedown in the bubble phase. The latest `onAway` is used, so a new function each draw does not resubscribe
 */
export function useOutsidePress(boxes: ReadonlyArray<{ current: { contains(n: Node): boolean } | null }>, onAway: (e: Event) => void, active: boolean, kind: 'pointer' | 'mouse' = 'pointer'): void {
  const latest = useRef(onAway);
  latest.current = onAway;
  const held = useRef(boxes);
  held.current = boxes;
  useEffect(() => {
    if (!active) return undefined;
    const type = kind === 'pointer' ? 'pointerdown' : 'mousedown';
    const capture = kind === 'pointer';
    const press = (e: Event) => { if (isOutside(e.target as Node | null, held.current.map((b) => b.current))) latest.current(e); };
    document.addEventListener(type, press, capture);
    return () => document.removeEventListener(type, press, capture);
  }, [active, kind]);
}

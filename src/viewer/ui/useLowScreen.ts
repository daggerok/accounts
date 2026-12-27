/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { LOW_QUERY, nextLow } from '../app/squash';

/** the cursor is in a field an on-screen keyboard comes up for */
const typing = (): boolean => !!document.activeElement?.matches('input:not([type=checkbox], [type=radio], [type=range], [type=button]), textarea, [contenteditable=true]');
/** the keyboard is gone this long after its field lost the cursor, ms */
const KEYBOARD_GONE_MS = 1000;

/** a phone held sideways (app/squash.ts LOW_QUERY), following a turn, never the height an on-screen keyboard takes (nextLow) */
export function useLowScreen(): boolean {
  const [low, setLow] = useState(() => { try { return globalThis.matchMedia?.(LOW_QUERY).matches ?? false; } catch { return false; } });
  // the width when the cursor came into a field: only a turn changes it, the keyboard does not
  const width = useRef(typeof window === 'undefined' ? 0 : window.innerWidth);
  useEffect(() => {
    const mq = globalThis.matchMedia?.(LOW_QUERY);
    if (!mq) return undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const turned = window.innerWidth !== width.current;
      const match = mq.matches;
      setLow((was) => nextLow({ was, match, typing: typing(), turned }));
    };
    const came = () => { width.current = window.innerWidth; };
    // an answer put off while a field had the cursor is asked again once its keyboard is gone
    const left = () => { clearTimeout(timer); timer = setTimeout(read, KEYBOARD_GONE_MS); };
    mq.addEventListener('change', read);
    document.addEventListener('focusin', came);
    document.addEventListener('focusout', left);
    return () => { clearTimeout(timer); mq.removeEventListener('change', read); document.removeEventListener('focusin', came); document.removeEventListener('focusout', left); };
  }, []);
  return low;
}

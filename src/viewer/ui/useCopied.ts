/// <reference lib="esnext" />
import { useCallback, useEffect, useRef, useState } from 'react';

/** puts text on the clipboard: true when it went, false when the browser refused (no permission, no clipboard) */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/**
 * A "copied" mark that lasts `ms` after a successful copy (review RE6): `[copied, copy]`. A second copy within the time
 * starts it again, a refused copy marks nothing, and the timer is cleared when the component goes away
 */
export function useCopied(ms: number): [boolean, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string): Promise<void> => {
    if (!(await copyText(text))) return;
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), ms);
  }, [ms]);
  return [copied, copy];
}

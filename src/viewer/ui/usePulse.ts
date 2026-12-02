/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { PULSE_MS, shouldPulse, type PulseMark } from '../app/pulse';

/** true for PULSE_MS after a new data version changed the card's numbers (app/pulse.ts) */
export function usePulse(mark: PulseMark | undefined): boolean {
  const prev = useRef<PulseMark | null>(null);
  const [on, setOn] = useState(false);
  const key = mark?.key;
  const version = mark?.version;
  useEffect(() => {
    if (key === undefined || version === undefined) return undefined;
    const next = { key, version };
    const glow = shouldPulse(prev.current, next);
    prev.current = next;
    if (!glow) return undefined;
    setOn(false);
    // a frame later, so a glow that is still running starts again
    const start = requestAnimationFrame(() => setOn(true));
    const stop = setTimeout(() => setOn(false), PULSE_MS + 50);
    return () => { cancelAnimationFrame(start); clearTimeout(stop); };
  }, [key, version]);
  return on;
}

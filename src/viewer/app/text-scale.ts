/// <reference lib="esnext" />
import { createStore } from '../../shared/store';

/**
 * The text size of the whole viewer, chosen in ⚙️ Settings with A- and A+ or a slider (owner 2026-12-10, as in the
 * fundamentals app): a few fixed steps, 100% by default. The page is sized in rem, so one number on <html> (`font-size`
 * in %) scales all its text and the boxes around it. Kept in this browser as the factor, under its own prefix
 */
export const SCALE_STEPS: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5];
export const DEFAULT_SCALE = 1;
const SCALE_KEY = 'accounts.textScale';

/** the nearest step to a number */
export const snapScale = (v: number): number =>
  SCALE_STEPS.reduce((best, step) => (Math.abs(step - v) < Math.abs(best - v) - 1e-9 ? step : best), SCALE_STEPS[0]!);
/** one step up or down, stopping at the ends */
export const stepScale = (v: number, dir: 1 | -1): number =>
  SCALE_STEPS[Math.min(SCALE_STEPS.length - 1, Math.max(0, SCALE_STEPS.indexOf(snapScale(v)) + dir))]!;
/** the stored text back to a step: nothing stored or junk = the default */
export function parseScale(raw: string | null | undefined): number {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? snapScale(n) : DEFAULT_SCALE;
}
/** the size on <html>: the root font size in %, every rem follows */
export function applyTextScale(scale: number, root: { style: { fontSize: string } } | undefined = typeof document !== 'undefined' ? document.documentElement : undefined): void {
  if (root) root.style.fontSize = scale === DEFAULT_SCALE ? '' : `${scale * 100}%`;
}

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };
const read = (): number => { try { return parseScale(storage()?.getItem(SCALE_KEY)); } catch { return DEFAULT_SCALE; } };
export const textScale = createStore<number>(read());
export function saveTextScale(v: number, to: Pick<Storage, 'setItem'> | undefined = storage()): void {
  const s = snapScale(v);
  textScale.set(s);
  applyTextScale(s);
  try { to?.setItem(SCALE_KEY, String(s)); } catch { /* private window */ }
}

/// <reference lib="esnext" />
import { MOTION_MS, motionOf } from './number-motion';

/** two changes of one text this close are a stream (a crosshair following the mouse, a live clock), not data arriving: no motion */
const STREAM_MS = 150;
/** where a text never moves: charts, tooltips, fields, anything marked data-no-motion */
const SKIP = 'svg, canvas, input, textarea, select, script, style, [contenteditable], [role="tooltip"], [data-chart], [data-no-motion]';

interface Run { raf: number; last: number; shown: string | null }

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Every number on the page that changes to another number of the same shape counts from the old one to the new one and
 * flashes green (up) or red (down) behind it for a second, wherever it is drawn: React updates a text by setting its
 * node's value, so one observer sees them all (owner 2026-12-18). The first draw, a switch of unit or words, a text in a
 * chart or a field, a stream of fast changes and the reduced-motion setting all show the new text at once. Returns the stop function
 */
export function startNumberMotion(root: Node = document.body): () => void {
  if (typeof MutationObserver !== 'function' || typeof requestAnimationFrame !== 'function') return () => undefined;
  const runs = new WeakMap<Text, Run>();

  const flash = (el: Element, dir: 'up' | 'down') => {
    el.classList.remove('num-up', 'num-down');
    void (el as HTMLElement).offsetWidth; // restart the animation when it is still running
    el.classList.add(dir === 'up' ? 'num-up' : 'num-down');
    el.addEventListener('animationend', () => el.classList.remove('num-up', 'num-down'), { once: true });
  };

  const play = (node: Text, from: string, to: string) => {
    // last starts at minus infinity: performance.now() counts from the page start, so a first change in its first 150 ms is not a stream
    const run = runs.get(node) ?? { raf: 0, last: -Infinity, shown: null };
    runs.set(node, run);
    const now = performance.now();
    const stream = now - run.last < STREAM_MS;
    run.last = now;
    if (run.raf) { cancelAnimationFrame(run.raf); run.raf = 0; }
    const el = node.parentElement;
    const motion = stream || reduced() || !el || el.closest(SKIP) ? null : motionOf(from, to, el.closest('.num') !== null);
    if (!motion || !el) { run.shown = null; return; }
    flash(el, motion.dir);
    const t0 = now;
    const step = () => {
      run.raf = 0;
      if (!node.isConnected) return;
      const p = Math.min(1, (performance.now() - t0) / MOTION_MS);
      run.shown = motion.at(p);
      node.nodeValue = run.shown;
      if (p < 1) run.raf = requestAnimationFrame(step);
    };
    // the old text goes back at once: the page never shows the new number for a frame before it starts counting
    run.shown = from;
    node.nodeValue = from;
    run.raf = requestAnimationFrame(step);
  };

  const observer = new MutationObserver((records) => {
    // the first old value and the last new one of every text in this batch
    const first = new Map<Text, string>();
    for (const r of records) {
      if (r.type !== 'characterData' || r.oldValue === null) continue;
      const node = r.target as Text;
      if (!first.has(node)) first.set(node, r.oldValue);
    }
    first.forEach((old, node) => {
      const now = node.nodeValue ?? '';
      const run = runs.get(node);
      // our own frame landing: the node holds what we wrote last
      if (run && run.shown !== null && now === run.shown) return;
      if (now === old) return;
      play(node, old, now);
    });
  });
  observer.observe(root, { characterData: true, characterDataOldValue: true, subtree: true });
  return () => observer.disconnect();
}

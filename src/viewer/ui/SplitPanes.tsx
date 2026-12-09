/// <reference lib="esnext" />
import { Children, useRef, useState } from 'react';
import { dragSplit, evenSplit } from '../app/split';

// Panes side by side (`across`) or one under another (`down`) with a border between each two that the mouse, a finger or
// the arrow keys move (owner 2026-12-03: "I should be able to change chart middle size to make one wider and another
// thinner"); a double click on a border makes the panes equal again. The rules are app/split.ts; the shares come in and
// go out only when a drag ends, so a drag does not save on every move. While dragging, the panes ignore the pointer: a
// chart is another site's frame and would swallow the moves. Until `ready` (every chart has shown) the borders keep their
// room but are not seen, not reached by Tab nor the mouse, then fade in (owner 2026-12-09: "leave only spinners and then
// everything is ready - fade in each part", index.css .until-ready): no empty boxes are dragged
const STEP = 0.02;

export function SplitPanes({ dir, sizes, onChange, label, ready = true, children }: { dir: 'across' | 'down'; sizes: readonly number[]; onChange: (sizes: number[]) => void; label: string; ready?: boolean; children: React.ReactNode }) {
  const panes = Children.toArray(children);
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<number[] | null>(null);
  const drag = useRef<{ i: number; from: number; room: number; start: number[] } | null>(null);
  const shares = live ?? (sizes.length === panes.length ? sizes.slice() : evenSplit(panes.length));
  const across = dir === 'across';
  const at = (e: React.PointerEvent) => (across ? e.clientX : e.clientY);

  const down = (i: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!el || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = el.getBoundingClientRect();
    // the room the panes share: the box less the borders
    const handles = (panes.length - 1) * e.currentTarget.getBoundingClientRect()[across ? 'width' : 'height'];
    drag.current = { i, from: at(e), room: Math.max(1, (across ? r.width : r.height) - handles), start: shares };
    setLive(shares);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d) setLive(dragSplit(d.start, d.i, (at(e) - d.from) / d.room));
  };
  const up = () => {
    if (!drag.current) return;
    drag.current = null;
    if (live) onChange(live);
    setLive(null);
  };
  const key = (i: number) => (e: React.KeyboardEvent) => {
    const by = e.key === (across ? 'ArrowLeft' : 'ArrowUp') ? -STEP : e.key === (across ? 'ArrowRight' : 'ArrowDown') ? STEP : 0;
    if (!by) return;
    e.preventDefault();
    onChange(dragSplit(shares, i, by));
  };

  return (
    <div ref={box} className={`flex h-full w-full ${across ? 'flex-row' : 'flex-col'}`} data-split={dir}>
      {panes.map((pane, i) => (
        <div key={(pane as { key?: React.Key }).key ?? i} className="contents">
          {i > 0 && (
            <div role="separator" aria-orientation={across ? 'vertical' : 'horizontal'} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(shares[i - 1] * 100)} tabIndex={0}
              onPointerDown={down(i - 1)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key(i - 1)} onDoubleClick={() => onChange(evenSplit(panes.length))}
              className={`until-ready group flex flex-none touch-none items-center justify-center outline-none ${across ? 'w-2 cursor-col-resize' : 'h-2 cursor-row-resize'}`} data-split-handle={i - 1} data-waiting={ready ? undefined : ''}>
              <span className={`rounded-full bg-slate-300 transition-colors group-hover:bg-brand group-keys-focus:bg-brand dark:bg-slate-600 ${across ? 'h-8 w-0.5' : 'h-0.5 w-8'} ${live && drag.current?.i === i - 1 ? '!bg-brand' : ''}`} />
            </div>
          )}
          <div className="min-h-0 min-w-0" style={{ flex: `${shares[i]} 1 0px`, pointerEvents: live ? 'none' : undefined }} data-split-pane={i}>{pane}</div>
        </div>
      ))}
    </div>
  );
}

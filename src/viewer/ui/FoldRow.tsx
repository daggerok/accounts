/// <reference lib="esnext" />
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// The details under a table row (rules/reusable-components.md): they slide down when the row opens and back up when it
// closes, with the motion of every panel (index.css .slide-wrap, still under reduced motion), and are drawn only while
// they show. Their width never counts for the table, so opening one does not move the columns
/** a little longer than the .slide-wrap motion: the closed details are gone after it */
export const FOLD_MS = 400;

export function FoldRow({ id, open, cols, className = '', children }: { id: string; open: boolean; cols: number; className?: string; children: () => React.ReactNode }) {
  const [drawn, setDrawn] = useState(open);
  const [wide, setWide] = useState(open);
  const fold = useRef<HTMLDivElement>(null);
  if (open && !drawn) setDrawn(true);
  // drawn folded first, measured once (the browser then has a height to move from), opened after that
  useLayoutEffect(() => {
    if (open) fold.current?.getBoundingClientRect();
    setWide(open);
  }, [open, drawn]);
  useEffect(() => {
    if (open || !drawn) return undefined;
    const timer = setTimeout(() => setDrawn(false), FOLD_MS);
    return () => clearTimeout(timer);
  }, [open, drawn]);
  if (!drawn) return null;
  return (
    <tr data-fold-row={id} data-open={open ? 'yes' : 'no'} inert={!open}>
      <td colSpan={cols} className="!p-0">
        <div ref={fold} className={`slide-wrap w-0 min-w-full ${wide ? 'open' : ''}`}>
          <div className={`slide-inner ${className}`}>{children()}</div>
        </div>
      </td>
    </tr>
  );
}

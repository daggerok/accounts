/// <reference lib="esnext" />
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ACTIVITY_PAGE, nextPage } from '../app/activity';
import { t } from '../app/i18n';

/**
 * A long table drawn a part at a time (app/activity.ts nextPage): `drawn` rows now, more when the end row `more` comes
 * into view. The search, the order and the totals always cover every row, only the drawing is cut. A new `resetKey`
 * (a new search, order or period) starts from the first part again and scrolls `scroller` to the top
 */
export function useGrowingRows(total: number, resetKey: string, scroller: RefObject<HTMLElement | null>): { drawn: number; more: RefObject<HTMLTableRowElement | null> } {
  const [drawn, setDrawn] = useState(ACTIVITY_PAGE);
  useEffect(() => { setDrawn(ACTIVITY_PAGE); scroller.current?.scrollTo?.({ top: 0 }); }, [resetKey]);
  const more = useRef<HTMLTableRowElement>(null);
  useEffect(() => {
    const el = more.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((seen) => { if (seen.some((e) => e.isIntersecting)) setDrawn((n) => nextPage(n, total)); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [total, drawn < total]);
  return { drawn, more };
}

/** the last row of a growing table: coming into view it asks for the next part */
export function MoreRow({ rowRef, cols, drawn, total }: { rowRef: RefObject<HTMLTableRowElement | null>; cols: number; drawn: number; total: number }) {
  return <tr ref={rowRef} data-more><td colSpan={cols} className="px-2 py-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('{n} of {total} shown, more as you scroll', { n: drawn, total })}</td></tr>;
}

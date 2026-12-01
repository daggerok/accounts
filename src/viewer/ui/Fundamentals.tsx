/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import type { Position } from '../../shared/model';
import { fundamentalsFrame, fundamentalsLater, fundamentalsUrl } from '../app/fundamentals';
import { t } from '../app/i18n';
import { Zoom } from './Zoom';

// The Fundamentals cell of Positions (owner 2026-12-01: just an arrow; an ETF a disabled one until the ETFs hub has a
// ticker page): a stock's arrow opens its Stocks ticker page in a window over Positions, grown out of the arrow like a
// card's ⤢ (app/fundamentals.ts), with a link to the same page in a new tab; the window's frame loads only when opened
export function FundamentalsCell({ p, empty }: { p: Position; empty: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const from = useRef<HTMLButtonElement>(null);
  // the page in this viewer's theme at the moment the window opens
  const frame = fundamentalsFrame(p, open && typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  const page = fundamentalsUrl(p);
  if (!frame || !page) {
    return fundamentalsLater(p)
      ? <span className="cursor-not-allowed text-slate-300 dark:text-slate-600" title={t('No ticker page for ETFs and funds yet')} aria-disabled="true" data-fundamentals="later">↗</span>
      : <>{empty}</>;
  }
  const title = t('Fundamentals of {symbol}', { symbol: p.symbol });
  return (
    <>
      <button ref={from} type="button" className="font-semibold hover:text-[var(--brand)]" title={title} aria-label={title} onClick={() => setOpen(true)} data-fundamentals>↗</button>
      <Zoom open={open} title={title} origin={from} onClose={() => setOpen(false)}
        tools={<a href={page} target="_blank" rel="noreferrer" className="text-sm underline decoration-dotted hover:text-[var(--brand)]">{t('Open in a new tab')} ↗</a>}>
        <iframe src={frame} title={title} className="h-[78vh] w-full rounded-lg border-0 bg-white dark:bg-slate-950" data-fundamentals-frame />
      </Zoom>
    </>
  );
}

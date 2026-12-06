/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import { t } from '../app/i18n';

// Under each card of the Combined Summary (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"): a ✓ line, a check the page itself does on its numbers (the parts add up to the cent), and "How it is
// computed", the formula with the card's own numbers, folded

// the mark of a line and its text stand in two columns, the same in the ✓ line and in "How it is computed", so both texts
// start at one edge (owner 2026-12-06: "spacings inconsistent")
const LINE = 'flex items-baseline gap-1.5';
const MARK = 'w-3.5 flex-none'; // the ✓ starts at the left edge of the column, where the ring of the ? starts

/**
 * A check of the card's numbers: ✓ in the colour of the theme when it holds (owner 2026-12-06: "lets use color of the
 * color theme instead" of the green of a gain, which read as one more amount), ✗ and red when it does not
 */
export function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p className={`${LINE} text-xs ${ok ? '' : 'loss'}`} style={ok ? { color: 'var(--brand)' } : undefined} data-check={ok ? 'ok' : 'fail'}>
      <span aria-hidden className={MARK}>{ok ? '✓' : '✗'}</span><span><span className="sr-only">{ok ? t('Check passed:') : t('Check failed:')} </span>{text}</span>
    </p>
  );
}

/** how a card's numbers are worked out, folded under it: a ? in a ring instead of the arrow (owner 2026-12-06) */
export function How({ children }: { children: ReactNode }) {
  return (
    <details className="group text-xs text-slate-500 dark:text-slate-400" data-how>
      <summary className={`${LINE} cursor-pointer select-none list-none hover:text-slate-700 dark:hover:text-slate-200 [&::-webkit-details-marker]:hidden`}>
        <span aria-hidden className={`${MARK} self-center`} data-how-mark><span className="grid size-3.5 place-items-center rounded-full border border-current text-[0.5625rem] font-semibold leading-none group-open:border-[var(--brand)] group-open:text-[var(--brand)]">?</span></span>
        <span>{t('How it is computed')}</span>
      </summary>
      <div className="mt-2 flex flex-col gap-1.5 pl-5 [&_b]:font-semibold [&_b]:text-slate-700 dark:[&_b]:text-slate-200">{children}</div>
    </details>
  );
}

/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import { t } from '../app/i18n';

// Under each card of the Combined Summary (the scope tree plan, owner 2026-12-03: "mathematically everything should be
// correct"): a ✓ line, a check the page itself does on its numbers (the parts add up to the cent), and "How it is
// computed", the formula with the card's own numbers, folded

/**
 * A check of the card's numbers: ✓ in the colour of the theme when it holds (owner 2026-12-06: "lets use color of the
 * color theme instead" of the green of a gain, which read as one more amount), ✗ and red when it does not
 */
export function CheckLine({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p className={`text-xs ${ok ? '' : 'loss'}`} style={ok ? { color: 'var(--brand)' } : undefined} data-check={ok ? 'ok' : 'fail'}>
      <span aria-hidden>{ok ? '✓' : '✗'}</span> <span className="sr-only">{ok ? t('Check passed:') : t('Check failed:')}</span>{text}
    </p>
  );
}

/** how a card's numbers are worked out, folded under it */
export function How({ children }: { children: ReactNode }) {
  return (
    <details className="text-xs text-slate-500 dark:text-slate-400" data-how>
      <summary className="cursor-pointer select-none hover:text-slate-700 dark:hover:text-slate-200">{t('How it is computed')}</summary>
      <div className="mt-2 flex flex-col gap-1.5 [&_b]:font-semibold [&_b]:text-slate-700 dark:[&_b]:text-slate-200">{children}</div>
    </details>
  );
}

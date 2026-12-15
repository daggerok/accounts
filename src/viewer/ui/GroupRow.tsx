import { t } from '../app/i18n';

/**
 * A header line of the Activity table: a group (Pending, Paid) or a day under Paid, with its count and its dollars.
 * One full-width cell, the text sticks to the left edge of the box so it stays in view on a phone that scrolls sideways
 */
export function GroupRow({ cols, label, count, usd, tone, fresh }: { cols: number; label: string; count: number; usd: string; tone: 'pending' | 'paid' | 'day'; fresh?: boolean }) {
  const head = tone === 'day' ? 'bg-slate-50 text-muted dark:bg-slate-900/40' : 'bg-slate-100 font-semibold uppercase tracking-wide dark:bg-slate-800/60';
  const name = tone === 'paid' ? 'text-[var(--brand)]' : 'text-muted';
  return (
    <tr className={head} data-group={tone}>
      <td colSpan={cols} className="px-2 py-1 text-xs">
        <span className="sticky left-2 inline-flex w-[min(100%,calc(100vw-3rem))] items-baseline justify-between gap-3">
          <span className={tone === 'day' ? (fresh ? 'font-semibold text-[var(--brand)]' : '') : name}>{label}</span>
          <span><span className="text-muted">{t('{n} payments', { n: count })}</span> <span className="num font-semibold normal-case">{usd}</span></span>
        </span>
      </td>
    </tr>
  );
}

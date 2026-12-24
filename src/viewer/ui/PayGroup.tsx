/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import { pct, usd } from '../app/format';
import { t } from '../app/i18n';

// The lines of the ADP Workforce pay card (ui/PayTaxes.tsx): PayLine one line, PayGroup a heading with its total over its
// lines (Retirement and Benefits next to each other)

export const PAY_ROW = 'flex items-baseline justify-between gap-3 py-1.5';
export const PAY_LIST = 'flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800';

/** one line: the name on the left (it wraps), the dollars on the right (they never do); `sub`: a part of the line above it; `share`: percent of the line above it (`shareHint` says of what), null: a dash; `approx`: an estimate */
export function PayLine({ name, hint, amount, sub, strong, line, share, shareHint, approx }: { name: string; hint: string; amount: number | null; sub?: boolean; strong?: boolean; line: string; share?: number | null; shareHint?: string; approx?: boolean }) {
  return (
    <div className={`${PAY_ROW} ${sub ? 'pl-4 text-xs' : ''} ${strong ? 'font-semibold' : ''}`} title={hint} data-pay-line={line}>
      <span className="min-w-0 break-words">{name}{approx && <span className="text-muted"> {t('estimate')}</span>}</span>
      <span className="flex items-baseline gap-3 whitespace-nowrap">
        {share !== undefined && <span className="num whitespace-nowrap text-muted" title={shareHint} data-pay-share>{pct(share)}</span>}
        <span className="num whitespace-nowrap">{approx ? '≈ ' : ''}{usd(amount)}</span>
      </span>
    </div>
  );
}

/** a group of deductions: its name with the total, its lines under it */
export function PayGroup({ id, name, hint, total, children }: { id: string; name: string; hint: string; total: number | null; children: ReactNode }) {
  return (
    <div className={`${PAY_LIST} min-w-0`} data-pay-group={id}>
      <PayLine line={id} name={name} hint={hint} amount={total} strong />
      {children}
    </div>
  );
}

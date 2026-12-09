/// <reference lib="esnext" />
import type { ReactNode, RefObject } from 'react';
import { yieldNote, type Upcoming } from '../app/dividends';
import type { PaidRow } from '../app/paid-dividends';
import type { UpcomingPart } from '../app/upcoming-tax';
import { t } from '../app/i18n';
import { TaxSplit } from './TaxSplit';
import { siteDate, usd } from '../app/format';

/**
 * The Past side of the dividends card (owner 2026-12-02), on the card (`n` rows that fit, `box` measures them) and in
 * its ⤢ view (every row): a row a ticker with the money, "paid" or what is still to come of it, then the Total with
 * its line by tax (app/paid-dividends.ts)
 */
export function PastDividends({ rows, tax, n = rows.length, box, taxTag, since }: { rows: PaidRow[]; tax: ReadonlyArray<{ part: UpcomingPart; usd: number }>; n?: number; box?: RefObject<HTMLDivElement | null>; taxTag: (p: Upcoming) => ReactNode; since: string }) {
  if (!rows.length) return <p className="text-sm text-slate-500 dark:text-slate-400" data-past-empty>{t('No dividends since {date}', { date: siteDate(since) })}</p>;
  const total = Math.round(rows.reduce((x, r) => x + (r.u.payout ?? 0), 0) * 100) / 100;
  const due = Math.round(rows.reduce((x, r) => x + r.due, 0) * 100) / 100;
  return (
    <div ref={box} className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800" data-past-dividends>
      {rows.slice(0, n).map(({ u, due: left }) => (
        <div key={u.symbol} className="flex items-center justify-between gap-3 py-1.5 text-sm" data-fit-row>
          <div className="min-w-0">
            <div><span className="font-semibold">{u.symbol || t('Interest')}</span>{yieldNote(u) && <span className="num ml-2 text-xs text-slate-500 dark:text-slate-400" title={t('Yield a year / payments a year')}>{yieldNote(u)}</span>}{u.symbol && taxTag(u)}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('ex date: {ex} pay date: {pay}', { ex: siteDate(u.exDate), pay: siteDate(u.payDate) })}</div>
          </div>
          <div className="text-right">
            <div className="num font-medium">{usd(u.payout)}</div>
            <div className="num text-xs text-slate-500 dark:text-slate-400" title={left ? t('The ex date has passed, the money comes on the pay date: the dividend at today\'s shares') : t('Paid, from the transactions history')}>{left ? t('{usd} to come', { usd: usd(left) }) : t('paid')}</div>
          </div>
        </div>
      ))}
      <div className="py-1.5 text-sm" data-dividends-total>
        <div className="flex items-center justify-between gap-3">
          <div><span className="font-semibold">{t('Total')}</span> <span className="text-xs text-slate-500 dark:text-slate-400">{t('{n} payouts', { n: rows.reduce((x, r) => x + r.payments, 0) })}{due ? ` · ${t('{usd} to come', { usd: usd(due) })}` : ''}</span></div>
          <div className="num font-semibold">{usd(total)}</div>
        </div>
        <TaxSplit parts={tax} />
      </div>
    </div>
  );
}

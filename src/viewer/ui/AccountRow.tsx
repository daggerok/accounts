import type { ReactNode } from 'react';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import { GainLoss } from './GainLoss';

type Num = number | undefined | null;

// One line of the Summary Accounts card, an account or the total of the shown ones (owner 2026-12-08, after Fidelity
// desktop's My Trading): the name, the value, then Day G/L and Total G/L each in $ and %, both at once whatever the order.
// `side`: the beta cell of an account; the total keeps an empty cell of the same width, so the amounts stay in one column
export function AccountRow({ name, sub, balance, todayGl, todayGlPct, totalGl, totalGlPct, side, total }: {
  name: ReactNode; sub: ReactNode; balance: Num; todayGl: Num; todayGlPct: Num; totalGl: Num; totalGlPct: Num; side?: ReactNode; total?: boolean;
}) {
  const label = 'mr-1.5 text-slate-500 dark:text-slate-400';
  // a grid that follows the card's width, not the screen's (two Summary columns make a narrow card on a wide screen): from
  // 28rem the name and the beta stand beside the value with its two gain lines; narrower, the gain lines go under the
  // name and the value, so the name keeps its room (a 375 px phone squeezed it into overlapping words)
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-x-3 py-2 text-sm ${total ? 'font-semibold' : ''}`} data-account-row={total ? 'total' : 'account'}>
      <div className="col-start-1 row-start-1 min-w-0 @md:row-span-2"><div className={total ? '' : 'font-medium'}>{name}</div><div className="text-xs font-normal text-slate-500 dark:text-slate-400">{sub}</div></div>
      <div className="num col-start-2 row-start-1 text-right @md:self-end">{usd(balance)}</div>
      <div className="col-span-2 col-start-1 row-start-2 justify-self-end text-right text-xs whitespace-nowrap @md:col-span-1 @md:col-start-2 @md:self-start">
        <div title={t("Today's gain/loss")} data-gl="day"><span className={label}>{t('Day G/L')}</span><GainLoss usd={todayGl} pct={todayGlPct} /></div>
        <div title={t('Total gain/loss')} data-gl="total"><span className={label}>{t('Total G/L')}</span><GainLoss usd={totalGl} pct={totalGlPct} /></div>
      </div>
      <div className="col-start-3 row-span-2 row-start-1 text-right" data-beta-cell>{side}</div>
    </div>
  );
}

import type { UpcomingEarnings } from '../app/dividends';
import { dayNumber } from '../../shared/dates';
import { t } from '../app/i18n';
import { siteDate } from '../app/format';
import { TickerButton } from './TickerButton';

// the Upcoming card's Earnings kind: one line per held symbol, the report date on the right with the days left
// `n` rows fit the card (useFitRows), the zoomed view shows all; `box` measures the rows
export function EarningsRows({ rows, today, n, box }: { rows: UpcomingEarnings[]; today: string; n?: number; box?: React.Ref<HTMLDivElement> }) {
  return (
    <div ref={box} className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800" data-earnings>
      {(n === undefined ? rows : rows.slice(0, n)).map((p) => {
        const days = dayNumber(p.earningsOn) - dayNumber(today);
        return (
          <div key={p.symbol} className="flex items-center justify-between gap-3 py-1.5 text-sm" data-fit-row>
            <div className="min-w-0"><span className="font-semibold"><TickerButton symbol={p.symbol} p={p} /></span><span className="ml-2 truncate text-xs text-muted">{p.description}</span></div>
            <div className="text-right"><span className="num font-medium">{siteDate(p.earningsOn)}</span><span className="num ml-2 text-xs text-muted">{days === 0 ? t('today') : t('in {n} d', { n: days })}</span></div>
          </div>
        );
      })}
    </div>
  );
}

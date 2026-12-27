/// <reference lib="esnext" />
import type { ExDate } from '../app/dividend-calendar';
import { siteDate, usd } from '../app/format';
import { t } from '../app/i18n';
import { CALENDAR_LIST, CalendarRow } from './CalendarRow';

/** ex dates as a list: the List view's ones no payment of the month carries (so a month with ex dates alone still shows
 * them), and the ones of the day tapped on a phone (`dated={false}`: the day is named above) */
export function ExList({ rows, dated = true }: { rows: ExDate[]; dated?: boolean }) {
  return (
    <div data-cal-ex-list>
      <h3 className="text-sm font-semibold">{t('Ex-dates')}</h3>
      <ul className={CALENDAR_LIST}>
        {rows.map((e) => (
          <CalendarRow key={`${e.symbol}${e.date}`} symbol={e.symbol} description={e.description} lead={dated && <span className="num mr-2">{e.date}</span>} data-ex={e.symbol}>
            {e.payout !== undefined && <div className="num font-medium">{usd(e.payout)}</div>}{e.payDate && <div className="text-xs text-muted">{t('pay date {date}', { date: siteDate(e.payDate) })}</div>}
          </CalendarRow>
        ))}
      </ul>
    </div>
  );
}

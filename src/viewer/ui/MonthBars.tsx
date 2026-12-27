/// <reference lib="esnext" />
import { lang } from '../app/i18n';
import { usd } from '../app/format';
import { useStore } from './useStore';

// Vertical bars, one per month (rules/reusable-components.md): the future payments and the dividends received draw them.
// A bar's height is its share of the tallest; a month with nothing is a hairline; the title and the column tell the dollars
// three letters without a dot: the Russian short names run to five letters ("февр.", "сент.") and ran into each other on a phone
export const monthName = (month: string, l: string): string => new Intl.DateTimeFormat(l, { month: 'short', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`)).slice(0, 3);

/** `parts`: the bar split into stacked segments from the bottom (the Dividend calendar: received, declared, estimated), their dollars add up to `usd` */
export interface MonthBar { month: string; usd: number; parts?: ReadonlyArray<{ key: string; usd: number; className: string }> }

export function MonthBars({ bars, name }: { bars: ReadonlyArray<MonthBar>; name: string }) {
  const l = useStore(lang);
  const top = bars.reduce((m, b) => Math.max(m, b.usd), 0);
  return (
    <div className="flex h-40 items-end gap-1" data-month-bars={name}>
      {bars.map((b) => (
        <div key={b.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${monthName(b.month, l)} ${b.month.slice(0, 4)}: ${usd(b.usd)}`} data-month={b.month}>
          <span className="num text-[0.65rem] text-muted">{b.usd > 0 ? Math.round(b.usd) : ''}</span>
          <div className={`flex w-full flex-col-reverse overflow-hidden rounded-t ${b.parts ? '' : 'bg-brand'}`} style={{ height: `${top > 0 ? Math.max(b.usd > 0 ? 3 : 1, (b.usd / top) * 100) : 1}%`, maxHeight: '75%' }}>
            {b.parts?.filter((x) => x.usd > 0).map((x) => <div key={x.key} className={x.className} style={{ height: `${(x.usd / b.usd) * 100}%` }} data-part={x.key} />)}
          </div>
          <span className="text-[0.65rem] text-muted">{monthName(b.month, l)}</span>
        </div>
      ))}
    </div>
  );
}

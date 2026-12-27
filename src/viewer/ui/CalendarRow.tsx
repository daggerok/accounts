/// <reference lib="esnext" />
import { TickerButton } from './TickerButton';

// One line of a list of the Dividend calendar (rules/reusable-components.md): the ex dates and the payments of a day.
// `lead` stands before the ticker (the ex date of a month's list), `children` at the right
export function CalendarRow({ symbol, description, lead, children, ...data }: { symbol: string; description: string; lead?: React.ReactNode; children: React.ReactNode; 'data-ex'?: string; 'data-pay'?: string; 'data-status'?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-1.5" {...data}>
      <div className="min-w-0"><div>{lead}<span className="font-semibold"><TickerButton symbol={symbol} /></span></div><div className="truncate text-xs text-muted">{description}</div></div>
      <div className="flex-none text-right">{children}</div>
    </li>
  );
}
export const CALENDAR_LIST = 'flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800';

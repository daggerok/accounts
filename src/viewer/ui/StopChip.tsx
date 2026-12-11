/// <reference lib="esnext" />
import type { CriteriaStop, Locale } from '../../shared/criteria';

/**
 * A hard stop as a chip (plan buy-scorecards 2.4): red for an active stop, amber once the owner switched it off (phase A3). The
 * icon and the title of the stop come from the file; the tooltip is the title again, the one-line reason of the plan arrives with
 * the candidates mode. Also the red flags and stops cells of Positions
 */
export function StopChip({ stop, locale, off = false }: { stop: CriteriaStop; locale: Locale; off?: boolean }) {
  const title = stop.title[locale];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 text-[0.7rem] font-medium leading-5 ${off ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500 dark:bg-amber-950 dark:text-amber-200' : 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-500 dark:bg-rose-950 dark:text-rose-200'}`}
      title={title} data-stop={stop.id}>
      <span aria-hidden>{stop.icon}</span>{title}
    </span>
  );
}

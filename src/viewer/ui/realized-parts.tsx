/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { REALIZED_PERIODS, periodOff, type RealizedPeriod, type RealizedView } from '../app/realized-view';
import { Pills } from './Pills';

// The parts the Realized gains card of Taxes and the Closed page share (rules/reusable-components.md): the Today | Month |
// Year choice and what is said when a period has nothing to show. Each user keeps its own saved choice and passes it in

// the script that reads the closed positions (userscript 0.1.150)
export const SCRIPT_WITH_REALIZED = '0.1.150';
export const PERIOD_WORDS = (p: RealizedPeriod): string => (p === 'year' ? t('Year') : p === 'month' ? t('Month') : t('Today'));

/** Year | Month | Today; Month and Today are off outside the current year */
export function RealizedPeriodPills({ value, year, today, onChange }: { value: RealizedPeriod; year: string; today: string; onChange: (p: RealizedPeriod) => void }) {
  return (
    <Pills items={REALIZED_PERIODS} value={value} label={t('Period')} labelOf={PERIOD_WORDS}
      disabledOf={(p) => (periodOff(p, year, today) ? t('Only for the current year') : null)} onChange={onChange} />
  );
}

/** the line a view with no rows says (null while it has rows) */
export function realizedEmpty(view: RealizedView, year: string): string | null {
  return view.state === 'no-store' ? t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_REALIZED })
    : view.state === 'not-read' ? t('Closed positions of {year} are not read yet: open Fidelity Positions once', { year })
      : view.state === 'empty' ? (view.period === 'month' ? t('Nothing sold this month') : view.period === 'today' ? t('Nothing sold today') : t('No closed positions in {year}', { year }))
        : null;
}

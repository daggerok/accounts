/// <reference lib="esnext" />
import { MAP_PERIODS, type MapPeriod } from '../app/growth-map';
import { t } from '../app/i18n';
import { Pills } from './Pills';

// The periods of Holdings performance (owner 2026-12-22) on the head line between the title and Map | List: one line that
// scrolls sideways when there is no room; on a phone and in the narrow half-width card (lg) it takes the line
// under them. The tooltip of a pill says its days and the other names of the same span (5D, 4W, 1Q, 2Q, 3Q)
const nameOf = (p: MapPeriod): string => (p === 'today' ? t('Today') : p === 'ytd' ? t('YTD') : p === 'all' ? t('All') : p.toUpperCase());
const TITLES = (): Record<MapPeriod, string> => ({
  today: t('The change of the day'),
  '2d': t('2 trading days: today and the one before'),
  '3d': t('3 trading days: today and the two before'),
  '1w': t('1 week by the calendar, the same as 5 trading days (5D)'),
  '2w': t('2 weeks by the calendar'),
  '3w': t('3 weeks by the calendar'),
  '1m': t('1 month by the calendar, about 4 weeks (4W)'),
  '2m': t('2 months by the calendar'),
  '3m': t('3 months by the calendar, a quarter (1Q)'),
  '4m': t('4 months by the calendar'),
  '6m': t('6 months by the calendar, two quarters (2Q)'),
  '9m': t('9 months by the calendar, three quarters (3Q)'),
  ytd: t('Since January 1'),
  '1y': t('1 year by the calendar'),
  '2y': t('2 years by the calendar'),
  '3y': t('3 years by the calendar'),
  '5y': t('5 years by the calendar'),
  all: t('Since the first buy of the shares you hold now'),
});

export function MapPeriods({ value, onChange }: { value: MapPeriod; onChange: (p: MapPeriod) => void }) {
  const titles = TITLES();
  return <Pills dense edges wide items={MAP_PERIODS} value={value} label={t('Period')} labelOf={nameOf} titleOf={(p) => titles[p]} onChange={onChange} className="flex-1 basis-48 max-sm:order-last max-sm:basis-full lg:max-xl:order-last lg:max-xl:basis-full" />;
}

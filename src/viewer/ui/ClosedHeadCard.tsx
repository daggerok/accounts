import { t } from '../app/i18n';
import type { RealizedPeriod } from '../app/realized-view';
import { Card } from './Card';
import { Pills } from './Pills';
import { RealizedPeriodPills } from './realized-parts';

// The head card of Closed (owner 2026-12-19, like PositionsHeadCard): the title, how many positions the period closed, and
// on the right the period choice Today | Month | Year and, only when the store holds more than one year, the year. It only
// draws: Card and .card give the padding, the height and the sizes
export function ClosedHeadCard({ count, period, year, years, today, onPeriod, onYear }: {
  count: number; period: RealizedPeriod; year: string; years: readonly string[]; today: string;
  onPeriod: (p: RealizedPeriod) => void; onYear: (y: string) => void;
}) {
  return (
    <Card id="closed-head" title={t('Closed')}
      lead={<span className="text-sm text-muted" data-closed-count>{t('Positions: {n}', { n: count })}</span>}
      tools={<>
        <RealizedPeriodPills value={period} year={year} today={today} onChange={onPeriod} />
        {years.length > 1 && <Pills items={years} value={year} label={t('Year')} labelOf={(y) => y} onChange={onYear} />}
      </>}>
      {null}
    </Card>
  );
}

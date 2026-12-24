/// <reference lib="esnext" />
import { periodLabel } from '../../shared/history';
import { siteDate } from '../app/format';
import { t } from '../app/i18n';
import { setPrefs } from '../app/prefs';
import { scaleCovered, scaleOrder, scaleRange, shownScale, type ScalePeriod } from '../app/tax-periods';
import { animate } from './animate';
import { Pills } from './Pills';

// The period rows (rules/reusable-components.md): PeriodRow is the one dense row that scrolls sideways, of the balance
// chart and of the Taxes cards; TaxScale the 16 periods of a Taxes card; TaxYearPills the tax year of the cards that have
// no shorter period

/** one line of periods, what does not fit scrolls sideways with ‹ › */
export function PeriodRow<P extends string>({ items, value, onChange, labelOf, titleOf, disabledOf, storeKey, className }: { items: readonly P[]; value: P; onChange: (p: P) => void; labelOf: (p: P) => string; titleOf?: (p: P) => string; disabledOf?: (p: P) => string | null; storeKey?: string; className?: string }) {
  return <Pills items={items} value={value} label={t('Period')} labelOf={labelOf} dense edges onChange={onChange} titleOf={titleOf} disabledOf={disabledOf} storeKey={storeKey} className={className} />;
}

const scaleLabel = (p: ScalePeriod): string => (p === 'All' ? t('All') : p === '1M' ? '4W/1M' : p === '1Q' ? '3M/1Q' : periodLabel(p));

/** the days of a period in words */
export const rangeWords = (from: string, to: string): string => (from ? t('{from} to {to}', { from: siteDate(from), to: siteDate(to) }) : t('Everything read'));

/**
 * the periods of a Taxes card on its title's line, at the right end like the year pill of the cards beside it (owner
 * 2026-12-24: "position like here"): at most the width left after the title, what does not fit scrolls; the place itself is
 * index.css .period-scale. `first`: the day its data starts, a year period before it is off
 */
export function TaxScale({ value, first, year, today, onChange }: { value: ScalePeriod; first: string | null; year: string; today: string; onChange: (p: ScalePeriod) => void }) {
  const range = (p: ScalePeriod) => scaleRange(p, year, today);
  const off = (p: ScalePeriod): string | null => {
    if (scaleCovered(p, first, year, today)) return null;
    const need = siteDate(range(p).from);
    return first === null ? t('Needs data from {need}, not read yet', { need }) : t('Needs data from {need}, read from {first}', { need, first: siteDate(first) });
  };
  return (
    <PeriodRow items={scaleOrder(year, today)} value={shownScale(value, first, year, today)} onChange={(p) => animate(() => onChange(p))}
      labelOf={scaleLabel} titleOf={(p) => rangeWords(range(p).from, range(p).to)} disabledOf={off} className="period-scale" />
  );
}

/** the tax year, one choice for the whole page; drawn with one year too, so every card shows what it counts */
export function TaxYearPills({ years, year }: { years: readonly string[]; year: string }) {
  if (!years.length) return null;
  return <Pills items={years} value={year} label={t('Tax year')} labelOf={(y) => y} titleOf={() => t('Counted for the whole tax year: tax brackets have no weeks or months')} onChange={(y) => animate(() => setPrefs({ taxYear: y }))} />;
}

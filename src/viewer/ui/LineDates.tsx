/// <reference lib="esnext" />
import type { DayRange } from '../app/growth';
import { siteDate } from '../app/format';
import { t } from '../app/i18n';
import { DateRangeForm } from './DateRangeForm';
import { DropMenu } from './DropMenu';

// The typed dates of a line chart (owner 2026-12-22: "a custom date range", then "its awful ui ux when i click on Dates": the
// fields pushed the card and the page down): a dropdown like the Timeframe of Closed, right after the period pills of the
// Value and Performance cards. The pill always says Dates, so choosing days moves nothing; the days drawn are its tooltip
// and stand under the chart. `on`: the chart shows typed dates. `shown`: the days drawn, `within`: the days of the history
export function LineDates({ name, on, shown, within, onRange }: { name: string; on: boolean; shown: DayRange; within: DayRange; onRange: (from: string, to: string) => void }) {
  return (
    <DropMenu words={t('Dates')} on={on} kind="dialog" width="w-64" title={t('Dates')} data-line-dates={name} button={{ 'data-dates-button': true }} panel={{ 'data-dates-panel': true }}
      hint={on ? t('{from} to {to}', { from: siteDate(shown.from), to: siteDate(shown.to) }) : t('Choose the first and the last day of the chart')}>
      {(close) => <DateRangeForm from={shown.from < within.from ? within.from : shown.from} to={shown.to} within={within} mark="dates" onDone={(from, to) => { onRange(from, to); close(); }} />}
    </DropMenu>
  );
}

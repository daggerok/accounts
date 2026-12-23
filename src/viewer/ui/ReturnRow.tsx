/// <reference lib="esnext" />
import { signedPct, tone } from '../app/format';
import { t } from '../app/i18n';
import { YEAR_DAYS, YEAR_SLACK, perYear } from '../app/xirr';
import { DivStat } from './DivStat';

// A return of the portfolio beside the index and the difference of the two (rules/reusable-components.md): the TWR and the
// XIRR cards of Metrics. No index number: only the portfolio's, in the middle. `days`: of a return over the whole span; past
// a year each number also says what it is per year. Three equal columns: the first stat to the
// left, the second in the middle, the third to the right, a single one in the middle (owner 2026-12-23: "1st item to the
// left, 3rd item to the right and 2nd in a middle on each card"), the rows of the three shared (subgrid), so a label that
// wraps never drops one number below the others
export function ReturnRow({ name, label, value, indexName, indexLabel, index, diffName, days = 0 }: { name: string; label: string; value: number; indexName: string; indexLabel: string; index: number | null; diffName: string; days?: number }) {
  const yearly = days > YEAR_DAYS + YEAR_SLACK;
  const stat = (id: string, text: string, v: number) => <DivStat name={id} className="row-span-3 grid min-w-0 grid-rows-subgrid [&>:first-child]:self-end" label={text} value={<span className={tone(v)}>{signedPct(v)}</span>} sub={yearly && id !== diffName ? t('{pct} a year', { pct: signedPct(perYear(v, days)) }) : undefined} />;
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-0 text-center sm:gap-x-4 max-sm:[&_.num]:text-lg [&>:only-child]:col-start-2 [&>:first-child:not(:only-child)]:text-left [&>:nth-child(3)]:text-right" data-return-row={name}>
      {stat(name, label, value)}
      {index !== null && stat(indexName, indexLabel, index)}
      {index !== null && stat(diffName, t('Difference'), value - index)}
    </div>
  );
}

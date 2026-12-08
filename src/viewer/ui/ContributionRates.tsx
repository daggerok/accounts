/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { AdpTxn } from '../../shared/adp/mykplan';
import { contributionRates, rateTotal, type RatePart, type YearRates } from '../app/contribution-rates';
import { sourceTone, type AdpSourceChip } from '../app/adp-sources';
import { workforce } from '../app/data';
import { t } from '../app/i18n';
import { TONE_CLASS } from './taxTone';
import { pct, siteDate, usd } from '../app/format';
import { useStore } from './useStore';

// The 401k contribution rates under the Contributions card's sums (owner 2026-12-05, option b): Roth, Pre-tax, Employer
// and their Total as a share of the gross wages YTD, the current year and the year before when read. The rules are in
// app/contribution-rates.ts, this file only draws. No ADP Workforce pay data: nothing is drawn (the card keeps its
// controls); the money sources hidden in the navbar leave the line like the sums above it
const PARTS: readonly RatePart[] = ['roth', 'pretax', 'employer'];
const PCT_OF: Record<RatePart, 'rothPct' | 'pretaxPct' | 'employerPct'> = { roth: 'rothPct', pretax: 'pretaxPct', employer: 'employerPct' };

export function ContributionRates({ rows, hidden, today }: { rows: readonly AdpTxn[]; hidden: readonly AdpSourceChip[]; today: string }) {
  const wf = useStore(workforce);
  const rates = useMemo(() => contributionRates(wf, rows, today), [wf, rows, today]);
  const parts = PARTS.filter((p) => hidden.indexOf(p) < 0);
  if (!rates.length || !parts.length) return null;
  const name: Record<RatePart, string> = { roth: t('Roth'), pretax: t('Pre-tax'), employer: t('Employer') };
  const hint = t('The share of your gross pay that went into the 401k this year so far. Roth and Pre-tax: the year-to-date amounts of the newest ADP pay statement divided by its gross wages; Employer: the employer contributions of the mykplan history in that year up to the same pay date, divided by the same wages. A rate you changed during the year shows as the year\'s average');
  // the sources as rows and the years as columns, like the sums above it: a column a year stays narrow enough for a phone
  // in both languages (the years as rows ran past a 308 px card in Russian)
  const lines: Array<{ k: RatePart | 'total'; name: string; pct: (r: YearRates) => number; dollars: (r: YearRates) => number }> = [
    ...parts.map((p) => ({ k: p, name: name[p], pct: (r: YearRates) => r[PCT_OF[p]], dollars: (r: YearRates) => r[p] })),
    { k: 'total', name: t('Total'), pct: (r: YearRates) => rateTotal(r, parts).pct, dollars: (r: YearRates) => rateTotal(r, parts).dollars },
  ];
  const of = (r: YearRates, dollars: number) => t('{amount} of {wages} gross wages, YTD to {date}', { amount: usd(dollars), wages: usd(r.wages), date: siteDate(r.payDate) });
  return (
    <div className="mt-3" data-adp-rates>
      <div className="w-fit cursor-help text-xs text-slate-500 dark:text-slate-400" title={hint}>{t('Rate of pay, year to date')}</div>
      <table className="w-full whitespace-nowrap text-xs">
        <thead><tr className="text-slate-500 dark:text-slate-400">
          <th className="text-left font-normal" />
          {rates.map((r) => <th key={r.year} className="pl-2 text-right font-normal" title={hint}>{t('to {date}', { date: siteDate(r.payDate) })}</th>)}
        </tr></thead>
        <tbody className="[&_td]:py-0.5">
          {lines.map((l) => (
            <tr key={l.k} className={l.k === 'total' ? 'font-semibold' : ''} data-adp-rate={l.k}>
              <td className={l.k === 'total' ? '' : TONE_CLASS[sourceTone(l.k)]}>{l.name}</td>
              {rates.map((r) => <td key={r.year} className="num pl-2 text-right" title={of(r, l.dollars(r))}>{pct(l.pct(r))}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {/* ADP's Roth and the mykplan history's Roth to the same pay date more than $1 apart: said, never hidden */}
      {parts.indexOf('roth') >= 0 && rates.filter((r) => r.rothDiffers).map((r) => (
        <div key={r.year} className="mt-1 text-xs whitespace-normal text-[var(--warn)]" title={t('The Roth rate comes from the ADP pay statement; the mykplan history may lag a few days behind a paycheck or not be read that far yet')} data-adp-rate-check={r.year}>
          {t('Roth to {date}: ADP pay statement {adp}, mykplan history {journal}', { date: siteDate(r.payDate), adp: usd(r.roth), journal: usd(r.journalRoth) })}
        </div>
      ))}
    </div>
  );
}

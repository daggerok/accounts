/// <reference lib="esnext" />
import { memo, useMemo } from 'react';
import { workforce } from '../app/data';
import { t } from '../app/i18n';
import { payView, payYears, type PayKey } from '../app/pay-taxes';
import { prefs, setPrefs } from '../app/prefs';
import { shownYear } from '../app/taxes-page';
import { animate } from './animate';
import { Card } from './Card';
import { Empty } from './Empty';
import { siteDate, usd } from './format';
import { Pills } from './Pills';
import { useStore } from './useStore';

// The ADP Workforce pay on the Taxes page (the scope tree plan: "All -> ADP -> ADP Workforce: salary, taxes, statements,
// tax forms"; Taxes "ADP pay -> wages, deductions, withholding"): drawn while the Work leaf is shown, the year of the
// Fidelity Taxes cards when they are there, else its own years. The numbers are the YTD lines of the newest statement of
// the year, as the script read them (shared/adp/workforce.ts); the rules in app/pay-taxes.ts, this file only draws

const MONEY = (): Record<PayKey, { name: string; hint: string }> => ({
  wages: { name: t('Gross wages'), hint: t('Your wages for the year before anything is taken out') },
  pretax401k: { name: t('Pre-tax 401(k)'), hint: t('Your pre-tax 401(k) contributions of the year: they lower the federal and New Jersey wages') },
  roth401k: { name: t('Roth 401(k)'), hint: t('Your Roth 401(k) contributions of the year: taken after tax') },
  otherPretax: { name: t('Other pre-tax'), hint: t('Health, dental, vision and other money taken before tax') },
});
const ROW = 'flex items-baseline justify-between gap-3 py-1.5';

/** the pay card of a year; `pills`: the years as a choice (only when no Fidelity Taxes card chooses the year) */
export function PayCard({ year, pills }: { year: string; pills?: readonly string[] }) {
  const wf = useStore(workforce);
  const v = useMemo(() => payView(wf, year), [wf, year]);
  const money = MONEY();
  const tools = pills && pills.length > 1
    ? <Pills items={pills} value={year} label={t('Tax year')} labelOf={(y) => y} onChange={(y) => animate(() => setPrefs({ taxYear: y }))} />
    : undefined;
  return (
    <Card id="tax-pay" title={t('ADP Workforce pay')} tools={tools}>
      {v.pay
        ? <p className="text-xs text-slate-500 dark:text-slate-400" data-pay-as-of>{t('YTD as of the pay date {day}, {n} pay dates in {year}', { day: siteDate(v.pay.readPayDate), n: v.pay.payDates, year })}</p>
        : <Empty text={t('No ADP pay statement of {year} yet', { year })} name="tax-pay" />}
      {v.pay && (
        <div className="flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800" data-pay-lines>
          {v.money.map((m) => (
            <div key={m.key} className={ROW} title={money[m.key].hint} data-pay-line={m.key}>
              <span className="min-w-0">{money[m.key].name}</span><span className="num whitespace-nowrap">{usd(m.amount)}</span>
            </div>
          ))}
          <div className={`${ROW} font-semibold`} title={t('Every tax of the pay statements, as ADP names them')} data-pay-line="taxes">
            <span className="min-w-0">{t('Taxes withheld')}</span><span className="num whitespace-nowrap">{usd(v.taxTotal)}</span>
          </div>
          {v.taxes.map((x) => (
            <div key={x.name} className={`${ROW} pl-4 text-xs`} data-pay-tax>
              <span className="min-w-0">{x.name}</span><span className="num whitespace-nowrap">{usd(x.amount)}</span>
            </div>
          ))}
        </div>
      )}
      {v.w2.length > 0 && (
        <div className="flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800" data-pay-w2>
          {v.w2.map((w, i) => (
            <div key={i} className={ROW} title={w.label}>
              <span className="min-w-0">{[w.form, w.jurisdiction].filter(Boolean).join(', ')}</span><span className="num whitespace-nowrap">{usd(w.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Taxes with only the pay (the Work leaf without a taxable Fidelity account shown): the pay card in the page's columns */
export const PayTaxes = memo(function PayTaxes() {
  const wf = useStore(workforce);
  const chosen = useStore(prefs).taxYear;
  const years = useMemo(() => payYears(wf), [wf]);
  const year = shownYear(years, chosen);
  return (
    // the columns of the Taxes page, so the card has the width it has there
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-taxes={year} data-taxes-pay>
      <PayCard year={year} pills={years} />
    </div>
  );
});

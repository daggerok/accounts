/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { workforce } from '../app/data';
import { t } from '../app/i18n';
import { payView, payYears, type DeductionKey, type TaxKey, type WageKey } from '../app/pay-taxes';
import { setPrefs } from '../app/prefs';
import { shownYear } from '../app/taxes-page';
import { animate } from './animate';
import { Card } from './Card';
import { Empty } from './Empty';
import { CheckLine, How } from './HowCheck';
import { sameUsd } from '../app/combined';
import { siteDate, usd } from '../app/format';
import { Pills } from './Pills';
import { TotalTaxCard } from './TotalTax';
import { usePref, useStore } from './useStore';
import { memoWords } from './memoWords';

// The ADP Workforce pay on the Taxes page (the scope tree plan: "All -> ADP -> ADP Workforce: salary, taxes, statements,
// tax forms"; Taxes "ADP pay -> wages, deductions, withholding"): drawn while the Work leaf is shown, the year of the
// Fidelity Taxes cards when they are there, else its own years. The numbers are the YTD lines of the newest statement of
// the year, as the script read them (shared/adp/workforce.ts); the rules in app/pay-taxes.ts, this file only draws

const WAGES = (): Record<WageKey, { name: string; hint: string }> => ({
  wages: { name: t('Gross wages'), hint: t('Your wages for the year before anything is taken out') },
  federalWages: { name: t('Federal wages'), hint: t('Like W-2 box 1: the gross wages minus the pre-tax 401(k) and the other pre-tax money. The W-2 may differ a little (taxable fringe benefits)') },
  njWages: { name: t('New Jersey wages'), hint: t('Like W-2 box 16: the gross wages minus the pre-tax 401(k); New Jersey taxes the other pre-tax money') },
});
const TAXES = (): Record<TaxKey, { name: string; hint: string }> => ({
  federalTax: { name: t('Federal income tax'), hint: t('Federal income tax withheld: paid toward the federal tax of the year') },
  socialSecurityTax: { name: t('Social Security'), hint: t('Social Security tax: not income tax, it does not count toward the tax of the year') },
  medicareTax: { name: t('Medicare'), hint: t('Medicare tax: not income tax, it does not count toward the tax of the year') },
  stateTax: { name: t('New Jersey income tax'), hint: t('New Jersey income tax withheld: paid toward the New Jersey tax of the year') },
  stateDisabilityTax: { name: t('NJ disability (SDI)'), hint: t('New Jersey disability insurance: a payroll tax, not income tax') },
  stateUnemploymentTax: { name: t('NJ unemployment (SUI)'), hint: t('New Jersey unemployment insurance: a payroll tax, not income tax') },
  familyLeaveTax: { name: t('NJ family leave (FLI)'), hint: t('New Jersey family leave insurance: a payroll tax, not income tax') },
  otherTaxes: { name: t('Other taxes'), hint: t('Taxes of the pay statements none of the lines above names') },
});
const DEDUCTIONS = (): Record<DeductionKey, { name: string; hint: string }> => ({
  pretax401k: { name: t('Pre-tax 401(k)'), hint: t('Your pre-tax 401(k) contributions of the year: they lower the federal and New Jersey wages') },
  roth401k: { name: t('Roth 401(k)'), hint: t('Your Roth 401(k) contributions of the year: taken after tax') },
  otherPretax: { name: t('Other pre-tax'), hint: t('Health, dental, vision and other money taken before tax') },
});
const ROW = 'flex items-baseline justify-between gap-3 py-1.5';
const LIST = 'flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800';

/** one line of the card: the name on the left, the dollars on the right; `sub`: a part of the line above it */
function PayLine({ name, hint, amount, sub, strong, line }: { name: string; hint: string; amount: number; sub?: boolean; strong?: boolean; line: string }) {
  return (
    <div className={`${ROW} ${sub ? 'pl-4 text-xs' : ''} ${strong ? 'font-semibold' : ''}`} title={hint} data-pay-line={line}>
      <span className="min-w-0">{name}</span><span className="num whitespace-nowrap">{usd(amount)}</span>
    </div>
  );
}

/** the pay card of a year; `pills`: the years as a choice (only when no Fidelity Taxes card chooses the year) */
export function PayCard({ year, pills }: { year: string; pills?: readonly string[] }) {
  const wf = useStore(workforce);
  const v = useMemo(() => payView(wf, year), [wf, year]);
  const wages = WAGES();
  const taxes = TAXES();
  const deductions = DEDUCTIONS();
  const amount = (key: WageKey | DeductionKey): string => usd([...v.wages, ...v.deductions].find((x) => x.key === key)?.amount);
  const tools = pills && pills.length > 1
    ? <Pills items={pills} value={year} label={t('Tax year')} labelOf={(y) => y} onChange={(y) => animate(() => setPrefs({ taxYear: y }))} />
    : undefined;
  return (
    <Card id="tax-pay" titleHint={t('The year-to-date lines of the newest ADP pay statement of the year: wages, each tax withheld, the 401(k) and other pre-tax money')} title={t('ADP Workforce pay')} tools={tools}>
      {v.pay
        ? <p className="text-xs text-muted" data-pay-as-of>{t('YTD to the pay date {day}, {n} pay dates in {year}', { day: siteDate(v.pay.readPayDate), n: v.pay.payDates, year })}</p>
        : <Empty text={t('No ADP pay statement of {year} yet', { year })} name="tax-pay" />}
      {v.pay && (
        <>
          <div className={LIST} data-pay-lines>
            {v.wages.map((w) => <PayLine key={w.key} line={w.key} name={wages[w.key].name} hint={wages[w.key].hint} amount={w.amount} sub={w.key !== 'wages'} />)}
            <PayLine line="taxes" name={t('Taxes withheld')} hint={t('Every tax of the pay statements of the year so far')} amount={v.taxTotal} strong />
            {v.taxes.map((x) => (
              <PayLine key={x.key} line={x.key} name={taxes[x.key].name} amount={x.amount} sub
                hint={x.names.length ? `${taxes[x.key].hint}. ${t('ADP: {names}', { names: x.names.join(', ') })}` : taxes[x.key].hint} />
            ))}
            {v.deductions.map((d) => <PayLine key={d.key} line={d.key} name={deductions[d.key].name} hint={deductions[d.key].hint} amount={d.amount} />)}
          </div>
          <CheckLine ok={sameUsd(v.taxTotal, v.adpTaxTotal)} text={t('the tax lines add up to every tax of the pay statement ({total})', { total: usd(v.adpTaxTotal) })} />
          <How>
            <p>{t('Every line is the year-to-date amount of the newest pay statement of {year}, of the pay date {day}', { year, day: siteDate(v.pay.readPayDate) })}</p>
            <p><b>{wages.federalWages.name}</b> = {t('gross wages − pre-tax 401(k) − other pre-tax')} = {amount('wages')} − {amount('pretax401k')} − {amount('otherPretax')} = {amount('federalWages')}</p>
            <p><b>{wages.njWages.name}</b> = {t('gross wages − pre-tax 401(k)')} = {amount('wages')} − {amount('pretax401k')} = {amount('njWages')}</p>
            <p><b>{t('Taxes withheld')}</b> = Σ {v.taxes.map((x) => usd(x.amount)).join(' + ')} = {usd(v.taxTotal)}. {t('Each tax line sums the ADP lines whose names say what it is (Federal Income, Social Security, Medicare, State Income, SDI, SUI, Family Leave); the rest is Other taxes')}</p>
            <p>{t('Only the federal and New Jersey income tax count toward the tax of the year; Social Security, Medicare and the New Jersey payroll taxes do not')}</p>
          </How>
        </>
      )}
      {v.w2.length > 0 && (
        <div className={LIST} data-pay-w2>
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

/**
 * Taxes with only the pay (the Work leaf without a taxable Fidelity account shown): the Total Tax Summary and the pay card
 * in the page's columns; `ds` and `accounts`: the shown Fidelity accounts, whose investments the total counts
 */
export const PayTaxes = memoWords(function PayTaxes({ ds, accounts }: { ds: Dataset | null; accounts: readonly Account[] }) {
  const wf = useStore(workforce);
  const chosen = usePref('taxYear');
  const years = useMemo(() => payYears(wf), [wf]);
  const year = shownYear(years, chosen);
  return (
    // the columns of the Taxes page, so the card has the width it has there
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-taxes={year} data-taxes-pay>
      <TotalTaxCard ds={ds} accounts={accounts} year={year} />
      <PayCard year={year} pills={years} />
    </div>
  );
});

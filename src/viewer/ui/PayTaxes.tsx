/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { workforce } from '../app/data';
import { t } from '../app/i18n';
import { statementsOfYear, type ExtraRun, type ExtraView, type IncomeTaxKey } from '../app/pay-periods';
import { otherStateLines, payFirst, payView, payYears, type BenefitLine, type DeductionKey, type TaxKey, type WageKey } from '../app/pay-taxes';
import { setPrefs } from '../app/prefs';
import { shownScale } from '../app/tax-periods';
import { shownYear } from '../app/taxes-page';
import { Card } from './Card';
import { Empty } from './Empty';
import { CheckLine } from './HowCheck';
import { sameUsd } from '../app/combined';
import { siteDate, usd } from '../app/format';
import { PAY_LIST, PAY_ROW, PayGroup, PayLine } from './PayGroup';
import { TaxScale, rangeWords } from './PeriodScale';
import { TotalTaxCard } from './TotalTax';
import { usePref, useStore } from './useStore';
import { memoWords } from './memoWords';

// The ADP Workforce pay on the Taxes page (the scope tree plan: "All -> ADP -> ADP Workforce: salary, taxes, statements,
// tax forms"; Taxes "ADP pay -> wages, deductions, withholding"): drawn while the Work leaf is shown, the year of the
// Fidelity Taxes cards when they are there, else its own years. The numbers are the YTD lines of the newest statement of
// the year, or the paychecks of a period summed, as the script read them (shared/adp/workforce.ts); the rules in app/pay-taxes.ts, this file only draws

const WAGES = (): Record<WageKey, { name: string; hint: string }> => ({
  wages: { name: t('Gross wages'), hint: t('Your wages before anything is taken out') },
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
  pretax401k: { name: t('Pre-tax 401(k)'), hint: t('Your pre-tax 401(k) contributions: they lower the federal and New Jersey wages') },
  roth401k: { name: t('Roth 401(k)'), hint: t('Your Roth 401(k) contributions: taken after tax') },
});
/** neighbouring paychecks with the same additional amount: when, how many times how much, the sum */
function ExtraRunLine({ run }: { run: ExtraRun }) {
  return (
    <div className={`${PAY_ROW} pl-4 text-xs`} data-pay-extra-run>
      <span className="min-w-0">
        {run.from === run.to ? siteDate(run.from) : t('{from} to {to}', { from: siteDate(run.from), to: siteDate(run.to) })}
        <span className="text-muted"> · <span className="num whitespace-nowrap">{run.n} × {usd(run.each)}</span></span>
      </span>
      <span className="num whitespace-nowrap">{usd(run.total)}</span>
    </div>
  );
}

/** the additional withholding of the year: per income tax its own ADP line, the amounts of the PDFs, or the estimate, with its paychecks (app/pay-periods.ts) */
function PayExtra({ views, year, states }: { views: readonly ExtraView[]; year: string; states: boolean }) {
  const names: Record<IncomeTaxKey, string> = { federalTax: t('Federal'), stateTax: states ? t('States') : t('New Jersey') };
  const hint = t('Extra income tax you asked your employer to take from every paycheck (the extra withholding of your W-4). Example: $50 on each of 24 paychecks is $1,200 more tax paid in a year. How to use it: when the Total Tax Summary says you will owe at filing, ask for more; when it says a big refund, ask for less. It is already inside the income tax lines above, never add it to them');
  const reading = views.find((x) => x.kind === 'reading');
  const note = (text: string) => <p className="pl-4 text-xs text-muted">{text}</p>;
  return (
    <div className="flex flex-col gap-1 text-sm" data-pay-extra>
      {/* the size of the group headings above (PayGroup; owner 2026-12-24: "font size is too small") */}
      <p className="font-semibold" title={hint}>{t('Additional withholding')}</p>
      {reading && <p className="text-xs text-muted" data-pay-extra-reading>{t('Reading the pay statements of {year}: {read} of {of} pay dates so far, the rest come with the next reads of ADP Workforce', { year, read: reading.read, of: reading.of })}</p>}
      {views.filter((x) => x.kind !== 'reading').map((x) => (
        <div key={x.key}>
          <PayLine line={`extra-${x.key}`} name={names[x.key]} hint={hint} amount={x.amount} approx={x.kind === 'estimate'} />
          {x.kind === 'exact' && note(t('ADP: {names}', { names: x.names.join(', ') }))}
          {x.kind === 'pdf' && note(x.known < x.statements ? t('From the PDFs of {read} of {of} pay statements: the others are not read yet or not understood, so the sum may be higher', { read: x.known, of: x.statements }) : t('From the PDF of each pay statement: the exact amounts'))}
          {x.kind === 'estimate' && note(t('An estimate from comparing paychecks: the PDFs of the pay statements are not read yet or not understood'))}
          {x.runs.map((r) => <ExtraRunLine key={`${r.from}-${r.to}-${r.each}`} run={r} />)}
          {x.kind === 'estimate' && x.notCompared > 0 && note(t('Not compared: pay statements with a taxable pay no other one has (a bonus, a raise, an adjustment): {n}', { n: x.notCompared }))}
        </div>
      ))}
    </div>
  );
}

// the script that reads every deduction line by its name
const SCRIPT_WITH_DEDUCTIONS = '0.1.158';

/** a deduction by ADP's name: before or after tax and ADP's category in its tooltip; money paid to you says so */
function Benefit({ line }: { line: BenefitLine }) {
  const kind = [line.pretax ? t('Taken before tax') : t('Taken after tax'), ...(line.category ? [t('ADP: {names}', { names: line.category })] : [])].join('. ');
  return <PayLine line={`benefit-${line.name}`} name={line.name} amount={line.amount} sub share={line.share ?? undefined} shareHint={t('Share of the Benefits total')} hint={line.back ? t('Money paid to you, not a deduction: not in the total') : kind} />;
}

/** the pay card: `year` the tax year of the page, the period its own choice */
export function PayCard({ year, today }: { year: string; today: string }) {
  const wf = useStore(workforce);
  const chosen = usePref('taxPayPeriod');
  const first = useMemo(() => payFirst(wf, year), [wf, year]);
  const period = shownScale(chosen, first, year, today);
  const v = useMemo(() => payView(wf, year, period, today), [wf, year, period, today]);
  const ytd = period === 'YTD';
  const range = { from: siteDate(v.from), to: siteDate(v.to) };
  const wages = WAGES();
  const taxes = TAXES();
  const states = otherStateLines(v.pay?.taxes ?? {});
  // another state's income tax is in the line: it is not New Jersey's alone
  if (states.length) taxes.stateTax = { name: t('State income tax'), hint: t('Income tax withheld for New Jersey and another state ({names}): only the New Jersey part is paid toward the New Jersey tax of the year', { names: states.join(', ') }) };
  const deductions = DEDUCTIONS();
  const amount = (key: WageKey): string => usd(v.wages.find((x) => x.key === key)?.amount);
  const hasBenefits = v.benefits.length > 0 || v.notSplit !== 0;
  const nothing = ytd ? t('No ADP pay statement of {year} yet', { year })
    : period === 'All' ? t('No ADP pay statement read yet')
      : t('No pay date from {from} to {to}', range);
  // the ? of the head
  const how = v.pay && (
    <>
      <p>{ytd ? t('Every line is the year-to-date amount of the newest pay statement of {year}, of the pay date {day}', { year, day: siteDate(v.pay.readPayDate) })
        : period === 'All' ? t('Every line sums the year-to-date amounts of the newest pay statement of each year read, up to {year}', { year })
        : t('Every line sums the pay statements with a pay date from {from} to {to}', range)}</p>
      <p><b>{wages.federalWages.name}</b> = {t('gross wages − pre-tax 401(k) − other pre-tax')} = {amount('wages')} − {usd(v.pay.pretax401k)} − {usd(v.pay.otherPretax)} = {amount('federalWages')}</p>
      <p><b>{wages.njWages.name}</b> = {t('gross wages − pre-tax 401(k)')} = {amount('wages')} − {usd(v.pay.pretax401k)} = {amount('njWages')}</p>
      <p><b>{t('Taxes withheld')}</b> = Σ {v.taxes.map((x) => usd(x.amount)).join(' + ')} = {usd(v.taxTotal)}. {t('Each tax line sums the ADP lines whose names say what it is (Federal Income, Social Security, Medicare, State Income, SDI, SUI, Family Leave); the rest is Other taxes')}</p>
      <p>{t('Only the federal and New Jersey income tax count toward the tax of the year; Social Security, Medicare and the New Jersey payroll taxes do not')}</p>
      {v.extra.some((x) => x.kind === 'pdf') && <p>{t('Additional withholding: the PDF of each pay statement names the amount asked for on that paycheck; the paychecks are summed, neighbours with the same amount are one line. It is a part of the income tax lines, so the taxes withheld do not grow by it')}</p>}
      {v.extra.some((x) => x.kind === 'estimate') && <p>{t('Additional withholding, estimate: pay statements with the same taxable pay (to the dollar) are compared; the lowest income tax among them is taken as the usual one, what is above it counts as additional. A change of the W-4 other than the extra amount looks the same; an extra amount that never changed for a taxable pay is not seen; a paycheck with a taxable pay no other one has is not compared')}</p>}
    </>
  );
  return (
    <Card id="tax-pay" titleHint={t('Wages, each tax withheld, the 401(k) and every other deduction of the ADP pay statements. YTD: the year-to-date lines of the newest statement of the year; another period: the paychecks by pay date, summed')} title={t('ADP Workforce pay')} how={how}
      lead={<TaxScale value={chosen} first={first} year={year} today={today} onChange={(p) => setPrefs({ taxPayPeriod: p })} />}>
      {v.pay
        ? (
          <p className="text-xs text-muted" data-pay-as-of>
            {ytd ? t('YTD to the pay date {day}, {n} pay dates in {year}', { day: siteDate(v.pay.readPayDate), n: v.pay.payDates, year })
              : period === 'All' ? `${rangeWords('', v.to)}: ${t('{n} pay dates to {day}', { n: v.payDates, day: siteDate(v.pay.readPayDate) })}`
                : t('{n} pay dates from {from} to {to}', { n: v.payDates, ...range })}
          </p>
        ) : <Empty text={nothing} name="tax-pay" />}
      {v.unread && <p className="text-xs text-warn" data-pay-unread>{t('{read} of {of} pay dates read so far, the rest come with the next reads of ADP Workforce', v.unread)}</p>}
      {v.pay && (
        <>
          <div className={PAY_LIST} data-pay-lines>
            {v.wages.map((w) => <PayLine key={w.key} line={w.key} name={wages[w.key].name} hint={wages[w.key].hint} amount={w.amount} sub={w.key !== 'wages'} />)}
            <PayLine line="taxes" name={t('Taxes withheld')} hint={t('Every tax of the pay statements of the period')} amount={v.taxTotal} strong />
            {v.taxes.flatMap((x) => [
              <PayLine key={x.key} line={x.key} name={taxes[x.key].name} amount={x.amount} sub share={x.share} shareHint={t('Share of the taxes withheld')}
                hint={x.names.length ? `${taxes[x.key].hint}. ${t('ADP: {names}', { names: x.names.join(', ') })}` : taxes[x.key].hint} />,
              // the ADP lines where the name above does not say it all
              ...(x.key === 'otherTaxes' || x.lines.length > 1 ? x.lines : []).map((l) => (
                <div key={`${x.key}-${l.name}`} className={`${PAY_ROW} pl-8 text-xs text-muted`} data-pay-name={l.name}>
                  <span className="min-w-0">{l.name}</span><span className="num whitespace-nowrap">{usd(l.amount)}</span>
                </div>
              )),
              ...(x.extra ? [
                <div key={`${x.key}-extra`} className={`${PAY_ROW} pl-8 text-xs text-muted`} title={t('A part of the tax line above, not one more tax: what you asked to be withheld on top of the usual tax. Example: $2,000 of federal tax with $300 of it additional is $2,000 paid, not $2,300. How to use it: to change it, give your employer a new W-4')} data-pay-of-it={x.key}>
                  <span className="min-w-0">{t('of it, additional')}</span><span className="num whitespace-nowrap">{x.extra.kind === 'estimate' ? '≈ ' : ''}{usd(x.extra.amount)}</span>
                </div>,
              ] : []),
            ])}
          </div>
          <CheckLine ok={sameUsd(v.taxTotal, v.adpTaxTotal)} text={t('the tax lines add up to every tax of the pay statement ({total})', { total: usd(v.adpTaxTotal) })} />
          {v.periodsOk !== null && <CheckLine ok={v.periodsOk} text={t('the pay statements of {year} add up to the year-to-date amounts (statements: {n})', { year, n: statementsOfYear(wf?.statements ?? [], year).length })} />}
          {/* one under the other at every width (owner 2026-12-24) */}
          <div className="flex flex-col gap-4" data-pay-groups>
            {/* `of` is empty: the key sets this heading apart from 'Retirement', the account group of Fidelity kept as written */}
            <PayGroup id="retirement" name={t('Retirement{of}', { of: '' })} hint={t('Your own 401(k) contributions, pre-tax and Roth')} total={v.retirementTotal}>
              {v.retirement.map((d) => <PayLine key={d.key} line={d.key} name={deductions[d.key].name} hint={d.amount === null ? t('The names come after the script is updated to {version} and ADP Workforce is read', { version: SCRIPT_WITH_DEDUCTIONS }) : deductions[d.key].hint} amount={d.amount} sub share={d.share} shareHint={t('Share of the Retirement total')} />)}
            </PayGroup>
            {hasBenefits && (
              <PayGroup id="benefits" name={t('Benefits')} hint={t('Every other deduction by the name ADP gives it: medical, dental, vision and the rest. The Social Security, income and payroll taxes are above')} total={v.benefitsTotal}>
                {v.benefits.map((d) => <Benefit key={`${d.category}|${d.name}|${d.pretax}`} line={d} />)}
                {v.notSplit !== 0 && <PayLine line="notSplit" name={t('Other pre-tax, not split yet')} hint={t('The names come after the script is updated to {version} and ADP Workforce is read', { version: SCRIPT_WITH_DEDUCTIONS })} amount={v.notSplit} sub share={v.notSplitShare} shareHint={t('Share of the Benefits total')} />}
              </PayGroup>
            )}
            {v.benefitsOk !== null && (hasBenefits || !v.benefitsOk) && <CheckLine ok={v.benefitsOk} text={t('the pre-tax benefit lines add up to the pre-tax money of ADP ({total})', { total: usd(v.pay.otherPretax) })} />}
          </div>
          {/* not a benefit (owner 2026-12-24): a line of its own, in no total */}
          {v.reimbursements.length > 0 && (
            <div className={PAY_LIST} data-pay-reimbursements>
              {v.reimbursements.map((d) => <PayLine key={`${d.category}|${d.name}|${d.pretax}`} line="reimbursement" name={d.name} amount={d.amount} hint={d.back ? t('Money paid to you, not a deduction: not in the total') : t('ADP: {names}', { names: d.category })} />)}
            </div>
          )}
          {v.listFrom && <p className="text-xs text-muted" data-pay-list-from>{t('ADP lists the pay statements of {year} from {day} only: the additional withholding counts those, the other lines count the whole year', { year, day: siteDate(v.listFrom) })}</p>}
          {v.extra.length > 0 && <PayExtra views={v.extra} year={year} states={states.length > 0} />}
          {!ytd && <p className="text-xs text-muted" data-pay-year-only>{t('Additional withholding and the W-2s are per tax year: pick YTD')}</p>}
        </>
      )}
      {v.w2.length > 0 && (
        <div className={PAY_LIST} data-pay-w2>
          {v.w2.map((w, i) => (
            <div key={i} className={PAY_ROW} title={w.label}>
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
export const PayTaxes = memoWords(function PayTaxes({ ds, accounts, today }: { ds: Dataset | null; accounts: readonly Account[]; today: string }) {
  const wf = useStore(workforce);
  const chosen = usePref('taxYear');
  const years = useMemo(() => payYears(wf), [wf]);
  const year = shownYear(years, chosen);
  return (
    // the columns of the Taxes page, so the card has the width it has there
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6 xl:columns-3" data-taxes={year} data-taxes-pay>
      <TotalTaxCard ds={ds} accounts={accounts} year={year} years={years} />
      <PayCard year={year} today={today} />
    </div>
  );
});

/// <reference lib="esnext" />
import { useMemo, type ReactNode } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { rulesFor } from '../../shared/tax-rules';
import { workforce } from '../app/data';
import { localToday } from '../../shared/dates';
import { t } from '../app/i18n';
import { pulseKey } from '../app/pulse';
import { household, householdFor, type AdpField } from '../app/tax-household';
import { investmentIncome } from '../app/taxes';
import { taxPage } from '../app/taxes-page';
import { pastYear, payGap, yearEndPay } from '../app/tax-years';
import { totalAddsUp, totalCard, type FederalTotal, type NjTotal, type PayFrequency, type TotalView } from '../app/total-tax';
import { BalanceHead, FactRow } from './BalanceHead';
import { Card } from './Card';
import { Empty } from './Empty';
import { DASH, siteDate, usd, usd0 } from '../app/format';
import { CheckLine } from './HowCheck';
import { gapText, noteText, otherStateText, settingsNote, yearEndText } from './taxNotes';
import { TaxYearPills } from './PeriodScale';
import { useStore } from './useStore';

// The Total Tax Summary on the Taxes page (F20, owner 2026-12-03: "and then later we will have Total Tax Summary"; "I
// have a buffer about [amount] but this is exactly info what I want to see on line and constantly
// updating"): the household's federal and New Jersey income tax of the year against what is already paid, owed or
// refund, the year so far and the full year side by side. Drawn while the scope shows the ADP Workforce pay; the
// investments are the taxable Fidelity accounts the strip shows, as on the cards next to it. The math in
// app/total-tax.ts, this file only draws

const FREQUENCY = (): Record<PayFrequency, string> => ({ weekly: t('every week'), biweekly: t('every two weeks'), semimonthly: t('twice a month'), monthly: t('once a month') });
const FIELD = (): Record<AdpField, string> => ({ grossWages: t('Gross wages'), pretax401k: t('Pre-tax 401(k)'), otherPretax: t('Other pre-tax') });

// a negative number after a + sign in a formula, in brackets: $10.00 + (-$5.00)
const operand = (n: number): string => (Math.round(n * 100) < 0 ? `(${usd(n)})` : usd(n));

/** owed or refund: the dollars and, under them, the word; a refund in the gain colour, owed amber */
function Balance({ value }: { value: number | undefined }) {
  if (value === undefined) return <span className="text-slate-400 dark:text-slate-500">{DASH}</span>;
  const cents = Math.round(value * 100);
  const word = cents > 0 ? t('owed') : cents < 0 ? t('refund') : t('even');
  return (
    <span className={`inline-flex flex-col items-end leading-tight ${cents < 0 ? 'gain' : cents > 0 ? 'text-warn' : ''}`}>
      <span className="num">{usd(Math.abs(value))}</span><span className="text-2xs">{word}</span>
    </span>
  );
}

type Line = { key: string; name: string; hint: string; of: (v: TotalView) => number; balance?: boolean; strong?: boolean; minus?: boolean; skipZero?: boolean };
const fed = (f: (x: FederalTotal) => number) => (v: TotalView) => f(v.federal);
// the New Jersey lines are drawn only when it is counted
const nj = (f: (x: NjTotal) => number) => (v: TotalView) => (v.nj ? f(v.nj) : 0);

/** the lines of the table: federal, then New Jersey, then the total; a credit or payment line at $0 in both views is left out */
const SECTIONS = (): Array<{ key: string; name: string; lines: Line[] }> => [
  {
    key: 'federal', name: t('Federal'), lines: [
      { key: 'fedWages', name: t('Federal wages'), hint: t('The household\'s wages minus the pre-tax 401(k) and the other pre-tax money, like W-2 box 1'), of: fed((x) => x.wages) },
      { key: 'fedTax', name: t('Tax on wages and investments'), hint: t('The federal income tax of the year on the wages after the deduction plus the investment income: ordinary income first, qualified dividends and long-term gains on top at their own rates'), of: fed((x) => x.tax) },
      { key: 'foreign', name: t('Foreign tax credit'), hint: t('The foreign tax the funds paid, up to the limit without Form 1116'), of: fed((x) => x.foreignCredit), minus: true, skipZero: true },
      { key: 'child', name: t('Child tax credit'), hint: t('The part of the child tax credit the tax uses'), of: fed((x) => x.childCredit), minus: true, skipZero: true },
      { key: 'fedAfter', name: t('Federal tax'), hint: t('The tax minus the credits'), of: fed((x) => x.taxAfterCredits), strong: true },
      { key: 'fedAdp', name: t('Withheld from pay (ADP)'), hint: t('The federal income tax withheld on the pay statements, the additional amount you asked for included'), of: fed((x) => x.withheldAdp), minus: true },
      { key: 'fedFidelity', name: t('Withheld by Fidelity'), hint: t('The federal tax Fidelity withheld (1099-DIV box 4, 1099-INT box 4, 1099-MISC box 4) on the shown accounts'), of: fed((x) => x.withheldFidelity), minus: true, skipZero: true },
      { key: 'refundable', name: t('Refundable child tax credit'), hint: t('The part of the child tax credit the tax does not use: paid back like a withholding'), of: fed((x) => x.refundableChildCredit), minus: true, skipZero: true },
      { key: 'fedBalance', name: t('Federal at filing'), hint: t('The federal tax minus what is paid: owed or refund'), of: fed((x) => x.balance), balance: true },
    ],
  },
  {
    key: 'nj', name: t('New Jersey'), lines: [
      { key: 'njWages', name: t('New Jersey wages'), hint: t('The household\'s wages minus the pre-tax 401(k), like W-2 box 16'), of: nj((x) => x.wages) },
      { key: 'njTax', name: t('New Jersey tax'), hint: t('The New Jersey income tax of the year: Table B on the wages minus the exemptions plus dividends, interest and gains'), of: nj((x) => x.tax), strong: true },
      { key: 'njAdp', name: t('Withheld from pay (ADP)'), hint: t('The New Jersey income tax withheld on the pay statements, the additional amount you asked for included'), of: nj((x) => x.withheld), minus: true },
      { key: 'njBalance', name: t('New Jersey at filing'), hint: t('The New Jersey tax minus what is withheld: owed or refund'), of: nj((x) => x.balance), balance: true },
    ],
  },
];

/** the two views side by side: the year so far and the full year (a dash while it cannot be projected); a year that is over (`past`) has one column */
function TotalTable({ ytd, full, past }: { ytd: TotalView; full: TotalView | null; past: boolean }) {
  const cell = (l: Line, v: TotalView | null): ReactNode => {
    if (!v) return <span className="text-slate-400 dark:text-slate-500">{DASH}</span>;
    const n = l.of(v);
    return l.balance ? <Balance value={n} /> : <span className="num">{l.minus && Math.round(n * 100) !== 0 ? `−${usd(n)}` : usd(n)}</span>;
  };
  const row = (l: Line) => (
    <tr key={l.key} className={`border-t border-slate-100 align-top dark:border-slate-800 [&>td]:py-1.5 ${l.strong || l.balance ? 'font-semibold' : ''}`} title={l.hint} data-total-line={l.key}>
      <td className="pr-2">{l.name}</td><td className="whitespace-nowrap pl-2 text-right">{cell(l, ytd)}</td>{!past && <td className="whitespace-nowrap pl-3 text-right">{cell(l, full)}</td>}
    </tr>
  );
  return (
    <table className="w-full text-sm" data-total-table>
      <thead>
        <tr className="text-xs text-muted">
          <th className="text-left font-normal" />
          {past
            ? <th className="pl-2 text-right font-medium" title={t('The year is over: its pay statements and investments as they are, nothing carried on')}>{t('Full year')}</th>
            : <>
              <th className="pl-2 text-right font-medium" title={t('The pay statements and the investments read so far this year')}>{t('YTD')}</th>
              <th className="pl-3 text-right font-medium" title={t('The pay and its withholding carried on to December 31, the investments as they are')}>{t('Full year')}</th>
            </>}
        </tr>
      </thead>
      {SECTIONS().filter((s) => s.key !== 'nj' || ytd.nj).map((s) => (
        <tbody key={s.key}>
          <tr><th colSpan={past ? 2 : 3} className="pt-3 text-left text-xs font-semibold uppercase tracking-wide text-muted">{s.name}</th></tr>
          {s.lines.filter((l) => !l.skipZero || Math.round(l.of(ytd) * 100) !== 0 || (full && Math.round(l.of(full) * 100) !== 0)).map(row)}
        </tbody>
      ))}
      {ytd.nj && <tbody>
        <tr className="border-t-2 border-slate-200 align-top text-base font-semibold dark:border-slate-700 [&>td]:py-2" title={t('Federal and New Jersey together')} data-total-line="total">
          <td className="pr-2">{t('Total at filing')}</td><td className="pl-2 text-right"><Balance value={ytd.balance} /></td>{!past && <td className="pl-3 text-right"><Balance value={full?.balance} /></td>}
        </tr>
      </tbody>}
    </table>
  );
}

/** the card of a year (`years`: the ones to choose from); `ds` and `accounts`: the shown Fidelity accounts whose investment income counts */
export function TotalTaxCard({ ds, accounts, year, years }: { ds: Dataset | null; accounts: readonly Account[]; year: string; years: readonly string[] }) {
  const wf = useStore(workforce);
  const settings = useStore(household);
  // the owner's own day (local): how far the tax year has gone
  const today = localToday();
  const { rules, fallback } = rulesFor(year);
  // the investments of the shown taxable accounts, the same sums as the Fidelity Taxes cards
  const page = useMemo(() => (ds ? taxPage(ds, accounts, year, householdFor(settings, null).household) : null), [ds, accounts, year, settings]);
  const income = useMemo(() => page?.income ?? investmentIncome([]), [page]);
  const c = useMemo(() => totalCard(rules, settings, wf, year, income, today), [rules, settings, wf, year, income, today]);
  const main = c.full ?? c.ytd;
  const past = pastYear(year, today);
  const gap = payGap(wf, year, today);
  const yearEnd = yearEndPay(wf, year, today);
  const p = c.projection;
  const pay = c.pay;
  const pulse = { key: pulseKey(year, c.ytd?.balance, c.full?.balance), version: `${wf?.at ?? ''}|${ds?.taxSummaryAt ?? ''}`, site: 'adp' as const };
  const counted = page?.columns.length ?? 0;
  const freq = FREQUENCY();
  const typed = settings.typed.map((f) => FIELD()[f]);
  // the ? of the head
  const how = !gap && main && c.ytd && pay && (
    <>
      <p>{c.full ? t('With the numbers of the Full year column:') : t('With the numbers of the YTD column:')}</p>
      <p><b>{t('Federal wages')}</b> = {t('household wages − pre-tax 401(k) − other pre-tax')} = {usd(main.federal.wages)}</p>
      <p><b>{t('Tax on wages and investments')}</b> = {t('the {year} brackets on (federal wages − deduction {deduction} + investment income), ordinary income first, qualified dividends and long-term gains on top', { year: rules.year, deduction: usd0(main.federal.deduction) })} = {usd(main.federal.tax)}</p>
      <p><b>{t('Child tax credit')}</b> = {t('{n} × {each}, less {step} per {per} of income over {from}; up to the tax, the rest refundable up to {refundable} a child and {rate} of the wages over {floor}', { n: main.children, each: usd0(rules.federal.childCredit.perChild), step: usd0(rules.federal.childCredit.phaseOutPerStep), per: usd0(rules.federal.childCredit.phaseOutStep), from: usd0(rules.federal.childCredit.phaseOutFrom), refundable: usd0(rules.federal.childCredit.refundablePerChild), rate: `${rules.federal.childCredit.earnedRate * 100}%`, floor: usd0(rules.federal.childCredit.earnedFloor) })} = {usd(main.federal.childCredit)} + {usd(main.federal.refundableChildCredit)}</p>
      <p><b>{t('Federal at filing')}</b> = {usd(main.federal.tax)} − {usd(main.federal.foreignCredit)} − {usd(main.federal.childCredit)} − {usd(main.federal.withheldAdp)} − {usd(main.federal.withheldFidelity)} − {usd(main.federal.refundableChildCredit)} = {usd(main.federal.balance)}</p>
      {main.nj && <p><b>{t('New Jersey tax')}</b> = {t('Table B on (New Jersey wages {wages} − exemptions {exemptions} + dividends, interest and gains; Treasury interest and a net loss not counted)', { wages: usd(main.nj.wages), exemptions: usd0(main.nj.exemptions) })} = {usd(main.nj.tax)}; − {usd(main.nj.withheld)} = {usd(main.nj.balance)}</p>}
      {main.nj && <p><b>{t('Total at filing')}</b> = {usd(main.federal.balance)} + {operand(main.nj.balance)} = {usd(main.balance)}; {t('above zero is owed, below zero a refund')}</p>}
      {p?.kind === 'projected' && <p><b>{t('Full year')}</b>: {t('each amount of the pay statements (wages, pre-tax 401(k), other pre-tax, withholding) × (pay dates so far + pay dates left) ÷ pay dates so far = × {total} ÷ {done}; amounts typed in Settings and the other household wages as typed; the investments as read', { total: p.done + p.left, done: p.done })}</p>}
      <p>{t('Social Security, Medicare and the New Jersey payroll taxes are not income tax: not counted')}</p>
    </>
  );
  return (
    <Card id="tax-total" titleHint={t("The household's federal and New Jersey income tax of the year against what is already withheld: owed or refund at filing, for the year so far and for the full year")} pulse={pulse} title={t('Total Tax Summary')} how={how} tools={<TaxYearPills years={years} year={year} />}>
      {gap || !pay || !c.ytd || !main
        ? <Empty text={gap ? gapText(gap, year) : t('No ADP pay statement of {year} yet: the total needs its withholding', { year })} name="tax-total" />
        : (
          <>
            <p className="text-xs text-muted" data-total-as-of>
              {yearEnd
                ? yearEndText(yearEnd, year)
                : past
                ? t('{year} is over: the pay statements of the whole year, {n} pay dates to {day}, nothing carried on', { year, n: pay.payDates, day: siteDate(pay.readPayDate) })
                : p?.kind === 'projected'
                ? t('Full year: the pay and its withholding carried on from {n} pay dates to {day}, paid {freq}: {left} more by Dec 31', { n: p.done, day: siteDate(pay.readPayDate), freq: freq[p.frequency!], left: p.left })
                : p?.kind === 'complete'
                  ? t('Full year: the last pay date of {year} is read, the full year is the pay statements so far', { year })
                  : p?.kind === 'stale'
                    ? t('Full year: not shown, the newest pay statement of {year} is not read yet', { year })
                    : t('Full year: not shown, the pay frequency does not show from {n} pay dates to {day} yet', { n: pay.payDates, day: siteDate(pay.readPayDate) })}
              {'. '}
              {counted > 0 && past
                ? t('Investments of the year as Fidelity listed them on {day}; an estimate, not tax advice', { day: siteDate(page!.income.asOf) })
                : counted > 0
                ? t('Investments as read to {day}, not carried on; an estimate, not tax advice', { day: siteDate(page!.income.asOf) })
                : t('No taxable Fidelity account with a tax summary of {year} is shown: the investments add $0; an estimate, not tax advice', { year })}
            </p>
            <BalanceHead id="total" free value={usd(Math.abs(main.balance))}
              lines={<tr><td className="text-muted" data-total-word>
                {!main.nj && `${t('Federal')}: `}
                {Math.round(main.balance * 100) > 0 ? (c.full ? t('owed at filing, full year') : t('owed at filing, YTD')) : Math.round(main.balance * 100) < 0 ? (c.full ? t('refund at filing, full year') : t('refund at filing, YTD')) : (c.full ? t('even at filing, full year') : t('even at filing, YTD'))}
              </td></tr>}
              facts={<>
                <FactRow name={t('Federal')} hint={t('The federal tax minus what is paid')}><Balance value={main.federal.balance} /></FactRow>
                <FactRow name={t('New Jersey')} hint={main.nj ? t('The New Jersey tax minus what is withheld') : otherStateText(main.otherStates, year)}><Balance value={main.nj?.balance} /></FactRow>
              </>} />
            <TotalTable ytd={c.ytd} full={c.full} past={past} />
            {!main.nj && <p className="text-xs text-warn" data-total-nj-out>{otherStateText(main.otherStates, year)}</p>}
            <CheckLine ok={totalAddsUp(c.ytd) && (!c.full || totalAddsUp(c.full))} text={main.nj ? t('each column adds up: tax − credits − paid = owed or refund, federal + New Jersey = total') : t('each column adds up: tax − credits − paid = owed or refund')} />
            <ul className="flex flex-col gap-1 text-xs text-warn" data-total-notes>
              {fallback && <li>{t('The app has no {year} rules yet: counted with those of {rules}', { year, rules: rules.year })}</li>}
              {settings.otherWages > 0 && <li data-total-note="other-wages">{t('Other household wages of {amount} are counted, their withholding is not: owed is too high, or the refund too low, by what is withheld from them', { amount: usd0(settings.otherWages) })}</li>}
              {typed.length > 0 && <li data-total-note="typed">{t('Typed in ⚙️ Settings (Taxes) and counted as typed in both columns: {names}', { names: typed.join(', ') })}</li>}
              {main.notes.map((n) => <li key={n} data-total-note={n}>{noteText(n, year)}</li>)}
            </ul>
            {past && <p className="text-xs text-muted" data-total-settings-now>{settingsNote(year)}</p>}
            <p className="text-xs text-muted" data-total-left-out>
              {main.children > 0
                ? t('Child tax credit: {n} children under 17 (⚙️ Settings, Taxes). Not counted: estimated tax payments, the New Jersey property tax deduction or credit, other credits', { n: main.children })
                : t('No child tax credit: no children under 17 in ⚙️ Settings, Taxes. Not counted: estimated tax payments, the New Jersey property tax deduction or credit, other credits')}
            </p>
          </>
        )}
    </Card>
  );
}

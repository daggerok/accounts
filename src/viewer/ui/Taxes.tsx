/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { rulesFor } from '../../shared/tax-rules';
import type { TypedColumn } from '../../shared/typed-columns';
import { t } from '../app/i18n';
import { earliestDay } from '../app/activity';
import { setPrefs } from '../app/prefs';
import { pulseKey, type PulseMark } from '../app/pulse';
import { payOfYear } from '../../shared/adp/workforce';
import { realized, transactions, workforce } from '../app/data';
import { realizedFirst, realizedView } from '../app/realized-view';
import { periodIncome, type PeriodIncomeKey, type PeriodIncomeRow } from '../app/tax-income';
import { scaleRange, shownScale } from '../app/tax-periods';
import { taxable } from '../../shared/tax';
import { household, householdFor } from '../app/tax-household';
import { cardYears, nothingTaxed, pastYear, wagesGap } from '../app/tax-years';
import { qualifiedCheck, shownYear, taxPage, type QualifiedCheck, type RoomRow, type TaxPageView } from '../app/taxes-page';
import { BalanceHead, FactRow } from './BalanceHead';
import { Card } from './Card';
import { Empty } from './Empty';
import { FillBar } from './FillBar';
import { DASH, maskAccount, pct, rate, siteDate, usd, usd0 } from '../app/format';
import { PayCard } from './PayTaxes';
import { RealizedCard } from './RealizedGains';
import { otherStateLines } from '../app/pay-taxes';
import { gapText, noteText, settingsNote } from './taxNotes';
import { TotalTaxCard } from './TotalTax';
import { TaxScale, TaxYearPills, rangeWords } from './PeriodScale';
import type { HeadColumn } from './TypedHead';
import { usePrefs, useStore } from './useStore';
import { ZoomTable } from './ZoomTable';
import { Placed, SummaryColumns } from './SummaryColumns';
import { taxColumnEnds } from '../app/summary-columns';
import { memoWords } from './memoWords';

// Fidelity Taxes (owner 2026-12-03: "I have a buffer about [amount] but this is exactly info what I want to
// see on line and constantly updating / calculation on my viewer"): for the year chosen and the taxable accounts of the
// strip, what the investments add to the household's federal and New Jersey tax, the room left before the next tax
// brackets and the income as Fidelity's Tax Info page lists it, or over a period from the transactions (app/tax-income.ts). The numbers come from app/taxes-page.ts, the household from
// ⚙️ Settings -> Taxes; this file only draws. An estimate from Fidelity's preliminary numbers, the page says so

// the script that reads Fidelity's tax summary first (userscript 0.1.89)
const SCRIPT_WITH_SUMMARY = '0.1.89';
// the script that reads the past years ADP has too
const SCRIPT_WITH_PAST_YEARS = '0.1.163';

// `pay`: while the scope tree shows the Work leaf, the Total Tax Summary first (ui/TotalTax.tsx) and the ADP Workforce pay
// of the same year before Room (ui/PayTaxes.tsx); the reference copy of Fidelity Taxes never passes it
export const Taxes = memoWords(function Taxes({ ds, accounts, pay, today }: { ds: Dataset; accounts: Account[]; pay?: boolean; today: string }) {
  const pr = usePrefs('taxYear', 'taxIncomePeriod');
  const h = useStore(household);
  // the ADP pay statements of the year fill the wages and the pre-tax money unless typed in Settings -> Taxes
  const wf = useStore(workforce);
  const years = useMemo(() => cardYears(ds.taxSummary, wf), [ds.taxSummary, wf]);
  const year = shownYear(years, pr.taxYear);
  const past = pastYear(year, today);
  const hh = useMemo(() => householdFor(h, payOfYear(wf, year)).household, [h, wf, year]);
  const view = useMemo(() => taxPage(ds, accounts, year, hh), [ds, accounts, year, hh]);
  // the qualified marks of the transactions against box 1B (review FIN11)
  const txns = useStore(transactions);
  const check = useMemo(() => qualifiedCheck(txns?.rows, view), [txns, view]);
  // a card glows when a new read changed its numbers (app/pulse.ts)
  const mark = (...parts: unknown[]): PulseMark => ({ key: pulseKey(year, ...parts), version: `${ds.builtAt}|${ds.taxSummaryAt ?? ''}`, site: 'fidelity' });
  // the cards say why they are empty: no taxable account shown; the year read for other accounts only (an account opened
  // later, or one Fidelity left out); or no summary of the year at all (a script older than the summary read)
  const empty = view.tax ? null : view.taxableShown === 0
    ? t('The shown accounts are retirement or tax-free accounts: they add nothing to the tax of the year')
    : view.yearRead
      ? t('Fidelity\'s tax summary of {year} has none of the shown accounts yet: open Fidelity Positions once', { year })
      : past
        ? t('No Fidelity tax summary of {year}: it is read once by the script {version} or newer when Fidelity Positions is open, unless Fidelity has none', { year, version: SCRIPT_WITH_PAST_YEARS })
        : t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_SUMMARY });
  // the tax also needs the wages of the year: a past year without them says so, no default stands in for them
  const gap = wagesGap(wf, h, year, today);
  const taxEmpty = empty ?? (gap ? gapText(gap, year) : null);
  // a tax is counted for a whole year: the cards of a tax have the tax year as their only period
  const yearPills = <TaxYearPills years={years} year={year} />;
  // Income: YTD from Fidelity's summary, another period from the transactions and the lots sold
  const store = useStore(realized);
  const paidFrom = useMemo(() => earliestDay(txns?.rows ?? [], new Set(accounts.filter(taxable).map((a) => a.number))), [txns, accounts]);
  const incomePeriod = shownScale(pr.taxIncomePeriod, paidFrom, year, today);
  const income = useMemo(() => {
    if (incomePeriod === 'YTD') return null;
    const { from, to } = scaleRange(incomePeriod, year, today);
    return { from, to, ...periodIncome(txns?.rows, realizedView(store, accounts, year, incomePeriod, today), realizedFirst(store, accounts, year), accounts, from, to) };
  }, [incomePeriod, year, today, txns, store, accounts]);
  const incomeColumns = income ? income.columns : view.columns.map((c) => c.account);
  const incomeRows = income ? income.rows : view.rows;
  const incomeEmpty = !income ? empty : view.taxableShown === 0 ? empty : income.read ? null : t('No transactions read yet: open Fidelity Positions once');
  return (
    // the space between cards equals the space from the screen edge to the navbar, as on Summary
    <div data-taxes={year}>
    <SummaryColumns ends={taxColumnEnds(!!pay)} page="tax-columns">
      {pay && <Placed id="total"><TotalTaxCard ds={ds} accounts={accounts} year={year} years={years} /></Placed>}
      <Placed id="added"><Card id="tax-added" titleHint={t("What the investments add to the household's federal and New Jersey tax of the year, the effective rate and the rates of the next dollar. An estimate from Fidelity's preliminary numbers; set the household in Settings, Taxes")} pulse={mark(view.tax?.total, view.tax?.nextDollar.shortTerm)} title={t('Tax added by the investments')} tools={yearPills}>
        {taxEmpty ? <Empty text={taxEmpty} name="tax-added" /> : <TaxAdded view={view} past={past} otherStates={otherStateLines(payOfYear(wf, year)?.taxes ?? {})} />}
      </Card></Placed>
      <Placed id="room"><Card id="tax-room" titleHint={t('How much more income fits before the next line. The first and the last line are tax brackets: the federal 22% one and the next New Jersey one. The middle one is not a bracket of its own: up to that income qualified dividends and long-term gains pay 0%, above it {rate}. Use it before selling or converting', { rate: rate(rulesFor(year).rules.federal.preferential[1]?.rate) })} pulse={mark(view.room.map((r) => r.left))} title={t('Room before the next tax bracket')} tools={yearPills}>
        {taxEmpty ? <Empty text={taxEmpty} name="tax-room" /> : <>
          {past && <p className="text-xs text-muted" data-room-past>{t('{year} is over: what was left at its end', { year })}</p>}
          <Room rows={view.room} />
        </>}
      </Card></Placed>
      <Placed id="realized"><RealizedCard accounts={accounts} year={year} today={today} summary={ds.taxSummary} mark={mark} /></Placed>
      <Placed id="income"><Card id="tax-income" titleHint={t("The taxable income: dividends, interest and gains. YTD: as Fidelity's Tax Info page lists it; another period: from the transactions by the day paid and the lots sold. The expand icon splits it by account")} pulse={mark(incomePeriod, incomeRows.map((r) => r.total))} title={t('Income')}
        lead={<TaxScale value={pr.taxIncomePeriod} first={paidFrom} year={year} today={today} onChange={(p) => setPrefs({ taxIncomePeriod: p })} />} expand={<IncomeTable year={year} columns={incomeColumns} rows={incomeRows} />}>
        {income && <p className="text-xs text-muted" data-income-range>{t('By the day paid, from the transactions; the 1099 boxes are the YTD view')}. {rangeWords(income.from, income.to)}</p>}
        {incomeEmpty && <Empty text={incomeEmpty} name="tax-income" />}
        {/* a past year Fidelity's summary does not have shows no zeros */}
        {!income && past && !empty && nothingTaxed(view.columns.map((c) => c.ytd)) && <p className="text-xs text-muted" data-income-none>{t('Fidelity lists no taxable income of {year} for the shown accounts', { year })}</p>}
        {incomeRows.length > 0 && (income || !past || !empty) && <IncomeList year={year} rows={incomeRows} />}
        {!income && check && <QualifiedLine check={check} />}
      </Card></Placed>
      {pay && <Placed id="pay"><PayCard year={year} today={today} /></Placed>}
    </SummaryColumns>
    </div>
  );
});

/** the tax added: the total big, federal and New Jersey under it, the rates of the next dollar on the right */
function TaxAdded({ view, past, otherStates }: { view: TaxPageView; past: boolean; otherStates: readonly string[] }) {
  const tax = view.tax!;
  const line = (value: number, text: string, hint: string) => (
    <tr title={hint}><td className="num whitespace-nowrap pr-3 text-right">{usd(value)}</td><td className="text-muted">{text}</td></tr>
  );
  return (
    <>
      <p className="text-xs text-muted" data-tax-as-of>
        {past
          ? t('All of {year}, as Fidelity listed it on {day}; an estimate, not tax advice', { year: view.year, day: siteDate(view.income.asOf) })
          : t('YTD as of {day}, before the 1099s; an estimate, not tax advice', { day: siteDate(view.income.asOf) })}
      </p>
      {past && nothingTaxed(view.columns.map((c) => c.ytd)) && <p className="text-xs text-muted" data-tax-none>{t('Fidelity lists no taxable income of {year} for the shown accounts', { year: view.year })}</p>}
      <BalanceHead id="taxes" free value={usd(tax.total)}
        lines={<>
          {line(tax.federal.added, t('Federal'), tax.federal.foreignCredit > 0
            ? t('With the investments minus without them, after a foreign tax credit of {credit}', { credit: usd(tax.federal.foreignCredit) })
            : t('With the investments minus without them'))}
          {line(tax.nj.added, t('New Jersey'), t('With the investments minus without them; New Jersey has no lower rate for dividends or gains and no foreign tax credit'))}
        </>}
        facts={<>
          <FactRow name={t('Effective rate')} hint={t('The tax added divided by the investment income the federal return counts')}>{tax.effectiveRate === null ? DASH : pct(tax.effectiveRate * 100)}</FactRow>
          <FactRow name={t('Ordinary rate')} hint={t('The federal rate of the next dollar of ordinary income: interest, non-qualified dividends, short-term gains')}>{rate(tax.federal.marginalOrdinary)}</FactRow>
          <FactRow name={t('Qualified rate')} hint={t('The federal rate of the next dollar of qualified dividends and long-term gains')}>{rate(tax.federal.preferentialRate)}</FactRow>
          <FactRow name={t('New Jersey rate')} hint={t('The New Jersey rate of the next dollar of any investment income')}>{rate(tax.nj.marginal)}</FactRow>
        </>} />
      {/* a year that is over has no next dollar */}
      {!past && (
        <p className="text-sm" title={t('Federal and New Jersey together, at the brackets the household is in now')} data-next-dollar>
          {t('One more dollar of short-term gain costs {pct}', { pct: rate(tax.nextDollar.shortTerm) })}
        </p>
      )}
      {past && <p className="text-xs text-muted" data-tax-settings-now>{settingsNote(view.year)}</p>}
      {(tax.notes.length > 0 || view.fallback || otherStates.length > 0) && (
        <ul className="flex flex-col gap-1 text-xs text-warn" data-tax-notes>
          {view.fallback && <li>{t('The app has no {year} rules yet: counted with those of {rules}', { year: view.year, rules: view.rulesYear })}</li>}
          {tax.notes.map((n) => <li key={n} data-tax-note={n}>{noteText(n, view.year)}</li>)}
          {otherStates.length > 0 && <li data-tax-note="other-state">{t('ADP withheld income tax of another state too ({names}): the New Jersey credit for it can change with the investments, that is not counted in the New Jersey line', { names: otherStates.join(', ') })}</li>}
        </ul>
      )}
    </>
  );
}

// a room row's words: before the line, or already past it
const ROOM_WORDS = (r: RoomRow): { name: string; past: string; hint: string } => {
  const at = rate(r.rate);
  if (r.key === 'ordinary22') return { name: t('Ordinary income before {rate}', { rate: at }), past: t('Already in the {rate} bracket', { rate: at }), hint: t('Ordinary taxable income (wages after the deduction, interest, non-qualified dividends, short-term gains) left before {line}, where each dollar starts to pay {rate}', { line: usd0(r.line), rate: at }) };
  if (r.key === 'preferential') return { name: t('Qualified dividends and long-term gains at 0%'), past: t('Qualified dividends and long-term gains already pay {rate}', { rate: at }), hint: t('Total taxable income left before {line}: up to it qualified dividends and long-term gains pay 0%, above it {rate}', { line: usd0(r.line), rate: at }) };
  return { name: t('New Jersey before {rate}', { rate: at }), past: t('New Jersey: already at its top rate'), hint: t('New Jersey taxable income left before {line}, where its rate goes up to {rate}', { line: usd0(r.line), rate: at }) };
};

/** three bars: how much of the way to each line is used, the dollars left on the right; a line passed is amber */
function Room({ rows }: { rows: RoomRow[] }) {
  return (
    <div className="flex flex-col gap-3" data-tax-room>
      {rows.map((r) => {
        const w = ROOM_WORDS(r);
        const past = r.left === null || r.left <= 0;
        return (
          <div key={r.key} className="text-sm" title={past ? undefined : w.hint} data-room={r.key}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">{past ? w.past : w.name}</span>
              {!past && <span className="num whitespace-nowrap font-semibold">{t('{left} left', { left: usd0(r.left) })}</span>}
            </div>
            <FillBar className="mt-1" pct={r.used * 100} color={past ? 'var(--warn)' : undefined} name={r.key} />
          </div>
        );
      })}
    </div>
  );
}

/** under the Income lines: the qualified payments the transactions are marked with, quiet when they equal box 1b */
function QualifiedLine({ check }: { check: QualifiedCheck }) {
  const words = { marked: usd(check.marked), box: usd(check.box1b) };
  return (
    <p className={`mt-1 text-xs ${check.holds ? 'text-slate-500 dark:text-slate-400' : 'text-[var(--warn)]'}`} data-qualified-check={check.holds ? 'ok' : 'off'}
      title={t('The payments of the year Fidelity\'s tax info marks qualified, summed from the transactions, against box 1b of its summary')}>
      {check.holds
        ? t('Payments marked qualified: {marked}, as in box 1b', words)
        : t('Payments marked qualified: {marked}, box 1b: {box}. A payment may be split between 1b and 1c, or a read is behind', words)}
    </p>
  );
}

// the names of the Income lines, their tooltip and, where it matters, a short hint under the line
const INCOME_WORDS = (year: string): Record<PeriodIncomeKey, { name: string; hint: string; note?: string }> => {
  const f = rulesFor(year).rules.federal;
  const limit = usd0(f.capitalLossLimit);
  return {
    ordinaryDividends: { name: t('Ordinary dividends'), hint: t('1099-DIV box 1a: qualified and non-qualified together') },
    qualified: { name: t('Qualified'), hint: t('1099-DIV box 1b: taxed at 0, 15 or 20% federally, as ordinary income by New Jersey'), note: t('Only when the shares were held more than 60 days of the 121 around the ex-date') },
    nonQualified: { name: t('Non-qualified'), hint: t('Taxed as ordinary income') },
    unmarked: { name: t('Not marked yet'), hint: t('Dividends the tax info of Fidelity does not list yet as qualified or non-qualified') },
    capGainDistributions: { name: t('Capital gain distributions'), hint: t('1099-DIV box 2a: long-term, whatever the holding period') },
    interest: { name: t('Interest'), hint: t('1099-INT box 1: ordinary income, federal and New Jersey') },
    treasuryInterest: { name: t('Treasury interest'), hint: t('1099-INT box 3: U.S. Treasury interest, federal only'), note: t('Not taxed by New Jersey') },
    otherOrdinary: { name: t('Other income'), hint: t('1099-MISC boxes 2, 3, 8 and 1099-OID boxes 1, 8: ordinary income') },
    shortTerm: { name: t('Realized short-term'), hint: t('Sold within a year: ordinary income') },
    longTerm: { name: t('Realized long-term'), hint: t('Sold after more than a year: 0, 15 or 20% federally'), note: t('A net loss: up to {limit} a year federally, the rest carries over; none for New Jersey', { limit }) },
    foreignTax: { name: t('Foreign tax paid'), hint: t('1099-DIV box 7 and 1099-INT box 6'), note: t('A federal credit only: up to {limit} with no Form 1116', { limit: usd0(f.foreignCreditWithout1116) }) },
    withheld: { name: t('Federal tax withheld'), hint: t('Already paid toward the federal tax') },
    marginInterest: { name: t('Margin interest paid'), hint: t('Deductible only when itemizing; not counted here') },
    section199a: { name: t('Section 199A dividends'), hint: t('1099-DIV box 5: part of the ordinary dividends; 20% of it comes off the federal taxable income') },
  };
};
const QUIET = 'text-slate-400 dark:text-slate-500';
/** why a line of a period has no number */
const noNumber = (key: PeriodIncomeKey): string => (key === 'shortTerm' || key === 'longTerm' ? t('Closed positions are not read for all of this period') : t('Fidelity gives this line for the whole tax year only: pick YTD'));
const quietRow = (total: number | null): boolean => total === null || total === 0;

/** the lines like Fidelity's Tax Info page: the sums of the shown accounts, a zero line dimmed but kept */
function IncomeList({ year, rows }: { year: string; rows: readonly PeriodIncomeRow[] }) {
  const words = INCOME_WORDS(year);
  return (
    <div className="flex flex-col divide-y divide-slate-100 text-sm dark:divide-slate-800" data-tax-income>
      {rows.map((r) => {
        const w = words[r.key];
        return (
          <div key={r.key} className={`py-1.5 ${r.sub ? 'pl-4' : ''} ${quietRow(r.total) ? QUIET : ''}`} title={r.total === null ? noNumber(r.key) : w.hint} data-income-line={r.key} data-zero={r.total === 0 ? '' : undefined}>
            <div className="flex items-baseline justify-between gap-3">
              <span className={`min-w-0 ${r.sub ? 'text-xs' : ''}`}>{w.name}</span>
              <span className={`num whitespace-nowrap ${r.sub ? 'text-xs' : ''}`}>{usd(r.total)}</span>
            </div>
            {w.note && <div className="text-2xs leading-4 text-muted">{w.note}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** ⤢: the same lines with an account a column and the Total last */
function IncomeTable({ year, columns, rows }: { year: string; columns: readonly Account[]; rows: PeriodIncomeRow[] }) {
  const words = INCOME_WORDS(year);
  const cols: (TypedColumn<PeriodIncomeRow> & HeadColumn)[] = [
    { key: 'line', label: t('Line'), text: (r) => words[r.key].name },
    ...columns.map((a, i): TypedColumn<PeriodIncomeRow> & HeadColumn => ({ key: `a${i}`, label: a.name, hint: maskAccount(a.number), text: (r) => usd(r.byAccount[i]), value: (r) => r.byAccount[i], right: true })),
    { key: 'total', label: t('Total'), text: (r) => usd(r.total), value: (r) => r.total, right: true },
  ];
  return (
    <ZoomTable cols={cols} rows={rows} name="tax-income-table" className="w-full whitespace-nowrap text-sm"
      row={(r) => (
        <tr key={r.key} data-row-key={r.key} className={`border-t border-slate-100 dark:border-slate-800 [&>td]:px-2 [&>td]:py-1.5 ${quietRow(r.total) ? QUIET : ''}`} title={r.total === null ? noNumber(r.key) : words[r.key].hint}>
          <td className={`max-sm:whitespace-normal ${r.sub ? '!pl-6' : ''}`}>{words[r.key].name}</td>
          {r.byAccount.map((v, i) => <td key={i} className="num text-right">{usd(v)}</td>)}
          <td className="num text-right font-semibold">{usd(r.total)}</td>
        </tr>
      )} />
  );
}

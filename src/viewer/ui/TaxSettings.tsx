/// <reference lib="esnext" />
import { payOfYear } from '../../shared/adp/workforce';
import { rulesFor } from '../../shared/tax-rules';
import { dataset, workforce } from '../app/data';
import { t } from '../app/i18n';
import { MAX_DEPENDENTS, adpAmount, household, householdFor, saveHousehold, typedAmount, type AdpField } from '../app/tax-household';
import { DEFAULT_HOUSEHOLD } from '../app/taxes';
import { cardYears } from '../app/tax-years';
import { shownYear } from '../app/taxes-page';
import { AdpAmountRow } from './AdpAmountRow';
import { AmountField } from './AmountField';
import { usd0 } from '../app/format';
import { Pills } from './Pills';
import { SettingRow } from './SettingRow';
import { usePrefs, useStore } from './useStore';

// ⚙️ Settings -> Taxes: the household the Fidelity Taxes page counts for (app/tax-household.ts). Each line says where
// its default comes from (owner 2026-12-03: the gross wages, two children counted for New Jersey only, the standard
// deduction); the ADP pay statements of the tax year fill the wages and the pre-tax money unless the owner typed his own
// (owner 2026-12-05), and the spouse's wages have a line of their own. One filing status and one state, shown as text
const DEDUCTIONS = ['standard', 'itemized'] as const;
type DeductionKind = (typeof DEDUCTIONS)[number];

export function TaxSettings() {
  const h = useStore(household);
  const ds = useStore(dataset).ds;
  const pr = usePrefs('taxYear');
  const wf = useStore(workforce);
  const year = shownYear(cardYears(ds?.taxSummary, wf), pr.taxYear);
  const pay = payOfYear(wf, year);
  const view = householdFor(h, pay);
  const adpRow = (f: AdpField, name: string, label: string, text: string) => (
    <AdpAmountRow name={name} label={label} value={view.amounts[f]} source={view.source[f]} adp={view.adp ? view.adp[f] : null} year={year} payDate={pay?.lastPayDate ?? ''}
      onType={(n) => saveHousehold(typedAmount(household.get(), f, n))} onUseAdp={() => saveHousehold(adpAmount(household.get(), f))}>
      {text}
    </AdpAmountRow>
  );
  const d = DEFAULT_HOUSEHOLD;
  // the amounts the lines below name are those of the year the Taxes cards show
  const { rules } = rulesFor(year);
  const kind: DeductionKind = h.deduction.kind;
  const itemized = h.deduction.kind === 'itemized' ? h.deduction.amount : rules.federal.standardDeduction;
  const dedName = { standard: t('Standard'), itemized: t('Itemized') } as const;
  return (
    <div className="flex flex-col gap-4" data-tax-settings>
      <SettingRow control={<span className="flex items-center gap-2"><span className="w-32 flex-none text-xs font-medium text-slate-700 dark:text-slate-200">{t('Filing')}</span><span className="text-xs font-semibold" data-tax-filing>{t('Married filing jointly, New Jersey')}</span></span>}>
        {t('The only filing status and state the Taxes page counts for now')}
      </SettingRow>
      {adpRow('grossWages', 'gross', t('Gross wages'), t('Your wages for the year before anything is taken out; with the other household wages below they are the household\'s wages. Default {amount}: your own estimate of both of you, until the ADP pay statements bring yours', { amount: usd0(d.grossWages) }))}
      <SettingRow control={<AmountField name="otherWages" label={t('Other household wages')} value={h.otherWages} onSave={(n) => saveHousehold({ otherWages: n })} />}>
        {t('Wages of the household that are not in ADP (your spouse\'s), before anything is taken out: added to the gross wages. Default 0')}
      </SettingRow>
      {adpRow('pretax401k', '401k', t('Pre-tax 401(k)'), t('Your pre-tax 401(k) contributions of the year: they lower the federal and New Jersey wages. Default 0'))}
      {adpRow('otherPretax', 'other', t('Other pre-tax'), t('Health, dental, HSA, FSA and commuter money taken before tax: lowers the federal wages only, New Jersey taxes it. Default 0'))}
      <SettingRow control={<AmountField name="dependents" label={t('NJ dependents')} value={h.njDependents} integer max={MAX_DEPENDENTS} onSave={(n) => saveHousehold({ njDependents: n })} />}>
        {t('Children and other dependents: {each} each off New Jersey taxable income; left out federally (the child tax credit lowers the bill, not what the investments add). Default {n}: your children', { each: usd0(rules.nj.exemptionPerDependent), n: d.njDependents })}
      </SettingRow>
      <SettingRow control={<AmountField name="children" label={t('Children under 17')} value={h.children} integer max={MAX_DEPENDENTS} onSave={(n) => saveHousehold({ children: n })} />}>
        {t('For the federal child tax credit in the Total Tax Summary: {each} a child, lowered above {from} of income; the part the tax does not use is refunded up to {refundable} a child. Default: the NJ dependents', { each: usd0(rules.federal.childCredit.perChild), from: usd0(rules.federal.childCredit.phaseOutFrom), refundable: usd0(rules.federal.childCredit.refundablePerChild) })}
      </SettingRow>
      <SettingRow control={(
        <span className="flex flex-wrap items-center gap-2">
          <span className="w-32 flex-none text-xs font-medium text-slate-700 dark:text-slate-200">{t('Deduction')}</span>
          <Pills items={DEDUCTIONS} value={kind} label={t('Deduction')} labelOf={(k) => dedName[k]}
            onChange={(k) => saveHousehold({ deduction: k === 'standard' ? { kind: 'standard' } : { kind: 'itemized', amount: itemized } })} />
        </span>
      )}>
        {t('Federal: the standard deduction of {year} is {amount}, or your itemized total. Default standard', { year: rules.year, amount: usd0(rules.federal.standardDeduction) })}
      </SettingRow>
      {h.deduction.kind === 'itemized' && (
        <SettingRow control={<AmountField name="itemized" label={t('Itemized total')} value={h.deduction.amount} onSave={(n) => saveHousehold({ deduction: { kind: 'itemized', amount: n } })} />}>
          {t('Mortgage interest, state and property taxes up to the cap, gifts to charity: the total of Schedule A')}
        </SettingRow>
      )}
    </div>
  );
}

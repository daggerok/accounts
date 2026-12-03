/// <reference lib="esnext" />
import { RULES_2026 } from '../../shared/tax-rules-2026';
import { t } from '../app/i18n';
import { MAX_DEPENDENTS, household, saveHousehold } from '../app/tax-household';
import { DEFAULT_HOUSEHOLD } from '../app/taxes';
import { AmountField } from './AmountField';
import { usd0 } from './format';
import { Pills } from './Pills';
import { SettingRow } from './SettingRow';
import { useStore } from './useStore';

// ⚙️ Settings -> Taxes: the household the Fidelity Taxes page counts for (app/tax-household.ts). Each line says where
// its default comes from (owner 2026-12-03: the gross wages, two children counted for New Jersey only, the standard
// deduction); the ADP pay statements replace the guesses later. One filing status and one state, shown as text
const DEDUCTIONS = ['standard', 'itemized'] as const;
type DeductionKind = (typeof DEDUCTIONS)[number];

export function TaxSettings() {
  const h = useStore(household);
  const d = DEFAULT_HOUSEHOLD;
  const rules = RULES_2026;
  const kind: DeductionKind = h.deduction.kind;
  const itemized = h.deduction.kind === 'itemized' ? h.deduction.amount : rules.federal.standardDeduction;
  const dedName = { standard: t('Standard'), itemized: t('Itemized') } as const;
  return (
    <div className="flex flex-col gap-4" data-tax-settings>
      <SettingRow control={<span className="flex items-center gap-2"><span className="w-32 flex-none text-xs font-medium text-slate-700 dark:text-slate-200">{t('Filing')}</span><span className="text-xs font-semibold" data-tax-filing>{t('Married filing jointly, New Jersey')}</span></span>}>
        {t('The only filing status and state the Taxes page counts for now')}
      </SettingRow>
      <SettingRow control={<AmountField name="gross" label={t('Gross wages')} value={h.grossWages} onSave={(n) => saveHousehold({ grossWages: n })} />}>
        {t('Wages of the household for the year, both of you, before anything is taken out. Default {amount}: your own estimate; the ADP pay statements replace it later', { amount: usd0(d.grossWages) })}
      </SettingRow>
      <SettingRow control={<AmountField name="401k" label={t('Pre-tax 401(k)')} value={h.pretax401k} onSave={(n) => saveHousehold({ pretax401k: n })} />}>
        {t('Your pre-tax 401(k) contributions of the year: they lower the federal and New Jersey wages. Default 0')}
      </SettingRow>
      <SettingRow control={<AmountField name="other" label={t('Other pre-tax')} value={h.otherPretax} onSave={(n) => saveHousehold({ otherPretax: n })} />}>
        {t('Health, dental, HSA, FSA and commuter money taken before tax: lowers the federal wages only, New Jersey taxes it. Default 0')}
      </SettingRow>
      <SettingRow control={<AmountField name="dependents" label={t('NJ dependents')} value={h.njDependents} integer max={MAX_DEPENDENTS} onSave={(n) => saveHousehold({ njDependents: n })} />}>
        {t('Children and other dependents: {each} each off New Jersey taxable income; left out federally (the child tax credit lowers the bill, not what the investments add). Default {n}: your children', { each: usd0(rules.nj.exemptionPerDependent), n: d.njDependents })}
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

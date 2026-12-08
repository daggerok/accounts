/// <reference lib="esnext" />
import { t } from '../app/i18n';
import type { AmountSource } from '../app/tax-household';
import { AmountField } from './AmountField';
import { siteDate, usd0 } from '../app/format';
import { SettingRow } from './SettingRow';

// One amount of ⚙️ Settings -> Taxes that the ADP pay statements fill (rules/reusable-components.md: the gross wages,
// the pre-tax 401(k) and the other pre-tax money): the box, what the line is for, and where the number comes from. ADP's
// number shows unless the owner typed his own; then "Use ADP" brings ADP's back (app/tax-household.ts householdFor)
export function AdpAmountRow({ name, label, value, source, adp, year, payDate, onType, onUseAdp, children }: {
  name: string; label: string; value: number; source: AmountSource; adp: number | null; year: string; payDate: string;
  onType: (n: number) => void; onUseAdp: () => void; children: React.ReactNode;
}) {
  return (
    <SettingRow control={<AmountField name={name} label={label} value={value} onSave={onType} />}>
      <span className="block">{children}</span>
      {source === 'adp' && (
        <span className="mt-1 block font-medium text-emerald-700 dark:text-emerald-300" data-amount-source="adp">
          {t('From ADP pay statements of {year}, YTD to {date}', { year, date: siteDate(payDate) })}
        </span>
      )}
      {source === 'typed' && adp !== null && (
        <span className="mt-1 flex flex-wrap items-center gap-2" data-amount-source="typed">
          <span>{t('Your own number; ADP pay statements of {year} say {amount}, YTD to {date}', { year, amount: usd0(adp), date: siteDate(payDate) })}</span>
          <button type="button" className="btn sm" data-use-adp={name} onClick={onUseAdp}>{t('Use ADP')}</button>
        </span>
      )}
    </SettingRow>
  );
}

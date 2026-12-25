/// <reference lib="esnext" />
import { rulesFor } from '../../shared/tax-rules';
import { t } from '../app/i18n';
import type { TaxNote } from '../app/taxes';
import type { PayGap } from '../app/tax-years';
import { rate, usd0 } from '../app/format';

// The reasons a tax estimate may be off, in words: one text for the Fidelity Taxes card and the Total Tax Summary
export const noteText = (note: TaxNote, year: string): string => {
  const f = rulesFor(year).rules.federal;
  return note === 'form-1116'
    ? t('Foreign tax paid is over {limit}: the credit is counted up to {limit}, more needs Form 1116', { limit: usd0(f.foreignCreditWithout1116) })
    : t('Wages and investment income are over {limit}: the {rate} net investment income tax may apply, it is not counted here', { limit: usd0(f.niitThreshold), rate: rate(f.niitRate) });
};

/** what a past year lacks for its tax (app/tax-years.ts) */
export const gapText = (gap: PayGap, year: string): string => (gap.kind === 'no-pay'
  ? t('No ADP pay statement of {year}: its wages are not known, so no tax is counted', { year })
  : t('ADP has pay dates of {year}: {n}, another year has {usual}. The wages of the rest of {year} are missing, so no tax is counted', { year, n: gap.n, usual: gap.usual }));

/** the household of ⚙️ Settings has no years: said on a past one */
export const settingsNote = (year: string): string => t('The deduction, the children, the dependents and the amounts typed in ⚙️ Settings (Taxes) are the ones set now, counted for {year} too', { year });

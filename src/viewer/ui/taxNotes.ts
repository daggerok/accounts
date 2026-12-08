/// <reference lib="esnext" />
import { rulesFor } from '../../shared/tax-rules-2026';
import { t } from '../app/i18n';
import type { TaxNote } from '../app/taxes';
import { rate, usd0 } from '../app/format';

// The reasons a tax estimate may be off, in words: one text for the Fidelity Taxes card and the Total Tax Summary
export const noteText = (note: TaxNote, year: string): string => {
  const f = rulesFor(year).rules.federal;
  return note === 'form-1116'
    ? t('Foreign tax paid is over {limit}: the credit is counted up to {limit}, more needs Form 1116', { limit: usd0(f.foreignCreditWithout1116) })
    : t('Wages and investment income are over {limit}: the {rate} net investment income tax may apply, it is not counted here', { limit: usd0(f.niitThreshold), rate: rate(f.niitRate) });
};

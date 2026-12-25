/// <reference lib="esnext" />
import { rulesFor } from '../../shared/tax-rules';
import { t } from '../app/i18n';
import type { TaxNote } from '../app/taxes';
import type { PayGap } from '../app/tax-years';
import { rate, siteDate, usd0 } from '../app/format';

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
  : gap.kind === 'ends-early'
    ? t('The last ADP pay statement read of {year} is of {day}: the wages of the rest of {year} are missing, so no tax is counted', { year, day: siteDate(gap.day) })
    : t('The year-to-date wages of the ADP pay statement of {day} differ from the W-2 of {year} by more than 1%: they may not cover the whole year, so no tax is counted', { year, day: siteDate(gap.day) }));

/** a past year ADP lists too few pay dates of, known from its year-end statement */
export const yearEndText = (c: { n: number; day: string; w2: boolean }, year: string): string => {
  const words = { year, n: c.n, day: siteDate(c.day) };
  return c.w2
    ? t('{year} is over. Pay dates of {year} in ADP: {n}; the wages and the withholding are the year-to-date amounts of the statement of {day}, its federal wages agree with the W-2 within 1%. Pay of another employer is not in them', words)
    : t('{year} is over. Pay dates of {year} in ADP: {n}; the wages and the withholding are the year-to-date amounts of the statement of {day}, ADP lists no W-2 to compare them with. Pay of another employer is not in them', words);
};

/** why New Jersey is not counted: the ADP lines of another state's income tax (app/pay-taxes.ts otherStateLines) */
export const otherStateText = (names: readonly string[], year: string): string =>
  t("New Jersey is not counted for {year}: ADP withheld income tax of another state too ({names}), and that is not paid toward the New Jersey tax. New Jersey may give a credit for the tax of the other state (Schedule NJ-COJ); it needs the income and the tax of that state's own return, which ADP does not have", { year, names: names.join(', ') });

/** the household of ⚙️ Settings has no years: said on a past one */
export const settingsNote = (year: string): string => t('The deduction, the children, the dependents and the amounts typed in ⚙️ Settings (Taxes) are the ones set now, counted for {year} too', { year });

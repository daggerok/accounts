/// <reference lib="esnext" />
import { cashLeft, type PayLine } from '../app/activity';
import { t } from '../app/i18n';
import type { TaxTone } from '../app/qualified';
import { TONE_CLASS } from './taxTone';
import { usd } from './format';

/**
 * "Cash: $0.05" under DRIP $ or in the no-DRIP cell of an Activity payment: what it added to the account as cash after
 * the DRIP (app/activity.ts cashLeft), only from a cent, in the tax color of the payment. The foreign tax and the ADR fee
 * withheld are not shown on the line (owner 2026-12-07: "taxes values itself are not needed here", "Cash I wanted to
 * see if we have some leftover, so how much it will be added as a cache after DRIPs"); the totals line keeps them
 */
export function CashLeft({ line, tone }: { line: Pick<PayLine, 'amount' | 'drip' | 'pending' | 'foreignTax' | 'fee'>; tone: TaxTone }) {
  const cash = cashLeft(line);
  return cash > 0 ? <span className={`block text-xs font-normal ${TONE_CLASS[tone]}`} data-cash-left data-tone={tone}>{t('Cash: {usd}', { usd: usd(cash) })}</span> : null;
}

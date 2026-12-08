/// <reference lib="esnext" />
import { payNotes, type PayLine, type PayNote } from '../app/activity';
import { t } from '../app/i18n';
import type { TaxTone } from '../app/qualified';
import { TONE_CLASS } from './taxTone';
import { usd } from '../app/format';

const TEXT: Record<PayNote['part'], string> = { cash: 'Cash: {usd}', foreignTax: '-{usd} foreign taxes', fee: '-{usd} ADR fee' };
const DATA: Record<PayNote['part'], string> = { cash: 'cash-left', foreignTax: 'foreign-tax', fee: 'adr-fee' };

/**
 * Under DRIP $ or in the no-DRIP cell of an Activity payment, one a line (app/activity.ts payNotes): "Cash: $0.05",
 * then "-$0.01 foreign taxes" or "-$0.03 ADR fee" only when Fidelity withheld them, in the tax color of the payment
 */
export function PayNotes({ line, tone }: { line: Pick<PayLine, 'amount' | 'drip' | 'pending' | 'foreignTax' | 'fee'>; tone: TaxTone }) {
  return (
    <>
      {payNotes(line).map((n) => (
        <span key={n.part} className={`block text-xs font-normal ${TONE_CLASS[tone]}`} data-pay-note={DATA[n.part]} data-tone={tone}>
          {t(TEXT[n.part], { usd: usd(n.usd) })}
        </span>
      ))}
    </>
  );
}

/// <reference lib="esnext" />
import { payNotes, type PayLine, type PayNote } from '../app/activity';
import { t } from '../app/i18n';
import type { TaxTone } from '../app/qualified';
import { TONE_CLASS } from './taxTone';
import { usd } from './format';

const TEXT: Record<PayNote['part'], string> = { cash: 'Cash: {usd}', foreignTax: 'Foreign tax: {usd}', fee: 'ADR fee: {usd}' };
const DATA: Record<PayNote['part'], string> = { cash: 'cash-left', foreignTax: 'foreign-tax', fee: 'adr-fee' };

/**
 * The notes of one Activity payment (app/activity.ts payNotes), one a line, right-aligned by the cell: under DRIP $ or in
 * the no-DRIP cell. `tone`: the tax color of the payment, the notes are parts of it (owner 2026-12-07: "why its not in
 * agreed color? in this case cash and foreign taxes are ordinary income, right?")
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

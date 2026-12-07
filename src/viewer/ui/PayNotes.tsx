/// <reference lib="esnext" />
import { payNotes, type PayLine, type PayNote } from '../app/activity';
import { t } from '../app/i18n';
import { usd } from './format';

const TEXT: Record<PayNote['part'], string> = { cash: 'Cash: {usd}', foreignTax: 'Foreign tax: {usd}', fee: 'ADR fee: {usd}' };
const DATA: Record<PayNote['part'], string> = { cash: 'cash-left', foreignTax: 'foreign-tax', fee: 'adr-fee' };

/** the notes of one Activity payment (app/activity.ts payNotes), one a line, right-aligned by the cell: under DRIP $ or in the no-DRIP cell */
export function PayNotes({ line }: { line: Pick<PayLine, 'amount' | 'drip' | 'pending' | 'foreignTax' | 'fee'> }) {
  return (
    <>
      {payNotes(line).map((n) => (
        <span key={n.part} className="block text-xs font-normal text-slate-500 dark:text-slate-400" data-pay-note={DATA[n.part]}>
          {t(TEXT[n.part], { usd: usd(n.usd) })}
        </span>
      ))}
    </>
  );
}

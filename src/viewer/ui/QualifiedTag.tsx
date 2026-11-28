import type { QualifiedOf } from '../../shared/tax';
import { t } from '../app/i18n';
import { qualifiedHint, symbolQualified } from '../app/qualified';

// How a ticker's dividends were taxed this year, a small word after it (owner 2026-11-28): qualified in the gain
// colour, non-qualified quiet, a mix says how many. Nothing while Fidelity's tax info lists no payment of it
export function QualifiedTag({ symbol, of, className = '' }: { symbol: string; of: QualifiedOf | undefined; className?: string }) {
  if (!of) return null;
  return (
    <span className={`whitespace-nowrap text-xs ${of.kind === 'yes' ? 'text-[var(--gain)]' : 'text-slate-500 dark:text-slate-400'} ${className}`} title={qualifiedHint(symbol, of, t)} data-qualified={of.kind}>
      {symbolQualified(of, t).toLowerCase()}
    </span>
  );
}

/// <reference lib="esnext" />
import { signedPct, tone } from '../app/format';
import { t } from '../app/i18n';

// A big number with its name and a line under it (rules/reusable-components.md): the Yield and Dividends cards of the
// Dividends analytics page, the totals of the Future payments and Dividends received cards. `change`: percent against
// the same span before in the gain or loss colour; null shows "--" under a "vs" line. No `label` where the card's head already says it (its period pills)
export function DivStat({ label, value, sub, change, name, className = 'min-w-0' }: { label?: string; value: React.ReactNode; sub?: React.ReactNode; change?: number | null; name: string; className?: string }) {
  return (
    <div className={className} data-div-stat={name}>
      {label !== undefined && <div className="text-xs text-muted">{label}</div>}
      <div className="num text-lg font-semibold sm:text-2xl">{value}</div>
      {change !== undefined && <div className={`num text-xs ${tone(change)}`} title={t('Against the same span a year or a month earlier; "--" while the transactions history does not reach that far back')}>{signedPct(change)}</div>}
      {sub !== undefined && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}

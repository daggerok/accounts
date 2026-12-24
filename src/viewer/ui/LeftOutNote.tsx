import { leftByReason, leftNames, type LeftOut } from '../app/closed-trader';
import { t } from '../app/i18n';

// How many closed positions are not in the totals beside it, a line for each reason (page Closed, Display sold of Holdings
// performance): the lots are not read yet, or Fidelity gives none and opening its page does not help. Hover names them
export function LeftOutNote({ left }: { left: readonly LeftOut[] }) {
  const { pending, noLots } = leftByReason(left);
  if (!left.length) return null;
  return (
    <div className="text-xs text-muted" data-left-out>
      {pending.length > 0 && <div><span title={leftNames(pending)} data-left-pending>{t('Not in the totals, their lots and sale days are not read yet: {n}. Open Fidelity Positions once', { n: pending.length })}</span></div>}
      {noLots.length > 0 && <div><span title={leftNames(noLots)} data-left-nolots>{t('Not in the totals, Fidelity gives no lots and no sale days for them: {n}', { n: noLots.length })}</span></div>}
    </div>
  );
}

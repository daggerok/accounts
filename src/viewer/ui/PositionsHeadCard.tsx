import { t } from '../app/i18n';
import type { Kind, KindCounts } from '../app/derive';
import { Card } from './Card';
import { KindFilter } from './KindFilter';

// The head card of Positions (owner 2026-12-16): the title, how many securities, funds and stocks the shown accounts
// hold, and Funds and Stocks on the right, which choose what the table lists. It only draws: Card and .card give the
// padding, the height and the sizes
export function PositionsHeadCard({ counts, kind, onChange }: { counts: KindCounts; kind: Kind; onChange: (k: Kind) => void }) {
  return (
    <Card id="positions-head" title={t('Positions')}
      lead={<span className="text-sm text-muted" data-positions-count>{t('{n} securities: {funds} funds, {stocks} stocks', { n: counts.all, funds: counts.fund, stocks: counts.stock })}</span>}
      tools={<KindFilter value={kind} label={t('Positions of')} title={t('Funds and Stocks choose which securities Positions lists, with any filter or screen. Both on or both off: every security')} onChange={onChange} />}>
      {null}
    </Card>
  );
}

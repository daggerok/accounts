import { t } from '../app/i18n';
import type { Kind, KindCounts } from '../app/derive';
import { Card } from './Card';
import { KindFilter } from './KindFilter';
import { Toggle } from './Toggle';

// The head card of Positions (owner 2026-12-16): the title, how many securities, funds and stocks the shown accounts
// hold, and Funds and Stocks on the right, which choose what the table lists, and All | Last trading day (owner 2026-12-19), which keeps the positions bought or sold on the last trading day (Friday's on a weekend). It only draws: Card and .card give the
// padding, the height and the sizes
export function PositionsHeadCard({ counts, kind, onChange, tradedToday, onTradedToday }: { counts: KindCounts; kind: Kind; onChange: (k: Kind) => void; tradedToday: boolean; onTradedToday: (on: boolean) => void }) {
  return (
    <Card id="positions-head" title={t('Positions')}
      lead={<span className="text-sm text-muted" data-positions-count>{t('{n} securities: {funds} funds, {stocks} stocks', { n: counts.all, funds: counts.fund, stocks: counts.stock })}</span>}
      tools={<>
        <Toggle value={tradedToday ? 'today' : 'all'} label={t('Last trading day')} cell="px-2.5" onChange={(v) => onTradedToday(v === 'today')}
          a={{ value: 'all', text: t('All'), title: t('Showing every position. Click to list only the positions bought or sold on the last trading day') }}
          b={{ value: 'today', text: t('Last trading day'), title: t('Showing only the positions bought or sold on the last trading day. Click to list every position') }} />
        <KindFilter value={kind} label={t('Positions of')} title={t('Funds and Stocks choose which securities Positions lists, with any filter or screen. Both on or both off: every security')} onChange={onChange} />
      </>}>
      {null}
    </Card>
  );
}

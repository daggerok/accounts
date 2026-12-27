import { t } from '../app/i18n';
import type { Kind, KindCounts } from '../app/derive';
import { CardHead } from './CardHead';
import { KindFilter } from './KindFilter';
import { QualityGuideButton } from './QualityGuideButton';
import { Switch } from './Switch';
import { Toggle } from './Toggle';
import { PHONE_QUERY, useMedia } from './useMedia';

/** The switch's visible name: shorter on a phone, where two halves of the long Russian one are wider than the card. The
 * full words stay in the accessible name and the tooltips */
export const lastDayName = (phone: boolean): string => (phone ? t('Last day') : t('Last trading day'));

// The head card of Positions (owner 2026-12-16): the title, how many securities, funds and stocks the shown accounts
// hold, and Funds and Stocks on the right, which choose what the table lists, and All | Last trading day (owner 2026-12-19), which keeps the positions bought or sold on the last trading day (Friday's on a weekend). It only draws the head line (CardHead, like Watchlist, Closed and Income): the card around it is Positions' own, so the
// title and the table share one card (owner 2026-12-19: no extra panel, the heading sits above the table on the same page)
export function PositionsHeadCard({ counts, kind, onChange, tradedToday, onTradedToday, soldToday, onSoldToday }: { counts: KindCounts; kind: Kind; onChange: (k: Kind) => void; tradedToday: boolean; onTradedToday: (on: boolean) => void; soldToday: boolean; onSoldToday: (on: boolean) => void }) {
  const phone = useMedia(PHONE_QUERY);
  return (
    <div data-card="positions-head"><CardHead title={t('Positions')} hint={t('Every position of the shown accounts, a block per account with cash and totals. Funds and Stocks choose what is listed; sort and filter by the column heads, the icon by Symbol chooses the columns')}
      lead={<span className="text-sm text-muted" data-positions-count>{t('{n} securities: {funds} funds, {stocks} stocks', { n: counts.all, funds: counts.fund, stocks: counts.stock })}</span>}
      tools={<>
        <QualityGuideButton />
        <Toggle value={tradedToday ? 'today' : 'all'} label={t('Last trading day')} cell="px-2 sm:px-2.5" onChange={(v) => onTradedToday(v === 'today')}
          a={{ value: 'all', text: t('All'), title: t('Showing every position. Click to list only the positions bought or sold on the last trading day') }}
          b={{ value: 'today', text: lastDayName(phone), title: t('Showing only the positions bought or sold on the last trading day. Click to list every position') }} />
        {tradedToday && <Switch checked={soldToday} onChange={onSoldToday} className="text-xs text-muted"
          title={t('Also lists the tickers you sold completely on the last trading day. For example, you sold all 10 shares of AAA: its row stays, on a reddish background, with the price and value at the close before the sale and the shares and cost you had; what is not known shows --. These rows are in no total. Click to switch it on or off')}>{phone ? t('+ sold') : t('Sold out')}</Switch>}
        <KindFilter value={kind} label={t('Positions of')} title={t('Funds and Stocks choose which securities Positions lists, with any filter or screen. Both on or both off: every security')} onChange={onChange} />
      </>} /></div>
  );
}

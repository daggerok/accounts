/// <reference lib="esnext" />
import type { Kind } from '../app/derive';
import { DIV_CHIPS, DIV_WHEN, DIV_WINDOWS, PAST_WINDOWS, divChips, divSizeOf, divSortSummary, setDivSize, toggleDivChip, type DivChip, type DivSize, type DivSort, type DivWhen, type DivWindow, type PastWindow } from '../app/dividends';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { FoldPills } from './FoldPills';
import { HeadGroup } from './HeadGroup';
import { SortGlyph } from './icons';
import { KindFilter } from './KindFilter';
import { OrderPills, Pills } from './Pills';
import { Toggle } from './Toggle';

// The controls of the Upcoming card (ui/Summary.tsx), placed for the screen. From sm up as before: the mode and Funds
// Stocks after the title, % $ by ⤢, the period and the order chips on a line of the body. On a phone three lines (plan
// upcoming-card-layout): the period as a fold chip after the title; the mode over the whole width; Funds Stocks at the
// left and the order, with its % $, as a fold chip at the right
export interface UpcomingChoice { when: DivWhen; window: DivWindow; pastWindow: PastWindow; of: Kind; sorts: DivSort[]; size: DivSize }
export interface UpcomingSlots { lead: React.ReactNode; tools: React.ReactNode; line: (className: string) => React.ReactNode }

export function upcomingControls(c: UpcomingChoice, phone: boolean): UpcomingSlots {
  const past = c.when === 'past';
  const earn = c.when === 'earnings';
  const chipName: Record<DivChip, string> = { size: t('Dividends'), frequency: t('Frequency'), exDate: t('Ex. date'), payDate: t('Payout date') };
  const windowLabel = past ? t('Dividends since') : earn ? t('Earnings dates until') : t('Ex-dividend dates until');
  const when = <Pills fill={phone} items={DIV_WHEN} value={c.when} label={t('Kind of upcoming events')} labelOf={(w) => (w === 'past' ? t('Paid dividends') : w === 'earnings' ? t('Earnings') : t('Dividends'))}
    onChange={(w) => animate(() => setPrefs({ dividendsWhen: w }))} />;
  const period = past
    ? <Pills items={PAST_WINDOWS} value={c.pastWindow} label={windowLabel} labelOf={(w) => w} onChange={(w) => animate(() => setPrefs({ dividendsPastWindow: w }))} />
    : <Pills items={DIV_WINDOWS} value={c.window} label={windowLabel} labelOf={(w) => w} onChange={(w) => animate(() => setPrefs({ dividendsWindow: w }))} />;
  const kind = <KindFilter value={c.of} label={t('Ex-dividend dates of')} onChange={(v) => animate(() => setPrefs({ dividendsOf: v }))} />;
  const unit = earn ? undefined : <Toggle value={divSizeOf(c.sorts, c.size) === 'yield' ? 'pct' : 'usd'} label={t('Dividends in')} a={{ value: 'pct', text: '%', title: t('Dividends in %') }} b={{ value: 'usd', text: '$', title: t('Dividends in $') }}
    onChange={(v) => animate(() => { const k = v === 'pct' ? 'yield' : 'payout'; const p = prefs.get(); setPrefs({ dividendsSize: k, dividendsSort: setDivSize(p.dividendsSort, k) }); })} />;
  const order = (className: string) => (earn ? null : <OrderPills items={DIV_CHIPS} value={divChips(c.sorts)} label={t('Sort dividends by')} labelOf={(k) => chipName[k]} className={className}
    onToggle={(k) => animate(() => { const p = prefs.get(); setPrefs({ dividendsSort: toggleDivChip(p.dividendsSort, k, divSizeOf(p.dividendsSort, p.dividendsSize)) }); })} />);
  if (!phone) {
    return {
      lead: <>{when}<HeadGroup place="middle" name="div-of">{kind}</HeadGroup></>,
      tools: unit,
      line: (className) => (
        <div className={`flex flex-wrap items-center justify-between gap-2 ${className}`} data-div-order>
          <div className="flex flex-wrap items-center gap-2" data-div-when>{period}</div>
          {order('ml-auto justify-end')}
        </div>
      ),
    };
  }
  const sort = divSortSummary(c.sorts, (k) => chipName[k]);
  return {
    lead: <HeadGroup place="middle" phone="title" name="div-window"><FoldPills name="div-window" label={windowLabel} summary={past ? c.pastWindow : c.window} side="right" closeOnPick>{period}</FoldPills></HeadGroup>,
    tools: undefined,
    line: (className) => (
      <div className={`flex w-full flex-col gap-2 ${className}`} data-div-controls>
        {when}
        <div className="flex items-center justify-between gap-2" data-div-order>
          {kind}
          {!earn && <FoldPills name="div-sort" label={t('Sort dividends by')} summary={sort.short} hint={sort.full} icon={<SortGlyph />} side="left">{order('')}{unit}</FoldPills>}
        </div>
      </div>
    ),
  };
}

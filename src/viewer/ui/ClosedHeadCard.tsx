import { signedUsd, tone } from '../app/format';
import type { Kind } from '../app/derive';
import { t } from '../app/i18n';
import type { ClosedTotals, LeftOut } from '../app/closed-trader';
import { CardHead } from './CardHead';
import { KindFilter } from './KindFilter';
import { LeftOutNote } from './LeftOutNote';
import { FilterIcon, SearchIcon } from './icons';
import { ExportButton } from './ExportButton';
import { TimeframeMenu } from './TimeframeMenu';

// The head card of Closed (owner 2026-12-19, like Trader+ Closed Positions): the title and how many positions the timeframe
// closed, and in the one head line (owner 2026-12-19) the filter icon, the search box, the Timeframe dropdown (ui/TimeframeMenu.tsx) and
// the count right after the title, Funds and Stocks and then Export at the right end (owner 2026-12-24); the line "Total realized G/L, Short-term
// G/L, Long-term G/L" in green or red comes under it, then how many positions are
// not in it (ui/LeftOutNote.tsx). It only draws
const Money = ({ label, v, attr }: { label: string; v: number; attr: string }) => <span>{label} <span className={`num font-medium ${tone(v)}`} {...{ [attr]: true }}>{signedUsd(v)}</span></span>;

export function ClosedHeadCard({ count, totals, left, kind, onKind, query, onQuery, frame, from, to, today, onFrame, onRange, onExport }: {
  count: number; totals: ClosedTotals; left: readonly LeftOut[]; kind: Kind; onKind: (k: Kind) => void; query: string; onQuery: (q: string) => void;
  frame: string; from: string; to: string; today: string; onFrame: (f: string) => void; onRange: (from: string, to: string) => void; onExport: () => void;
}) {
  return (
    <>
      <CardHead title={t('Closed')} hint={t('The positions you closed in the chosen period, with the total short-term and long-term gain. Open a line to see its lots')}
        lead={<>
          <span className="h-4 w-4 text-muted" aria-hidden><FilterIcon /></span>
          <label className="flex h-7 items-center gap-1.5 rounded-md border border-slate-300 px-2 text-xs dark:border-slate-600">
            <span className="h-3.5 w-3.5 text-muted" aria-hidden><SearchIcon /></span>
            <input type="search" value={query} onChange={(e) => onQuery(e.target.value)} placeholder={t('Search')} aria-label={t('Search')} className="tap-text w-32 bg-transparent outline-none" data-closed-search />
          </label>
          <TimeframeMenu frame={frame} from={from} to={to} today={today} onFrame={onFrame} onRange={onRange} />
          <span className="text-sm text-muted" data-closed-count>{t('Positions: {n}', { n: count })}</span>
        </>}
        tools={<>
          <KindFilter value={kind} label={t('Closed of')} title={t('Funds and Stocks choose which closed securities are listed; the kind comes from Positions, so a security no account holds any more shows only with both chips on or both off')} onChange={onKind} />
          <ExportButton onClick={onExport} name="closed" />
        </>} />
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm" data-closed-line>
        <Money label={t('Total realized G/L')} v={totals.total} attr="data-closed-total" />
        <Money label={t('Short-term G/L')} v={totals.shortTerm} attr="data-closed-short" />
        <Money label={t('Long-term G/L')} v={totals.longTerm} attr="data-closed-long" />
      </p>
      <LeftOutNote left={left} />
    </>
  );
}

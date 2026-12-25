/// <reference lib="esnext" />
import type { SoldRow, SoldView } from '../app/sold-holdings';
import { signedUsd, siteDate, usd } from '../app/format';
import { t } from '../app/i18n';
import { sum } from '../app/derive';
import { DataTable, type DataColumn } from './DataTable';
import { Empty } from './Empty';
import { GainLoss } from './GainLoss';
import { LeftOutNote } from './LeftOutNote';
import { SCRIPT_WITH_REALIZED } from './realized-parts';
import { useTypedTable } from './useTypedTable';
import { TickerText } from './TickerText';
import { useMemoWords } from './memoWords';
import { watchScrollFade } from '../app/scroll-fade';

// The securities sold in full under the map of Holdings performance (app/sold-holdings.ts), shown by Display sold: a list,
// because a sold security has no value now and so no area on the map. Gain comes right after the name: in the half-width card
// and on a phone the last columns are reached by a sideways scroll
const COLS = (): DataColumn<SoldRow>[] => [
  { key: 'name', label: t('Name'), text: (r) => `${r.name} ${r.description}`.trim(), className: 'max-w-[12rem]', cell: (r) => <><div className="truncate">{r.description ? <TickerText symbol={r.name} /> : r.name}</div>{r.description && <div className="truncate text-xs text-muted">{r.description}</div>}</> },
  { key: 'gain', label: t('Gain'), text: (r) => signedUsd(r.gain), value: (r) => r.gain, right: true, cell: (r) => <GainLoss usd={r.gain} pct={r.pct} /> },
  { key: 'sold', label: t('Last sale'), text: (r) => siteDate(r.sold) },
  { key: 'cost', label: t('Cost basis'), text: (r) => usd(r.cost), value: (r) => r.cost, right: true },
  { key: 'proceeds', label: t('Proceeds'), text: (r) => usd(r.proceeds), value: (r) => r.proceeds, right: true },
];

export function SoldHoldings({ view, read }: { view: SoldView; read: boolean }) {
  const cols = useMemoWords(() => COLS(), []);
  const table = useTypedTable(cols, view.rows, null, 'growth-sold');
  const gain = sum(view.rows, (r) => r.gain);
  const cost = sum(view.rows, (r) => r.cost);
  return (
    <div className="flex flex-col gap-2" data-sold>
      <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
        <span className="font-semibold">{t('Sold in full')}</span>
        {view.rows.length > 0 && <span data-sold-total><GainLoss usd={gain} pct={cost > 0 ? (gain / cost) * 100 : null} /></span>}
      </div>
      {!read ? <Empty text={t('Update the script to {version} and open Fidelity Positions once', { version: SCRIPT_WITH_REALIZED })} name="growth-sold" />
        : view.rows.length ? <div ref={watchScrollFade} className="scroll-fade -mx-2 max-h-80 overflow-y-auto px-2"><DataTable name="sold-list" cols={cols} table={table} keyOf={(r) => r.key} /></div>
          : <Empty text={t('Nothing sold in full in this period')} name="growth-sold" />}
      {read && view.years.length > 0 && (
        <div className="text-xs text-muted" data-sold-note>
          {t('Closed positions read for the tax years: {years}. Earlier sales are not in the data', { years: view.years.join(', ') })}
        </div>
      )}
      {read && <LeftOutNote left={view.left} />}
    </div>
  );
}

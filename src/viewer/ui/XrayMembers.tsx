/// <reference lib="esnext" />
import { useState } from 'react';
import { pct } from '../app/format';
import { t } from '../app/i18n';
import type { XrayMember } from '../app/xray';
import { xrayCols } from './allocation-cols';
import { DataTable, type DataColumn } from './DataTable';
import { sliceColors } from './Donut';
import { Via } from './LookVia';
import { MoreRows, PAGE_ROWS } from './MoreRows';
import { TickerText } from './TickerText';
import { useTypedTable } from './useTypedTable';
import { useMemoWords } from './memoWords';

// The securities of a category opened with X-ray on (app/xray.ts xrayMembers): what is held directly and through the funds, the
// share inside the category and of the whole portfolio. Thousands of rows are possible, so they are drawn in steps; a click
// on a row unfolds the funds it comes through, as on Defunds
export function XrayMembers({ rows, atLeast, onShown }: { rows: XrayMember[]; atLeast: boolean; onShown?: (rows: XrayMember[]) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_ROWS);
  const cols = useMemoWords((): DataColumn<XrayMember>[] => {
    const colorOf = sliceColors(rows.map((r) => ({ name: r.label, value: r.value, pct: r.pct })), t('Other'));
    return [
      { key: 'symbol', label: t('Symbol'), text: (r) => `${r.label} ${r.name}`.trim(), allowed: ['string'],
        cell: (r) => (r.tickers.length ? (
          <>
            <span className="font-medium"><TickerText symbol={r.tickers[0]!} />{r.tickers.slice(1).map((s) => `, ${s}`)}</span>
            <span className="block max-w-[14rem] truncate text-xs text-muted" title={r.name}>{r.name}</span>
          </>
        ) : <span className="block max-w-[14rem] truncate" title={r.name}>{r.name}</span>) },
      ...xrayCols((r: XrayMember) => colorOf(r.label)),
      { key: 'ofAll', label: atLeast ? t('Share of portfolio, at least') : t('Share of portfolio'), hint: t('Direct plus through funds, over everything the shown accounts hold. While some fund money is not expanded this is a lower bound'), text: (r) => pct(r.ofAll), value: (r) => r.ofAll, type: 'percent', right: true },
      { key: 'funds', label: t('Funds'), hint: t('How many of your expanded funds hold the company'), text: (r) => String(r.via.length), value: (r) => r.via.length, type: 'number', right: true },
    ];
  }, [rows, atLeast]);
  const table = useTypedTable(cols, rows, null, 'category-xray', onShown);
  const shown = table.rows.slice(0, limit);
  return (
    <>
      <DataTable name="category-table" cols={cols} table={table} shown={shown} keyOf={(r) => r.key} onRow={(r) => setOpen(open === r.key ? null : r.key)}
        fold={{ open, of: (r) => <div className="bg-slate-50/60 px-2 pb-3 dark:bg-slate-800/30"><Via rows={r.via} /></div> }} />
      <MoreRows shown={shown.length} of={table.rows.length} onMore={() => setLimit(limit + PAGE_ROWS)} name="xray" />
    </>
  );
}

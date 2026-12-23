/// <reference lib="esnext" />
import { useMemo } from 'react';
import type { MemberRow } from '../app/categories';
import { lang, t } from '../app/i18n';
import { allocationCols } from './allocation-cols';
import { Card } from './Card';
import { CategoryBack } from './CategoryBack';
import { CardRow, PAGE_END } from './CardRow';
import { DataTable, type DataColumn } from './DataTable';
import { sliceColors } from './Donut';
import { Empty } from './Empty';
import { ExportButton } from './ExportButton';
import { HoldingsDonut } from './HoldingsDonut';
import { TickerText } from './TickerText';
import { useStore } from './useStore';
import { useTypedTable } from './useTypedTable';

// One category of the Categories page opened (owner 2026-12-21, after Snowball): the category's name (owner 2026-12-22, no
// "Portfolio /") with a Back button on both cards (owner 2026-12-22), the donut over the category's securities and a row each: ticker, shares, Value over Invested, Gain and the
// share inside the category with a bar in the donut's colour. The grouping is app/categories.ts members(), this only draws
export function CategoryDetail({ name, rows, onBack, onExport }: { name: string; rows: MemberRow[]; onBack: () => void; onExport: () => void }) {
  return (
    <CardRow cols="lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" page="category-detail" pageValue={name} className={PAGE_END} ownHeight>
      <Card id="category-donut" titleHint={t('The securities of this category and the share each one has inside it')} title={name} tools={<CategoryBack onBack={onBack} />}>
        {rows.length ? <HoldingsDonut slices={rows.map((r) => ({ name: r.symbol, symbol: r.symbol, value: r.value, pct: r.pct }))} /> : <Empty text={t('No securities in this category')} name="category" />}
      </Card>
      <Card id="category-rows" title={name} titleHint={t('The securities of this category in the shown accounts: shares, value over what you invested, gain, the share inside the category and the annual dividends. Sort and filter by the column heads; the arrow goes back to all categories')}
        tools={<><CategoryBack onBack={onBack} />{rows.length ? <ExportButton name="categories" onClick={onExport} /> : null}</>}>
        {rows.length ? (
          <MemberTable rows={rows} />
        ) : <Empty text={t('No securities in this category')} name="category" />}
      </Card>
    </CardRow>
  );
}

function MemberTable({ rows }: { rows: MemberRow[] }) {
  const language = useStore(lang);
  const cols = useMemo((): DataColumn<MemberRow>[] => {
    const colorOf = sliceColors(rows.map((r) => ({ name: r.symbol, value: r.value, pct: r.pct })), t('Other'));
    return [
      { key: 'symbol', label: t('Symbol'), text: (r) => `${r.symbol} ${r.description}`.trim(), cell: (r) => <><span className="font-medium"><TickerText symbol={r.symbol} /></span><span className="block max-w-[14rem] truncate text-xs text-muted">{r.description}</span></> },
      { key: 'shares', label: t('Shares'), text: (r) => (r.quantity === null ? '--' : r.quantity.toLocaleString('en-US', { maximumFractionDigits: 4 })), value: (r) => r.quantity ?? undefined, right: true },
      ...allocationCols((r: MemberRow) => colorOf(r.symbol)),
    ];
  }, [rows, language]);
  return <DataTable name="category-table" cols={cols} table={useTypedTable(cols, rows, null, 'category')} keyOf={(r) => r.symbol} />;
}

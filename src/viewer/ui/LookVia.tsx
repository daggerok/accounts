/// <reference lib="esnext" />
import { pct, usd } from '../app/format';
import { t } from '../app/i18n';
import type { CompanyVia } from '../app/look-through';
import { DataTable, type DataColumn } from './DataTable';
import { Empty } from './Empty';
import { TickerButton } from './TickerButton';
import { useTypedTable } from './useTypedTable';
import { useMemoWords } from './memoWords';

// The funds a company comes through, slid open under its row: on Defunds (ui/LookThrough.tsx) and in a category opened with
// X-ray on (ui/XrayMembers.tsx)
export const VALUE_FIRST = { key: 'value', dir: -1 } as const;
/** a ticker that opens its charts and never the row it stands in */
export const ticker = (symbol: string) => <span onClick={(e) => e.stopPropagation()}><TickerButton symbol={symbol} className="font-semibold" /></span>;

const VIA_COLS = (): DataColumn<CompanyVia>[] => [
  { key: 'fund', label: t('Fund'), text: (v) => v.fund, cell: (v) => ticker(v.fund) },
  { key: 'weight', label: t('Weight in fund'), hint: t('The weight the brand publishes, several rows of the company added up'), text: (v) => pct(v.weight), value: (v) => v.weight, type: 'percent', right: true },
  { key: 'value', label: t('Your part'), hint: t('The value of the fund in the shown accounts times that weight'), text: (v) => usd(v.value), value: (v) => v.value, right: true },
];

/** the funds one company comes through; its sort and filters are kept from one company to the next */
export function Via({ rows }: { rows: CompanyVia[] }) {
  const cols = useMemoWords(() => VIA_COLS(), []);
  const table = useTypedTable(cols, rows, VALUE_FIRST, 'look-via');
  return rows.length ? <DataTable name="look-via" className="text-xs" cols={cols} table={table} keyOf={(v) => v.fund} /> : <Empty text={t('Held directly only: none of the expanded funds has it')} name="look-via" />;
}

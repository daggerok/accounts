/// <reference lib="esnext" />
import { pct, signedUsd, usd } from '../app/format';
import { t } from '../app/i18n';
import type { DataColumn } from './DataTable';
import { FillBar } from './FillBar';
import { GainLoss } from './GainLoss';

// The money columns the tables of the Categories page share (its list of categories and the securities of one): Value over
// Invested, Gain and Allocation with a bar in the colour the row has in the donut
interface Row { value: number; invested: number; gain: number | null; gainPct: number | null; pct: number }

export const allocationCols = <T extends Row>(colorOf: (row: T) => string): DataColumn<T>[] => [
  { key: 'value', label: `${t('Value')} / ${t('Invested')}`, hint: t('The value now and under it what was invested; sorts and filters by the value'), text: (r) => usd(r.value), value: (r) => r.value, right: true, cell: (r) => <>{usd(r.value)}<div className="text-xs text-muted">{usd(r.invested)}</div></> },
  { key: 'gain', label: t('Gain'), text: (r) => signedUsd(r.gain), value: (r) => r.gain ?? undefined, right: true, cell: (r) => (r.gain === null ? <span className="text-muted">--</span> : <GainLoss usd={r.gain} pct={r.gainPct} />) },
  { key: 'share', label: t('Allocation'), text: (r) => pct(r.pct), value: (r) => r.pct, className: 'w-1/4', cell: (r) => <><span className="num text-muted">{pct(r.pct)}</span><FillBar className="mt-1" pct={Math.max(1, r.pct)} color={colorOf(r)} /></> },
];

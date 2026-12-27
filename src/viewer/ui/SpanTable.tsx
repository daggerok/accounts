/// <reference lib="esnext" />
import type { ReactNode } from 'react';
import { t } from '../app/i18n';
import { usd } from '../app/format';
import { EdgeScrollRow } from './EdgeScrollRow';

/** `values[i]` belongs to `spans[i]`; `cell` draws a value its own way (else dollars, `--` for null) */
export interface SpanTableRow { k: string; name: string; values: ReadonlyArray<number | null>; className?: string; hint?: string; total?: boolean; cell?: (v: number | null, i: number) => ReactNode }

const drawn = (r: SpanTableRow, i: number): ReactNode => { const v = r.values[i] ?? null; return r.cell ? r.cell(v, i) : usd(v); };

/**
 * The sums of a card, its rows by the chosen periods (the ADP Contributions and the Fidelity Invested cards). `turn`: a
 * narrow card (a phone, a tablet's column, the third column) turns the table, the spans as rows and the few rows as
 * columns: four sums a line fit 300 px (owner 2026-12-01: "make sure it will properly work on mobile, tablets"); the
 * card's own width decides (a container query, the caller's `@container`), not the window's. Without it (as many rows as
 * there are accounts) the names stay in place and the periods scroll sideways, a cut side fades out with a ‹ or ›
 */
export function SpanTable({ name, spans, rows, turn = false }: { name: string; spans: ReadonlyArray<{ k: string; name: string }>; rows: readonly SpanTableRow[]; turn?: boolean }) {
  const wide = (
    <table className={`w-full whitespace-nowrap ${turn ? 'text-sm' : 'pin-first flex-none text-xs'}`} {...{ [`data-${name}`]: true }}><thead><tr className="text-xs text-muted"><th className="text-left font-normal" />{spans.map((s) => <th key={s.k} className="pl-3 text-right font-normal">{s.name}</th>)}</tr></thead>
      <tbody className="[&_td]:py-0.5">
        {rows.map((r) => (
          <tr key={r.k} className={r.total ? 'font-semibold' : ''}><td className={r.className ?? ''} title={r.hint}>{r.name}</td>{spans.map((s, i) => <td key={s.k} className="num pl-3 text-right">{drawn(r, i)}</td>)}</tr>
        ))}
      </tbody></table>
  );
  if (!turn) return <EdgeScrollRow label={t('Periods')} items="thead th" prevLabel={t('Previous columns')} nextLabel={t('Next columns')}>{wide}</EdgeScrollRow>;
  return (
    <>
      <div className="overflow-x-auto @max-md:hidden">{wide}</div>
      <div className="overflow-x-auto @md:hidden">
        <table className="w-full whitespace-nowrap text-xs" {...{ [`data-${name}-narrow`]: true }}><thead><tr className="text-muted"><th className="text-left font-normal" />{rows.map((r) => <th key={r.k} className={`pl-2 text-right font-normal ${r.className ?? ''}`} title={r.hint}>{r.name}</th>)}</tr></thead>
          <tbody className="[&_td]:py-0.5">
            {spans.map((s, i) => <tr key={s.k}><td className="text-muted">{s.name}</td>{rows.map((r) => <td key={r.k} className={`num pl-2 text-right ${r.total ? 'font-semibold' : ''}`}>{drawn(r, i)}</td>)}</tr>)}
          </tbody></table>
      </div>
    </>
  );
}

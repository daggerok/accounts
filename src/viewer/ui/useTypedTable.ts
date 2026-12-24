/// <reference lib="esnext" />
import { useLayoutEffect, useMemo, useState } from 'react';
import { enumColumns } from '../../shared/choice-filter';
import { rangeColumns } from '../../shared/named-ranges';
import { columnTypes, filterRows, nextSort, sortRows, withFilter, withType, type ColumnType, type Sort, type TypedColumn } from '../../shared/typed-columns';
import { lang } from '../app/i18n';
import { prefs, setPrefs, type TableView } from '../app/prefs';
import type { TableControl } from './TypedHead';
import { usePrefs, useStore } from './useStore';

/**
 * Sort, filters and column types of one table. `saveAs`: the table's name in the saved choices (prefs `tables`), so a table
 * of a page opens as it was left; without it they are kept in the component (the ⤢ tables: nothing to remember after the
 * window closes). Returns the rows to draw and the control its TypedHead needs. With no sort chosen the rows keep the
 * order they came in, so each table keeps its own default order. Worked out again only when the columns, the rows, the
 * choices or the language change: hand it columns kept with useMemo when the table is long. `onShown` gets the rows as the
 * table shows them, filtered and sorted, for a card whose Export saves what is on the screen
 */
export function useTypedTable<T>(cols: TypedColumn<T>[], rows: T[], initial: Sort | null = null, saveAs?: string, onShown?: (rows: T[]) => void): { rows: T[]; control: TableControl } {
  const [own, setOwn] = useState<TableView>({ sort: initial, filters: {}, types: {} });
  const saved = usePrefs('tables').tables;
  const language = useStore(lang);
  const view = saveAs ? saved[saveAs] ?? { sort: initial, filters: {}, types: {} } : own;
  const { sort, filters, types: overrides } = view;
  const change = (of: (v: TableView) => Partial<TableView>): void => {
    if (!saveAs) { setOwn((v) => ({ ...v, ...of(v) })); return; }
    const all = prefs.get().tables;
    const v = all[saveAs] ?? view;
    setPrefs({ tables: { ...all, [saveAs]: { ...v, ...of(v) } } });
  };
  const { types, detected } = useMemo(() => columnTypes(cols, rows, overrides), [cols, rows, overrides, language]);
  const kept = useMemo(() => filterRows(rows, cols, types, filters), [cols, rows, types, filters, language]);
  const sorted = useMemo(() => {
    const col = sort ? cols.find((c) => c.key === sort.key) : undefined;
    return col && sort ? sortRows(kept, col, types[col.key] ?? 'string', sort.dir) : kept;
  }, [cols, kept, types, sort, language]);
  useLayoutEffect(() => { onShown?.(sorted); }, [sorted]);
  // the quick lists of the enum-like columns come from every row, so a pick never takes its own values away
  const enums = useMemo(() => enumColumns(cols, rows), [cols, rows]);
  const ranges = useMemo(() => rangeColumns(cols, rows), [cols, rows]);
  return {
    rows: sorted,
    control: {
      sort, filters, types, detected, enums, ranges,
      onSort: (key) => change((v) => ({ sort: nextSort(v.sort, key, types[key] ?? 'string') })),
      onFilter: (key, value) => change((v) => ({ filters: withFilter(v.filters, key, value) })),
      onType: (key, reset) => change((v) => ({ types: withType(v.types, key, types[key] ?? 'string', detected[key] ?? 'string', reset, cols.find((c) => c.key === key)?.allowed) })),
    },
  };
}

/// <reference lib="esnext" />
import { useLayoutEffect, useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { pickTab } from '../app/alloc-tab';
import { askedCategory, categorySlug, findCategory, shownCategory } from '../app/category-address';
import { CUTS, categories, categoriesCsv, categoriesFile, members, membersCsv, membersFile, pickOpen, type Cut, type CategoryRow } from '../app/categories';
import { positionsIn } from '../app/derive';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { allocationCols } from './allocation-cols';
import { animate } from './animate';
import { Card } from './Card';
import { CardRow, PAGE_END } from './CardRow';
import { CategoryDetail } from './CategoryDetail';
import { DataTable, type DataColumn } from './DataTable';
import { sliceColors } from './Donut';
import { Empty } from './Empty';
import { ExportButton } from './ExportButton';
import { builtName, HoldingsDonut } from './HoldingsDonut';
import { Pills } from './Pills';
import { openCategory } from './useRoute';
import { usePrefs, useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { memoWords, useMemoWords } from './memoWords';

// The Categories page (owner 2026-12-21, after Snowball's Categories): the Allocation donut on the left, on the right a
// table of the categories of the shown accounts: Name, Value over Invested, Gain and Allocation with a bar in the donut's
// colour. Change is the cut (Sector or Security type, saved like the Allocation card's tab); the Export icon saves the table as CSV; a click on a category opens its securities (the category's name, Back)
const cutName = (c: Cut): string => (c === 'sector' ? t('Sector') : t('Security type'));
function CategoryTable({ rows, onOpen }: { rows: CategoryRow[]; onOpen: (name: string) => void }) {
  const cols = useMemoWords((): DataColumn<CategoryRow>[] => {
    // the colour of a category is its place in the donut, whatever the table is sorted by
    const colors = sliceColors(rows.map((r) => ({ ...r, name: builtName(r.name) })), t('Other'));
    const colorOf = (r: CategoryRow): string => colors(builtName(r.name));
    return [
      { key: 'name', label: t('Name'), text: (r) => builtName(r.name), cell: (r) => <button type="button" className="flex items-center gap-2 text-left" title={t('Show the securities of this category')}><span className="size-2.5 flex-none rounded-full" style={{ background: colorOf(r) }} />{builtName(r.name)}</button> },
      ...allocationCols(colorOf),
    ];
  }, [rows]);
  return <DataTable name="categories-table" cols={cols} table={useTypedTable(cols, rows, null, 'categories')} keyOf={(r) => r.name} onRow={(r) => onOpen(r.name)} />;
}

export const Categories = memoWords(function Categories({ ds, accounts, today }: { ds: Dataset; accounts: Account[]; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const pr = usePrefs('allocTab');
  const cut = pickTab(CUTS, pr.allocTab.categories);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const rows = useMemo(() => categories(ps, cut), [ps, cut]);
  // the opened category is kept per cut like the cut itself; one the cut or the accounts no longer have shows the list
  const open = pickOpen(rows, pr.allocTab[`categories-open-${cut}`]);
  const openIn = (k: string | undefined) => animate(() => {
    openCategory(k === undefined ? undefined : categorySlug(cut, k));
    setPrefs({ allocTab: { ...prefs.get().allocTab, [`categories-open-${cut}`]: k ?? '' } });
  });
  // a category named by the address (app/category-address.ts), opened once the positions are here; a word nobody has
  // shows the list
  const asked = useStore(askedCategory);
  useLayoutEffect(() => {
    if (!asked || !ps.length) return;
    const hit = findCategory(ps, asked, cut);
    const { allocTab } = prefs.get();
    setPrefs({ allocTab: hit ? { ...allocTab, categories: hit.cut, [`categories-open-${hit.cut}`]: hit.name } : { ...allocTab, [`categories-open-${cut}`]: '' } });
    shownCategory.set(hit ? asked : undefined);
    askedCategory.set(null);
  }, [asked, ps]);
  useLayoutEffect(() => { shownCategory.set(open === undefined ? undefined : categorySlug(cut, open)); }, [cut, open]);
  const inside = useMemo(() => (open === undefined ? [] : members(ps, cut, open)), [ps, cut, open]);
  if (open !== undefined) return <CategoryDetail name={builtName(open)} rows={inside} onBack={() => openIn(undefined)} onExport={() => saveFile(membersFile(cut, open, today), membersCsv(inside), 'text/csv')} />;
  return (
    <CardRow cols="lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" page="categories" className={PAGE_END} ownHeight>
      <Card id="categories-portfolio" titleHint={t('The value of the shown accounts split by the chosen cut, sector or security type; the bigger the slice, the more depends on it')} title={t('Allocation')}>
        {rows.length ? <HoldingsDonut slices={rows.map((r) => ({ ...r, name: builtName(r.name) }))} /> : <Empty text={t('No positions to group')} name="categories" />}
      </Card>
      <Card id="categories" titleHint={t('A row per sector or security type: value over what you invested, gain, share of the portfolio and annual dividends. A click on a row opens its securities')} title={t('Categories')}
        lead={<Pills items={CUTS} value={cut} label={t('Change')} labelOf={cutName} onChange={(k) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, categories: k } }))} />}
        tools={rows.length ? <ExportButton name="categories" onClick={() => saveFile(categoriesFile(cut, today), categoriesCsv(rows), 'text/csv')} /> : undefined}>
        {rows.length ? <CategoryTable rows={rows} onOpen={openIn} /> : <Empty text={t('No positions to group')} name="categories" />}
      </Card>
    </CardRow>
  );
});

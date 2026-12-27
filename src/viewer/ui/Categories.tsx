/// <reference lib="esnext" />
import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { pickTab } from '../app/alloc-tab';
import { askedCategory, categorySlug, findCategory, shownCategory } from '../app/category-address';
import { CUTS, categories, categoriesCsv, categoriesFile, members, membersCsv, membersFile, pickOpen, type Cut } from '../app/categories';
import { positionsIn } from '../app/derive';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { xrayCsv, xrayFile, xrayMembers, xrayMembersCsv, xrayRows } from '../app/xray';
import { allocationCols, xrayCols } from './allocation-cols';
import { animate } from './animate';
import { Card } from './Card';
import { CardRow, PAGE_END } from './CardRow';
import { CategoryDetail, MemberTable } from './CategoryDetail';
import { DataTable, type DataColumn } from './DataTable';
import { sliceColors } from './Donut';
import { Empty } from './Empty';
import { ExportButton } from './ExportButton';
import { builtName, HoldingsDonut } from './HoldingsDonut';
import { Pills } from './Pills';
import { openCategory } from './useRoute';
import { usePrefs, useStore } from './useStore';
import { useTypedTable } from './useTypedTable';
import { useXray } from './useXray';
import { XrayMembers } from './XrayMembers';
import { XrayNote, XraySwitch } from './XraySwitch';
import { memoWords, useMemoWords } from './memoWords';

// The Categories page (owner 2026-12-21, after Snowball's Categories): the Allocation donut on the left, on the right a
// table of the categories of the shown accounts: Name, Value over Invested, Gain and Allocation with a bar in the donut's
// colour. Change is the cut (Sector or Security type, saved like the Allocation card's tab); the Export icon saves the table as CSV; a click on a category opens its securities (the category's name, Back).
// With X-ray on (app/xray.ts) every fund is replaced by what it holds and the tables show Direct and Through funds
const cutName = (c: Cut): string => (c === 'sector' ? t('Sector') : t('Security type'));
function CategoryTable<T extends { name: string; value: number; pct: number }>({ rows, columns, saveAs, onOpen, onShown }: { rows: T[]; columns: (colorOf: (r: T) => string) => DataColumn<T>[]; saveAs: string; onOpen: (name: string) => void; onShown: (rows: T[]) => void }) {
  const cols = useMemoWords((): DataColumn<T>[] => {
    // the colour of a category is its place in the donut, whatever the table is sorted by
    const colors = sliceColors(rows.map((r) => ({ ...r, name: builtName(r.name) })), t('Other'));
    const colorOf = (r: T): string => colors(builtName(r.name));
    return [
      { key: 'name', label: t('Name'), text: (r) => builtName(r.name), cell: (r) => <button type="button" className="flex max-w-full items-center gap-2 text-left" title={t('Show the securities of this category')}><span className="size-2.5 flex-none rounded-full" style={{ background: colorOf(r) }} /><span className="min-w-0 truncate">{builtName(r.name)}</span></button> },
      ...columns(colorOf),
    ];
  }, [rows, columns]);
  return <DataTable name="categories-table" cols={cols} table={useTypedTable(cols, rows, null, saveAs, onShown)} keyOf={(r) => r.name} onRow={(r) => onOpen(r.name)} />;
}

export const Categories = memoWords(function Categories({ ds, accounts, today }: { ds: Dataset; accounts: Account[]; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const pr = usePrefs('allocTab');
  const cut = pickTab(CUTS, pr.allocTab.categories);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const rows = useMemo(() => categories(ps, cut), [ps, cut]);
  const x = useXray(ds, accounts);
  const xrows = useMemo(() => (x.view ? xrayRows(x.view, cut) : []), [x.view, cut]);
  const list: ReadonlyArray<{ name: string; value: number; pct: number }> = x.on ? xrows : rows;
  // the opened category is kept per cut like the cut itself; one the cut or the accounts no longer have shows the list
  const open = pickOpen(list, pr.allocTab[`categories-open-${cut}`]);
  const openIn = (k: string | undefined) => animate(() => {
    openCategory(k === undefined ? undefined : categorySlug(cut, k));
    setPrefs({ allocTab: { ...prefs.get().allocTab, [`categories-open-${cut}`]: k ?? '' } });
  });
  // a category named by the address (app/category-address.ts), opened once the positions are here; a word nobody has
  // shows the list. While the holdings are read for the first time nobody knows the categories, so it waits
  const asked = useStore(askedCategory);
  useLayoutEffect(() => {
    if (!asked || !ps.length || x.waits) return;
    const hit = findCategory(ps, asked, cut, x.view ? (c) => xrayRows(x.view!, c).map((r) => r.name) : undefined);
    const { allocTab } = prefs.get();
    setPrefs({ allocTab: hit ? { ...allocTab, categories: hit.cut, [`categories-open-${hit.cut}`]: hit.name } : { ...allocTab, [`categories-open-${cut}`]: '' } });
    shownCategory.set(hit ? asked : undefined);
    askedCategory.set(null);
  }, [asked, ps, x]);
  useLayoutEffect(() => { if (!x.waits) shownCategory.set(open === undefined ? undefined : categorySlug(cut, open)); }, [cut, open, x.waits]);
  const inside = useMemo(() => (open === undefined || x.on ? [] : members(ps, cut, open)), [ps, cut, open, x.on]);
  const xins = useMemo(() => (open === undefined || !x.view ? [] : xrayMembers(x.view, cut, open)), [x.view, cut, open]);
  // the rows each table shows, filtered and sorted: Export saves those
  const shown = useRef({ rows, xrows, inside, xins }).current;
  if (open !== undefined && x.view) {
    return (
      <CategoryDetail name={builtName(open)} slices={xins.map((m) => ({ name: m.label, symbol: m.tickers[0], value: m.value, pct: m.pct }))} note={<XrayNote view={x.view} />} onBack={() => openIn(undefined)}
        hint={t('The securities of this category with X-ray on: value, held directly, through funds, the share inside the category and of the whole portfolio. A click on a row shows the funds it comes through; the arrow goes back to all categories')}
        onExport={() => saveFile(xrayFile(cut, today, open), xrayMembersCsv(shown.xins), 'text/csv')}>
        <XrayMembers key={open} rows={xins} atLeast={x.view.atLeast} onShown={(v) => { shown.xins = v; }} />
      </CategoryDetail>
    );
  }
  if (open !== undefined) {
    return (
      <CategoryDetail name={builtName(open)} slices={inside.map((r) => ({ name: r.symbol, symbol: r.symbol, value: r.value, pct: r.pct }))} onBack={() => openIn(undefined)}
        hint={t('The securities of this category in the shown accounts: shares, value over what you invested, gain, the share inside the category and the annual dividends. Sort and filter by the column heads; the arrow goes back to all categories')}
        onExport={() => saveFile(membersFile(cut, open, today), membersCsv(shown.inside), 'text/csv')}>
        <MemberTable rows={inside} onShown={(v) => { shown.inside = v; }} />
      </CategoryDetail>
    );
  }
  const empty = <Empty text={x.waits ? t('Reading the holdings of your funds') : t('No positions to group')} name="categories" />;
  const exportList = () => (x.on ? saveFile(xrayFile(cut, today), xrayCsv(shown.xrows), 'text/csv') : saveFile(categoriesFile(cut, today), categoriesCsv(shown.rows), 'text/csv'));
  return (
    <CardRow cols="lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" page="categories" className={PAGE_END} ownHeight>
      <Card id="categories-portfolio" titleHint={t('The value of the shown accounts split by the chosen cut, sector or security type; the bigger the slice, the more depends on it')} title={t('Allocation')} tools={<XraySwitch />}>
        {list.length ? <HoldingsDonut slices={list.map((r) => ({ ...r, name: builtName(r.name) }))} /> : empty}
        {x.view && <XrayNote view={x.view} />}
      </Card>
      <Card id="categories" titleHint={x.on ? t('A row per sector or security type with X-ray on: value, what you hold directly, your part of the funds, share of the portfolio. Cost, gain and dividends are known for a whole fund only, so they are not here. A click on a row opens its securities') : t('A row per sector or security type: value over what you invested, gain, share of the portfolio and annual dividends. A click on a row opens its securities')} title={t('Categories')}
        lead={<Pills items={CUTS} value={cut} label={t('Change')} labelOf={cutName} onChange={(k) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, categories: k } }))} />}
        tools={list.length ? <ExportButton name="categories" onClick={exportList} /> : undefined}>
        {!list.length ? empty : x.on ? <CategoryTable key="categories-xray" rows={xrows} columns={xrayCols} saveAs="categories-xray" onOpen={openIn} onShown={(v) => { shown.xrows = v; }} /> : <CategoryTable key="categories" rows={rows} columns={allocationCols} saveAs="categories" onOpen={openIn} onShown={(v) => { shown.rows = v; }} />}
      </Card>
    </CardRow>
  );
});

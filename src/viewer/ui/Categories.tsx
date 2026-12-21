/// <reference lib="esnext" />
import { memo, useMemo } from 'react';
import type { Account, Dataset } from '../../shared/model';
import { pickTab } from '../app/alloc-tab';
import { CUTS, categories, categoriesCsv, categoriesFile, members, membersCsv, membersFile, pickOpen, type Cut, type CategoryRow } from '../app/categories';
import { positionsIn } from '../app/derive';
import { pct, usd } from '../app/format';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { saveFile } from '../app/transfer';
import { animate } from './animate';
import { Card } from './Card';
import { CardRow } from './CardRow';
import { CategoryDetail } from './CategoryDetail';
import { rowColor } from './Donut';
import { Empty } from './Empty';
import { ExportButton } from './ExportButton';
import { FillBar } from './FillBar';
import { GainLoss } from './GainLoss';
import { HoldingsDonut } from './HoldingsDonut';
import { Pills } from './Pills';
import { usePrefs, useStore } from './useStore';

// The Categories page (owner 2026-12-21, after Snowball's Categories): the Portfolio donut on the left, on the right a
// table of the categories of the shown accounts: Name, Value over Invested, Gain and Allocation with a bar in the donut's
// colour. Change is the cut (Sector or Security type, saved like the Allocation card's tab); Export saves the table as CSV; a click on a category opens its securities (Portfolio / Category, Back)
const cutName = (c: Cut): string => (c === 'sector' ? t('Sector') : t('Security type'));
// the two names the cuts make up themselves, in the page's language
const shown = (name: string): string => (name === 'Other' ? t('Other') : name === 'Cash' ? t('Cash') : name);

function CategoryTable({ rows, onOpen }: { rows: CategoryRow[]; onOpen: (name: string) => void }) {
  return (
    <table className="w-full text-sm [&_td]:py-1.5 [&_th]:py-1.5" data-categories-table>
      <thead>
        <tr className="border-b border-slate-200 text-left text-xs text-muted dark:border-slate-700">
          <th className="font-medium">{t('Name')}</th><th className="text-right font-medium">{t('Value')} / {t('Invested')}</th>
          <th className="text-right font-medium">{t('Gain')}</th><th className="w-1/4 pl-4 font-medium">{t('Allocation')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.name} data-row-key={r.name} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50" onClick={() => onOpen(r.name)}>
            <td><button type="button" className="flex items-center gap-2 text-left" title={t('Show the securities of this category')}><span className="size-2.5 flex-none rounded-full" style={{ background: rowColor(i, rows.length) }} />{shown(r.name)}</button></td>
            <td className="num text-right">{usd(r.value)}<div className="text-xs text-muted">{usd(r.invested)}</div></td>
            <td className="text-right">{r.gain === null ? <span className="num text-muted">--</span> : <GainLoss usd={r.gain} pct={r.gainPct} />}</td>
            <td className="pl-4"><span className="num text-muted">{pct(r.pct)}</span><FillBar className="mt-1" pct={Math.max(1, r.pct)} color={rowColor(i, rows.length)} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Categories = memo(function Categories({ ds, accounts, today }: { ds: Dataset; accounts: Account[]; today: string }) {
  useStore(lang); // the words follow the language chosen while the page is open (the page is memoised)
  const pr = usePrefs('allocTab');
  const cut = pickTab(CUTS, pr.allocTab.categories);
  const ps = useMemo(() => positionsIn(ds, accounts), [ds, accounts]);
  const rows = useMemo(() => categories(ps, cut), [ps, cut]);
  // the opened category is kept per cut like the cut itself; one the cut or the accounts no longer have shows the list
  const open = pickOpen(rows, pr.allocTab[`categories-open-${cut}`]);
  const openIn = (k: string | undefined) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, [`categories-open-${cut}`]: k ?? '' } }));
  const inside = useMemo(() => (open === undefined ? [] : members(ps, cut, open)), [ps, cut, open]);
  if (open !== undefined) return <CategoryDetail name={shown(open)} rows={inside} onBack={() => openIn(undefined)} onExport={() => saveFile(membersFile(cut, open, today), membersCsv(inside), 'text/csv')} />;
  return (
    <CardRow cols="lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]" page="categories" className="-mb-4 lg:-mb-6">
      <Card id="categories-portfolio" title={t('Portfolio')}>
        {rows.length ? <HoldingsDonut slices={rows.map((r) => ({ ...r, name: shown(r.name) }))} /> : <Empty text={t('No positions to group')} name="categories" />}
      </Card>
      <Card id="categories" title={t('Categories')}
        lead={<Pills items={CUTS} value={cut} label={t('Change')} labelOf={cutName} onChange={(k) => animate(() => setPrefs({ allocTab: { ...prefs.get().allocTab, categories: k } }))} />}
        tools={rows.length ? <ExportButton name="categories" onClick={() => saveFile(categoriesFile(cut, today), categoriesCsv(rows), 'text/csv')} /> : undefined}>
        {rows.length ? <CategoryTable rows={rows} onOpen={openIn} /> : <Empty text={t('No positions to group')} name="categories" />}
      </Card>
    </CardRow>
  );
});

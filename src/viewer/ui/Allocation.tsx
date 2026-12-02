/// <reference lib="esnext" />
import type { TypedColumn } from '../../shared/typed-columns';
import type { Slice } from '../app/derive';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Donut } from './Donut';
import { pct, usd } from './format';
import { Toggle } from './Toggle';
import type { HeadColumn } from './TypedHead';
import { useStore } from './useStore';
import { ZoomTable } from './ZoomTable';

// The allocation cards of the Summary (by sector, by security type): the card's chart, its switch and its ⤢ view
// bars or a donut, each card its own choice (remembered by card id), switched with the morph animation
const viewOf = (views: Record<string, 'bars' | 'pie'>, id: string): 'bars' | 'pie' => views[id] ?? 'pie';
export function ViewSwitch({ id }: { id: string }) {
  const pr = useStore(prefs);
  return (
    <Toggle value={viewOf(pr.views, id)} label={t('Chart view')} a={{ value: 'pie', text: '◔', title: t('Show as donut') }} b={{ value: 'bars', text: '☰', title: t('Show as bars') }}
      onChange={(v) => animate(() => setPrefs({ views: { ...prefs.get().views, [id]: v } }))} />
  );
}

// the slices that are not of the card's kind (`outside`: a fund, cash in the Sector card) leave the chart and stand
// under it in a quiet list of their own, a hollow mark each, their shares of the whole (owner 2026-12-02: "its not a
// sector ... let move it below the sectors info")
const inner = (slices: Slice[]): Slice[] => slices.filter((s) => !s.outside);
function Outside({ slices }: { slices: Slice[] }) {
  const out = slices.filter((s) => s.outside);
  if (!out.length) return null;
  return (
    <div className="mt-3 border-t border-slate-100 pt-2 text-sm dark:border-slate-800" data-allocation-outside>
      <div className="mb-1 px-1 text-xs text-slate-500 dark:text-slate-400">{t('Not sectors')}</div>
      <ul className="flex flex-col gap-y-1">
        {out.map((s) => (
          <li key={s.name} className="flex items-center gap-2 px-1" title={`${s.name}: ${usd(s.value)} · ${pct(s.pct)}`}>
            <span className="size-2.5 flex-none rounded-full border border-slate-400 dark:border-slate-500" />
            <span className="min-w-0 flex-1 truncate text-slate-600 dark:text-slate-300">{s.name}</span>
            <span className="num text-right text-slate-500 dark:text-slate-400">{pct(s.pct)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Allocation({ id, slices }: { id: string; slices: Slice[] }) {
  const pr = useStore(prefs);
  return <>{viewOf(pr.views, id) === 'pie' ? <Donut slices={inner(slices)} otherName={t('Other')} /> : <Bars slices={inner(slices)} />}<Outside slices={slices} /></>;
}

function Bars({ slices, all }: { slices: Slice[]; all?: boolean }) {
  return (
    <div className={all ? 'gap-8 md:columns-2 [&>div]:mb-2 [&>div]:break-inside-avoid' : 'flex flex-col gap-2'}>
      {(all ? slices : slices.slice(0, 8)).map((s) => (
        <div key={s.name} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate">{s.name}{s.note && <span className="ml-2 text-slate-500 dark:text-slate-400">{s.note}</span>}</span><span className="num text-slate-500 dark:text-slate-400">{usd(s.value)} · {pct(s.pct)}</span></div>
          <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-1.5 rounded-full" style={{ width: `${Math.max(1, s.pct)}%`, background: 'var(--brand)' }} /></div>
        </div>
      ))}
    </div>
  );
}

// the big views of the cards
// the zoomed card follows its own toggle (owner 2026-11-24 bug: bars had no effect in the big window): bars = every
// slice as a bar, donut = the donut and the full table
const SLICE_COLS = (noted: boolean): (TypedColumn<Slice> & HeadColumn)[] => [
  { key: 'name', label: t('Name'), text: (s) => s.name },
  ...(noted ? [{ key: 'note', label: t('Tax'), text: (s: Slice) => s.note ?? '' }] : []),
  { key: 'value', label: t('Value'), text: (s) => usd(s.value), value: (s) => s.value },
  { key: 'pct', label: t('% of total'), text: (s) => pct(s.pct), value: (s) => s.pct },
];

function AllocationTable({ slices }: { slices: Slice[] }) {
  return (
    <ZoomTable cols={SLICE_COLS(slices.some((s) => !!s.note))} rows={slices} name="allocation-table" className="w-full text-sm [&_td]:px-2"
      row={(s) => <tr key={s.name} className="border-b border-slate-100 dark:border-slate-800"><td className="py-1.5">{s.name}</td>{slices.some((x) => !!x.note) && <td className="py-1.5 text-slate-500 dark:text-slate-400">{s.note ?? ''}</td>}<td className="num py-1.5 text-right">{usd(s.value)}</td><td className="num py-1.5 text-right text-slate-500 dark:text-slate-400">{pct(s.pct)}</td></tr>} />
  );
}

export function AllocationBig({ id, slices }: { id: string; slices: Slice[] }) {
  const pr = useStore(prefs);
  if (viewOf(pr.views, id) !== 'pie') return <><Bars slices={inner(slices)} all /><Outside slices={slices} /></>;
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div><Donut slices={inner(slices)} otherName={t('Other')} /><Outside slices={slices} /></div>
      <AllocationTable slices={slices} />
    </div>
  );
}

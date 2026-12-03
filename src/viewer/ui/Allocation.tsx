/// <reference lib="esnext" />
import type { TypedColumn } from '../../shared/typed-columns';
import type { Slice } from '../app/derive';
import { t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { animate } from './animate';
import { Donut } from './Donut';
import { pct, usd } from './format';
import { BarsIcon, PieIcon } from './icons';
import { Toggle } from './Toggle';
import type { HeadColumn } from './TypedHead';
import { useStore } from './useStore';
import { ZoomTable } from './ZoomTable';
import { TONE_CLASS } from './taxTone';

// a slice's note in its tax colour when it has one (Tax allocation: Tax-free, Tax-deferred), else quiet
const noteClass = (s: Slice): string => (s.noteTone ? TONE_CLASS[s.noteTone] : 'text-slate-500 dark:text-slate-400');

// The allocation cards of the Summary (by sector, by security type): the card's chart, its switch and its ⤢ view
// bars or a donut, each card its own choice (remembered by card id), switched with the morph animation
const viewOf = (views: Record<string, 'bars' | 'pie'>, id: string): 'bars' | 'pie' => views[id] ?? 'pie';
export function ViewSwitch({ id }: { id: string }) {
  const pr = useStore(prefs);
  return (
    <Toggle value={viewOf(pr.views, id)} label={t('Chart view')} a={{ value: 'pie', text: <PieIcon />, title: t('Show as donut') }} b={{ value: 'bars', text: <BarsIcon />, title: t('Show as bars') }}
      onChange={(v) => animate(() => setPrefs({ views: { ...prefs.get().views, [id]: v } }))} />
  );
}

// the Other slice of what is not of the card's kind (`outside`) says Other in the page's language
const named = (slices: Slice[]): Slice[] => slices.map((s) => (s.outside ? { ...s, name: t('Other') } : s));

export function Allocation({ id, slices }: { id: string; slices: Slice[] }) {
  const pr = useStore(prefs);
  return viewOf(pr.views, id) === 'pie' ? <Donut slices={named(slices)} otherName={t('Other')} /> : <Bars slices={named(slices)} />;
}

function Bars({ slices, all }: { slices: Slice[]; all?: boolean }) {
  return (
    <div className={all ? 'gap-8 md:columns-2 [&>div]:mb-2 [&>div]:break-inside-avoid' : 'flex flex-col gap-2'}>
      {(all ? slices : slices.slice(0, 8)).map((s) => (
        <div key={s.name} className="text-sm">
          <div className="flex justify-between gap-3"><span className="truncate">{s.name}{s.note && <span className={`ml-2 ${noteClass(s)}`}>{s.note}</span>}</span><span className="num text-slate-500 dark:text-slate-400">{usd(s.value)} · {pct(s.pct)}</span></div>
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
      row={(s) => <tr key={s.name} className="border-b border-slate-100 dark:border-slate-800"><td className="py-1.5">{s.name}</td>{slices.some((x) => !!x.note) && <td className={`py-1.5 ${noteClass(s)}`}>{s.note ?? ''}</td>}<td className="num py-1.5 text-right">{usd(s.value)}</td><td className="num py-1.5 text-right text-slate-500 dark:text-slate-400">{pct(s.pct)}</td></tr>} />
  );
}

export function AllocationBig({ id, slices }: { id: string; slices: Slice[] }) {
  const pr = useStore(prefs);
  if (viewOf(pr.views, id) !== 'pie') return <Bars slices={named(slices)} all />;
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <Donut slices={named(slices)} otherName={t('Other')} />
      <AllocationTable slices={named(slices)} />
    </div>
  );
}

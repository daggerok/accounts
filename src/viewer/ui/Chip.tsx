/// <reference lib="esnext" />
import { chipActivates, chipStep } from '../app/focus';
import { Check } from './Check';

// one background for every chip, the line tells the level (owner 2026-11-28: no lighter fill for the accounts): All
// accounts the thickest solid line, a source a thick dashed one, a group a thinner dashed one, an account the thinnest
// solid one, its name bold, a money source of the 401k the thinnest solid one, its name plain (the scope tree plan,
// 2026-12-03). The chip that is the scope has its own line in the brand colour, one pixel thicker (no grey line inside a
// ring). Kept here, not in a chip.ts beside this file: on a Mac's disk './chip' and './Chip' are one name
const CHIP_LINE = { all: 'border-2 font-normal', source: 'border-2 border-dashed font-normal', group: 'border-[1.5px] border-dashed font-normal', account: 'border font-semibold', part: 'border font-normal' };
type ChipKind = keyof typeof CHIP_LINE;
const chipClass = (kind: ChipKind, active: boolean): string =>
  `flex h-8 flex-none cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-sm transition-colors border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${CHIP_LINE[kind]} ${active ? '!border-solid !border-brand ring-1 ring-brand' : ''}`;

// One chip of the navbar strip (the scope tree, the money sources of the 401k), one way for all (rules/reusable-components):
// drawn as role="button", so Enter or Space press it like a button (Space without scrolling the page); the keys of the
// checkbox inside it bubble up and are not the chip's (Enter on the All accounts box folded the strip). Alt+Left and
// Alt+Right move a movable chip one place (`move`), the keyboard path of its drag; on such a chip the key is always taken,
// even at the end of its row, so it is not also the browser's Alt+Left (back)
const MOVE_KEYS = 'Alt+ArrowLeft Alt+ArrowRight';

interface ChipCheck { checked: boolean; mixed?: boolean; label: string; onChange: () => void }

type DivProps = Omit<React.HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown' | 'children' | 'className'>;

export function Chip({ kind, active, press, move, open, fold, check, label, extra = '', off = false, ...rest }: DivProps & {
  kind: ChipKind; active: boolean; press: () => void; move?: (step: -1 | 1) => void;
  open?: boolean; // a chip that folds: the ▶ turned while its children are shown
  // a chip whose press does something else (the 401k: only it) folds by its ▶ as a button of its own
  fold?: { label: string; onFold: () => void };
  check?: ChipCheck; label: string; extra?: string;
  off?: boolean; // switched off: faded, a press does nothing, the title says why
}) {
  const onKeyDown = (e: React.KeyboardEvent) => {
    const self = e.target === e.currentTarget;
    if (chipActivates(e.key, self)) { e.preventDefault(); if (!off) press(); return; }
    if (!move) return;
    const step = chipStep(e.key, e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey, self);
    if (step) { e.preventDefault(); move(step); }
  };
  return (
    <div role="button" tabIndex={0} {...(open !== undefined && !fold ? { 'aria-expanded': open } : {})} {...(move ? { 'aria-keyshortcuts': MOVE_KEYS } : {})}
      {...rest} aria-disabled={off || undefined} className={`${chipClass(kind, active)} ${off ? '!cursor-default opacity-40' : ''} ${extra}`.trim()} onClick={off ? undefined : press} onKeyDown={onKeyDown}>
      {open !== undefined && (fold
        ? <button type="button" className="-mx-1 px-1 py-1 text-slate-400" title={fold.label} aria-label={fold.label} aria-expanded={open} data-fold
          onClick={(e) => { e.stopPropagation(); fold.onFold(); }} onKeyDown={(e) => e.stopPropagation()}><span className={`inline-block text-[0.6rem] transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden>▶</span></button>
        : <span className={`inline-block text-[0.6rem] text-slate-400 transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden>▶</span>)}
      {check && <Check checked={check.checked} mixed={check.mixed} label={check.label} onChange={check.onChange} />}
      <span>{label}</span>
    </div>
  );
}

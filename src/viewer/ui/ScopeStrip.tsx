/// <reference lib="esnext" />
import { useRef, useState } from 'react';
import { stepMove } from '../app/account-order';
import { t } from '../app/i18n';
import { ADP_SOURCES, flipPart, partOn, partOnly, pickPart, type AdpSourceChip, type PartChange } from '../app/adp-sources';
import { FIDELITY_LEAF, LEAF_401K, checkState, chipKids, chipLabel, framedNodes, onlyNode, parentOf, toggleLeaf, toggleNode, type ScopeNode } from '../app/scope-tree';
import { Chip } from './Chip';
import { EdgeScrollRow } from './EdgeScrollRow';
import { useKeepFocus } from './useKeepFocus';

// The scope strip in the navbar (owner 2026-11-23, the tree since 2026-12-03): the chips of the scope tree
// (app/scope-tree.ts), one line per chip. No view-transition names here (owner 2026-11-24 glitch): a named chip leaves
// the strip's clip during a card transition and flashes past its right edge. It lives in the navbar between the logo and
// the buttons and scrolls sideways with fading edges and ‹ › (owner 2026-11-24: like the gex Expirations panel); the root
// chip stays pinned on the left. The chips share one background and differ by their line (ui/chip.ts), so a section never
// looks like an account. A click on the root or a group folds or unfolds it (the root unfolds every group); a click on
// an account shows only it. Checkboxes alone choose: the root ticks or clears every account, a group its accounts, an
// account itself, so any set can be shown (Elena + Elena ROTH IRA). Names only, no balances, changes or account numbers
// (owner 2026-11-24: the Balance card shows the numbers; the number stays in the chip's tooltip). Drag or Alt+arrows
// move a chip among the chips of its parent (owner 2026-11-24: my own order)

// the money sources of the 401k as `part` chips under its chip (the scope tree plan 2026-12-03; they were the strip of the
// ADP pages since 2026-11-30): a filter of the 401k's rows, never a split of its balance
const PART_NAME = (): Record<AdpSourceChip, string> => ({ roth: t('Roth'), pretax: t('Pre-tax'), employer: t('Employer'), other: t('Earnings and other') });
const PART_HINT = (): Record<AdpSourceChip, string> => ({
  roth: t('Your Roth contributions: taxed now, tax-free later'),
  pretax: t('Your pre-tax contributions: taxed when taken out'),
  employer: t('The employer match and other employer money'),
  other: t('Dividends and earnings, transfers and fees: the rows with no source'),
});

/** the tooltip of an account chip: its name and number (only there), and how to move it */
const leafTitle = (n: ScopeNode): string => (n.id.startsWith(FIDELITY_LEAF) ? t('{name} {number}: drag to move', { name: n.name, number: n.id.slice(FIDELITY_LEAF.length) }) : t('{name}: click to show only it', { name: n.name }));

// `parts`: the hidden money sources of the 401k and what a part chip (or the 401k chip itself) changes; `behind`: account
// number -> the shown read time of its positions, for the accounts read more than a day before the rest (review FT4):
// their chips are in the warn colour and say so in the tooltip
export function ScopeStrip({ root, shown, folded, className, onShown, onFold, onMove, parts, behind }: {
  root: ScopeNode; shown: ReadonlySet<string>; folded: (id: string) => boolean; className?: string;
  onShown: (next: Set<string>) => void; onFold: (id: string) => void; onMove: (moved: string, target: string) => void;
  parts?: { hidden: readonly AdpSourceChip[]; onChange: (next: PartChange) => void };
  behind?: ReadonlyMap<string, string>;
}) {
  // the chip dragged (an account onto another account of its parent; a group as a whole, with its accounts, onto another
  // group) and the one it is over
  const [dragged, setDragged] = useState<{ id: string; parent: string; group: boolean } | null>(null);
  const parentId = (id: string): string => parentOf(root, id)?.id ?? '';
  const [over, setOver] = useState<string | null>(null);
  const framed = framedNodes(root, shown);
  // a chip moved by the keys keeps the focus (its node may move), so the next Alt+arrow moves it again
  const bar = useRef<HTMLDivElement>(null);
  const keep = useKeepFocus(bar, 'data-scope', root);
  // one step of `id` among the chips of its parent through the drop-before rule of the drag
  const stepper = (siblings: ScopeNode[], id: string) => (step: -1 | 1) => {
    const pair = stepMove(siblings.map((s) => s.id), id, step);
    if (!pair) return;
    keep(id);
    onMove(pair[0], pair[1]);
  };
  const drop = () => { setDragged(null); setOver(null); };
  const draggedAs = (id: string, group: boolean) => (e: React.DragEvent) => {
    if (group) e.stopPropagation();
    setDragged({ id, parent: parentId(id), group });
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };
  const box = (n: ScopeNode) => {
    const s = checkState(n, shown);
    return { checked: s.checked, mixed: s.mixed, label: t('Show {name}', { name: chipLabel(root, n.id) }), onChange: () => onShown(n.kids ? toggleNode(root, shown, n.id) : toggleLeaf(root, shown, n.id)) };
  };
  // the 401k with its money sources: a click on it shows only it, every source again; its ▶ folds the sources
  const k401Chip = (n: ScopeNode, siblings: ScopeNode[], p: NonNullable<typeof parts>) => {
    const open = !folded(n.id);
    const name = PART_NAME();
    const hint = PART_HINT();
    return (
      <div key={n.id} className="flex flex-none items-center" data-k401>
        {leafChip(n, siblings, { open, fold: { label: t('Fold or unfold the money sources'), onFold: () => onFold(n.id) }, press: () => p.onChange({ ticked: new Set([LEAF_401K]), hidden: [] }) })}
        <div className={`hslide ${open ? 'open' : ''}`} inert={!open}><div>
          {ADP_SOURCES.map((s) => (
            <Chip key={s} kind="part" active={partOnly(shown, p.hidden, s)} label={name[s]} title={t('{hint}. A filter of the 401k rows; the balance is never split', { hint: hint[s] })}
              press={() => p.onChange(pickPart(root, shown, s))} data-scope={`part:${s}`}
              check={{ checked: partOn(shown, p.hidden, s), label: t('Show {name}', { name: name[s] }), onChange: () => p.onChange(flipPart(root, shown, p.hidden, s)) }} />
          ))}
        </div></div>
      </div>
    );
  };
  const leafChip = (n: ScopeNode, siblings: ScopeNode[], k401?: { open: boolean; fold: { label: string; onFold: () => void }; press: () => void }) => {
    if (n.id === LEAF_401K && parts && !k401) return k401Chip(n, siblings, parts);
    const mine = dragged && !dragged.group && dragged.parent === parentId(n.id) && dragged.id !== n.id;
    const late = n.id.startsWith(FIDELITY_LEAF) ? behind?.get(n.id.slice(FIDELITY_LEAF.length)) : undefined;
    return (
      <Chip key={n.id} kind="account" active={framed.has(n.id)} label={chipLabel(root, n.id)} check={box(n)} {...(k401 ? { open: k401.open, fold: k401.fold } : {})}
        title={late ? `${leafTitle(n)}\n${t('Positions read {at}: more than a day before the newest read', { at: late })}` : leafTitle(n)} data-behind={late ? true : undefined}
        extra={`${late ? '!text-[var(--warn)]' : ''} ${over === n.id ? 'outline-2 outline-dashed outline-[var(--brand)]' : ''} ${dragged?.id === n.id ? 'opacity-50' : ''}`}
        press={k401 ? k401.press : () => onShown(onlyNode(root, n.id))} move={stepper(siblings, n.id)} onBlur={() => keep(null)} data-scope={n.id}
        draggable onDragStart={draggedAs(n.id, false)} onDragEnd={drop}
        onDragOver={(e) => { if (mine) { e.preventDefault(); setOver(n.id); } }}
        onDragLeave={() => setOver((o) => (o === n.id ? null : o))}
        onDrop={(e) => { e.preventDefault(); if (mine) onMove(dragged.id, n.id); drop(); }} />
    );
  };
  const groupChip = (g: ScopeNode, siblings: ScopeNode[]) => {
    const open = !folded(g.id);
    const kids = chipKids(root, g);
    const mine = dragged && dragged.group && dragged.parent === parentId(g.id) && dragged.id !== g.id;
    return (
      <div key={g.id} className={`flex flex-none items-center pl-1.5 ${over === g.id ? 'rounded-lg outline-2 outline-dashed outline-[var(--brand)]' : ''} ${dragged?.id === g.id ? 'opacity-50' : ''}`}
        onDragOver={(e) => { if (mine) { e.preventDefault(); setOver(g.id); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === g.id ? null : o)); }}
        onDrop={(e) => { if (mine) { e.preventDefault(); onMove(dragged.id, g.id); } drop(); }}>
        <Chip kind={g.kind === 'source' ? 'source' : 'group'} active={framed.has(g.id)} open={open} label={chipLabel(root, g.id)} check={box(g)}
          title={t('{name}: click to fold or unfold, drag to move the group', { name: g.name })}
          press={() => onFold(g.id)} move={stepper(siblings, g.id)} onBlur={() => keep(null)} data-scope={g.id}
          draggable onDragStart={draggedAs(g.id, true)} onDragEnd={drop} />
        <div className={`hslide ${open ? 'open' : ''}`} inert={!open}><div>{kids.map((k) => (k.kids ? groupChip(k, kids) : leafChip(k, kids)))}</div></div>
      </div>
    );
  };
  const top = chipKids(root, root);
  const allOpen = !folded(root.id);
  return (
    // the root chip stays on the very left, the rest after it scrolls (owner 2026-11-24); the strip is as wide as its chips
    // and sits in the middle between the logo and the buttons when they all fit (owner 2026-11-24)
    <div ref={bar} className={`flex min-w-0 items-center justify-center ${className ?? ''}`} data-accounts-bar>
      {/* like the groups (owner 2026-11-24): ticked = every account, partly = some; a click ticks all or clears all */}
      <Chip kind="all" active={framed.has(root.id)} open={allOpen} label={chipLabel(root, root.id)} check={box(root)} title={t('Click to fold or unfold all groups')}
        press={() => onFold(root.id)} data-scope={root.id} />
      <div className={`hslide min-w-0 ${allOpen ? 'open' : ''}`} inert={!allOpen}><div>
      <EdgeScrollRow label={t('Accounts')} items="[data-scope]" storeKey="accounts.strip-scroll" prevLabel={t('Previous accounts')} nextLabel={t('Next accounts')} className="flex-auto">
        {top.map((k) => (k.kids ? groupChip(k, top) : leafChip(k, top)))}
      </EdgeScrollRow>
      </div></div>
    </div>
  );
}

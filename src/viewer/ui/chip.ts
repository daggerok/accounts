/// <reference lib="esnext" />
// The chips of the navbar strip (accounts of Fidelity, money sources of the 401k), one look for both (rules/reusable-components)
// one background for every chip, the line tells the level (owner 2026-11-28: no lighter fill for the accounts): All
// accounts the thickest solid line, a group a thinner dashed one, an account the thinnest solid one, its name bold.
// The chip that is the scope has its own line in the brand colour, one pixel thicker (no grey line inside a ring)
const CHIP_LINE = { all: 'border-2 font-normal', group: 'border-[1.5px] border-dashed font-normal', account: 'border font-semibold' };
export const chipClass = (kind: 'all' | 'group' | 'account', active: boolean): string =>
    `flex h-8 flex-none cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-sm transition-colors border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${CHIP_LINE[kind]} ${active ? '!border-solid !border-[var(--brand)] ring-1 ring-[var(--brand)]' : ''}`;

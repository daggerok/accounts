import { t } from '../app/i18n';
import { Check } from './Check';

// The head row of a group in the columns window (owner 2026-12-12): the checkbox selects or clears the whole group as
// before; the rest of the row (arrow, name, selected/total) is one button that folds or opens the group, Tab reaches it,
// Enter and Space press it. The counter stays visible folded; the rules are in app/column-groups.ts
export function ColumnGroupHead({ name, on, total, open, onToggleAll, onToggleOpen }: { name: string; on: number; total: number; open: boolean; onToggleAll: () => void; onToggleOpen: () => void }) {
  return (
    <div className={`flex min-h-8 shrink-0 items-center gap-2 px-2 rounded-md bg-slate-100 font-medium dark:bg-slate-800`} data-column-group-head>
      <Check bare label={t('Select all')} checked={on === total} mixed={on > 0 && on < total} onChange={onToggleAll} />
      <button type="button" className="flex min-h-8 min-w-0 flex-1 items-center gap-2 text-left outline-none keys-focus:text-brand" aria-expanded={open}
        title={open ? t('Collapse section') : t('Expand section')} onClick={onToggleOpen} data-column-group-toggle>
        <span className="inline-block w-3 flex-none text-xs text-muted" aria-hidden="true">{open ? '▾' : '▸'}</span>
        <span className="flex-1 break-words py-0.5 leading-tight">{name}</span>
        <span className="text-xs font-normal text-muted">{on}/{total}</span>
      </button>
    </div>
  );
}

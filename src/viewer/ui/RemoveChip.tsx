import { RemoveButton } from './RemoveButton';

// A chip with a ✕ on its left that takes it out: a shown column of a screen (ui/ScreenEditor.tsx), a selected screen
// (ui/PickedLine.tsx); `note` is a muted addition that tells two chips of the same name apart
export function RemoveChip({ label, note, removeLabel, onRemove }: { label: string; note?: string; removeLabel: string; onRemove: () => void }) {
  return (
    <span className="inline-flex flex-none items-center gap-1.5 whitespace-nowrap rounded-full bg-white py-1 pl-1.5 pr-3 text-xs font-medium text-slate-700 shadow-sm ring-1 ring-inset ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
      <RemoveButton small label={removeLabel} onClick={onRemove} />
      <span>{label}{note && <span className="font-normal text-muted"> · {note}</span>}</span>
    </span>
  );
}

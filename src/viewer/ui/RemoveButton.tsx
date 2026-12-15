import { CloseIcon } from './icons';
import { roundClass } from './Pills';

// The ✕ that takes a row or a chip away (owner 2026-12-15: "these X are no usable here"): a real round icon button, not a text
// glyph, so it is seen and easy to hit. `small` fits inside a chip
export function RemoveButton({ label, onClick, small }: { label: string; onClick: () => void; small?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className={`${roundClass(false)} ${small ? '!h-5 !w-5 [&_svg]:size-3' : '[&_svg]:size-4'} hover:!bg-red-100 hover:!text-red-600 dark:hover:!bg-red-950 dark:hover:!text-red-400`}>
      <CloseIcon />
    </button>
  );
}

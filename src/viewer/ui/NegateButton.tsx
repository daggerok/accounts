import { pillStyle, roundClass } from './Pills';

// The `!` of a rule or a group (plan composable-screener, step 2): turns it around, pressed while it is turned
export function NegateButton({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" data-negate aria-pressed={on} aria-label={label} title={label} onClick={onToggle}
      className={`${roundClass(false)} font-bold ${on ? '!bg-amber-100 !text-amber-700 dark:!bg-amber-900/50 dark:!text-amber-300' : ''}`} style={pillStyle(false)}>!</button>
  );
}

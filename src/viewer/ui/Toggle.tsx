/// <reference lib="esnext" />

export interface ToggleOption<T extends string> { value: T; text: React.ReactNode; title: string }

// One switch for two choices (owner 2026-11-24: "toggle here, not two buttons", only one view at a time): both choices
// stay readable, the thumb slides under the one in use, a click anywhere flips it. The look of every choice of one
// (Pills.tsx TRACK, segmentClass: the shared track, a raised thumb; owner 2026-12-01: "use this style to replace these
// circles with % and $"), as tall as a row of Pills, 24 px, with letters of their size (owner 2026-12-03: "same font
// size / high as we have here", the Accounts sort pills): the same padding and line, a glyph switch draws icons of the
// letters' height (ui/icons.tsx PieIcon, BarsIcon), a ◔ of the font was half as tall
// `disabled`: dimmed, a click changes nothing, and `hint` (why it is off) is its tooltip. aria-disabled, not the
// attribute, so the hint still shows on hover and the switch stays reachable with the keys
// `picks`: a click on a choice picks that choice instead of flipping (the % | $ of a balance chart in the Line view, owner
// 2026-12-07: a click on % shows the candles in %, also when % is the one already set); the keys still flip
export function Toggle<T extends string>({ value, a, b, label, onChange, disabled = false, hint, picks = false }: { value: T; a: ToggleOption<T>; b: ToggleOption<T>; label: string; onChange: (v: T) => void; disabled?: boolean; hint?: string; picks?: boolean }) {
  const second = value === b.value;
  const text = (on: boolean) => `relative z-10 grid w-7 place-items-center py-0.5 font-medium transition-colors duration-200 ${on ? 'text-slate-900 dark:text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'}`;
  return (
    <button type="button" role="switch" aria-checked={second} aria-label={label} title={disabled && hint ? hint : second ? a.title : b.title}
      aria-disabled={disabled || undefined} onClick={(e) => {
        if (disabled) return;
        const half = picks ? (e.target as Element).closest?.('[data-half]')?.getAttribute('data-half') : null;
        onChange(half === 'a' ? a.value : half === 'b' ? b.value : second ? a.value : b.value);
      }} data-toggle={value}
      className={`relative inline-grid flex-none ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} grid-cols-2 items-stretch rounded-xl bg-slate-100 p-0.5 text-xs dark:bg-slate-800`}>
      <span aria-hidden className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-0.125rem)] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none dark:bg-slate-600 ${second ? 'translate-x-full' : ''}`} />
      <span className={text(!second)} data-half="a">{a.text}</span>
      <span className={text(second)} data-half="b">{b.text}</span>
    </button>
  );
}


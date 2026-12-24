/// <reference lib="esnext" />
import { useId, useRef, type ReactNode } from 'react';
import { Tip } from './Tip';
import { useOutsidePress } from './useOutsidePress';
import { useRestTip } from './useRestTip';

// The head line of a card: the title in the brand colour (owner 2026-11-24: the green of "Fidelity" in the logo), `lead`
// right after it, `tools` at the top right corner. On a phone the chips start on the title's line and run on to the next
// lines (owner 2026-11-27; index.css .card-head). Used by Card and the two Activity cards
export function CardHead({ title, hint, lead, tools }: { title: string; hint: string; lead?: ReactNode; tools?: ReactNode }) {
  return (
    <div className="card-head flex flex-wrap items-center gap-x-3 gap-y-2">
      <CardTitle title={title} hint={hint} />
      {lead}
      <span className="card-tools -my-1 ml-auto flex items-center gap-2">{tools}</span>
    </div>
  );
}

/** a card's title, also drawn by a card whose head row is its table's column head (the Accounts card, ui/AccountRow.tsx)
 * and by the ⤢ window. Every title says what its card shows and how to read it (owner 2026-12-22): the themed tooltip
 * while the pointer rests on it, and on a tap or a click, which a second one or a press elsewhere closes (the second click
 * of a double click, which selects a word of the title, closes nothing) */
export function CardTitle({ title, hint, className = '' }: { title: ReactNode; hint?: string; className?: string }) {
  const { shown, show, rest, hide } = useRestTip();
  const button = useRef<HTMLButtonElement>(null);
  const tapped = useRef(false);
  const id = useId();
  useOutsidePress([button], () => { tapped.current = false; hide(); }, shown);
  return (
    <h2 className={`text-lg font-semibold ${className}`} style={{ color: 'var(--brand)' }}>
      {hint ? (
        <button ref={button} type="button" data-tips className="text-left [font:inherit] outline-none keys-focus:underline" aria-describedby={shown ? id : undefined} data-title-hint={hint}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') rest(); }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') { tapped.current = false; hide(); } }}
          onFocus={() => { if (document.documentElement.hasAttribute('data-keys')) show(); }}
          onBlur={() => { tapped.current = false; hide(); }}
          onClick={(e) => { if (e.detail > 1) return; tapped.current = !tapped.current; if (tapped.current) show(); else hide(); }}>{title}</button>
      ) : title}
      {shown && hint && (
        <Tip id={id} anchor={button.current} width={320} data-title-tip>
          <span className="whitespace-pre-line text-left font-normal">{hint}</span>
        </Tip>
      )}
    </h2>
  );
}

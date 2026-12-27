/// <reference lib="esnext" />
import { type ReactNode } from 'react';
import { HintButton } from './HintButton';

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
 * (ui/HintButton.tsx: the pointer resting on it, a tap or a click) */
export function CardTitle({ title, hint, className = '' }: { title: ReactNode; hint?: string; className?: string }) {
  return (
    <h2 className={`text-lg font-semibold ${className}`} style={{ color: 'var(--brand)' }}>
      {hint ? <HintButton hint={hint} width={360} tipData={{ 'data-title-tip': true }} className="text-left [font:inherit]" data-title-hint={hint}>{title}</HintButton> : title}
    </h2>
  );
}

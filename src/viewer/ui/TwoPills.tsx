/// <reference lib="esnext" />
import { pairOn, togglePair, type Pair } from '../app/pair';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

// Two pills that narrow a card, each on and off on its own (app/pair.ts): Funds and Stocks (KindFilter), Qualified and
// Ordinary (TaxFilter); both on or both off shows everything
export function TwoPills<A extends string, B extends string>({ value, a, b, label, title, onChange, name }: { value: Pair<A, B>; a: { key: A; text: string }; b: { key: B; text: string }; label: string; title: string; onChange: (v: Pair<A, B>) => void; name: string }) {
  const pill = (k: A | B, text: string) => (
    <button type="button" aria-pressed={pairOn(value, k)} className={pillClass(pairOn(value, k))} style={pillStyle(pairOn(value, k))} onClick={() => onChange(togglePair(value, k, a.key, b.key))}>{text}</button>
  );
  return (
    <div role="group" aria-label={label} data-pair={name} data-value={value} className={`flex flex-none items-center ${PILL_GAP}`} title={title}>
      {pill(a.key, a.text)}
      {pill(b.key, b.text)}
    </div>
  );
}

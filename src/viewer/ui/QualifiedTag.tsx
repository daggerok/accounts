import type { TaxTone } from '../app/qualified';
import { TONE_CLASS } from './taxTone';

// How a ticker's dividends are taxed, a small word after it (owner 2026-11-28; never empty since 2026-11-29; the words
// capitalized, owner 2026-12-01: "use Capitalized"; nothing for a security that pays no dividend, 2026-12-01): coloured
// by kind like the allocation slices (owner 2026-12-02: qualified --s4, ordinary --s2, tax-free green), the rest quiet.
// The words come from app/qualified.ts
export function QualifiedTag({ text, hint, tone, className = '' }: { text: string; hint: string; tone: TaxTone; className?: string }) {
  return (
    <span className={`whitespace-nowrap text-xs ${TONE_CLASS[tone]} ${className}`} title={hint} data-qualified={tone}>
      {text}
    </span>
  );
}

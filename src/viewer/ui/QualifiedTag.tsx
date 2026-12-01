// How a ticker's dividends are taxed, a small word after it (owner 2026-11-28; never empty since 2026-11-29; the words
// capitalized, owner 2026-12-01: "use Capitalized"; nothing for a security that pays no dividend, 2026-12-01): the
// good kinds (qualified, tax-free) in the gain colour, the rest quiet. The words come from app/qualified.ts
export function QualifiedTag({ text, hint, good, className = '' }: { text: string; hint: string; good: boolean; className?: string }) {
  return (
    <span className={`whitespace-nowrap text-xs ${good ? 'text-[var(--gain)]' : 'text-slate-500 dark:text-slate-400'} ${className}`} title={hint} data-qualified={good ? 'good' : 'plain'}>
      {text}
    </span>
  );
}

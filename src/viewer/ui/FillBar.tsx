/// <reference lib="esnext" />

// A thin track filled from the left (rules/reusable-components.md: one bar for every "how far along" line): the share of
// the Income card's expected total already received, an allocation slice of the whole, how much of the way to the next
// tax rate is used on Fidelity Taxes. `pct` is 0 to 100, clamped; `color` the fill, the brand colour by default
export function FillBar({ pct, color = 'var(--brand)', title, className = '', name }: { pct: number; color?: string; title?: string; className?: string; name?: string }) {
  const w = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  return (
    <div className={`h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 ${className}`} title={title} data-fill-bar={name}>
      <div className="h-1.5 rounded-full transition-[width] duration-300" style={{ width: `${w}%`, background: color }} />
    </div>
  );
}

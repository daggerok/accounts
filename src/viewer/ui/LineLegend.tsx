/// <reference lib="esnext" />

// The legend under a chart of two lines (rules/reusable-components.md): the main one solid in its colour, the other dashed
// and muted, as TwoLines and LineChart draw them. The Portfolio value and Performance cards of Growth analytics
export function LineLegend({ main, other, color = 'var(--brand)' }: { main: string; other: string; color?: string }) {
  return (
    <div className="flex gap-4 text-xs text-muted" data-line-legend>
      <span><span className="mr-1 inline-block h-0.5 w-4 align-middle" style={{ background: color }} />{main}</span>
      <span><span className="mr-1 inline-block w-4 border-t-2 border-dashed align-middle" style={{ borderColor: 'var(--muted)' }} />{other}</span>
    </div>
  );
}

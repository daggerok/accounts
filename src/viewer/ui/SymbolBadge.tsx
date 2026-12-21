/// <reference lib="esnext" />
// A round badge with the first letters of a ticker, the stand-in for a company logo (the app has no logo images): the
// drill-down of the Categories page draws one before every ticker. The colour is the row's colour in the donut
export const SymbolBadge = ({ symbol, color }: { symbol: string; color: string }) => (
  <span className="flex size-7 flex-none select-none items-center justify-center rounded-full text-[0.65rem] font-semibold text-white" style={{ background: color }} aria-hidden data-symbol-badge>{symbol.slice(0, 2).toUpperCase()}</span>
);

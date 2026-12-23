/// <reference lib="esnext" />
import { TickerLogo } from './TickerLogo';

// A ticker drawn as plain text, its logo after it: for the places where the ticker is no button (a row that opens on a
// click, a legend, a window title); a running line of tickers has no logos (ui/Tickers.tsx). A clickable ticker is ui/TickerButton.tsx
export function TickerText({ symbol }: { symbol: string }) {
  return <>{symbol}<TickerLogo symbol={symbol} /></>;
}

/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { TickerButton } from './TickerButton';

// A line of tickers with no commas, only space between them (owner 2026-12-16: a comma wrapped to the start of the next
// line); each ticker is one unbreakable item (the Summary cards Near a 52-week high or low and Sweeps): a ticker opens its
// charts (owner 2026-12-02 for stocks, 2026-12-09 for every ticker). `tone`: near a high green, near a low red (owner
// 2026-11-24); `plain` the text colour (the Sweeps lists are signals, not a profit or a loss). One ticker once; `after`
// what follows a ticker (the Sweeps chips). No logos: in a running line the colour of the text is the message (near a high or
// a low), logos of any width and colour would cover it and move the wraps; the ⤢ table of the card has them
type TickerTone = 'gain' | 'loss' | 'plain';
export function Tickers({ ps, tone, title, after }: { ps: Position[]; tone: TickerTone; title: string; after?: (p: Position) => React.ReactNode }) {
  const one = Array.from(new Map(ps.map((p) => [p.symbol, p] as [string, Position])).values());
  const cls = tone === 'plain' ? '' : tone;
  return (
    <div title={title} data-tickers={tone}>
      {one.map((p) => (
        <span key={p.symbol} className="mr-3 inline-block whitespace-nowrap">
          <TickerButton symbol={p.symbol} p={p} logo={false} className={`${cls} font-medium`} />
          {after?.(p)}
        </span>
      ))}
    </div>
  );
}

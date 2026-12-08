/// <reference lib="esnext" />
import type { Position } from '../../shared/model';
import { FundamentalsLink, hasFundamentals } from './Fundamentals';

// A line of tickers, the commas plain (the Summary cards Near a 52-week high or low and Sweeps): a stock's ticker opens its
// Fundamentals window (owner 2026-12-02), an ETF's stays plain text. `tone`: near a high green, near a low red (owner
// 2026-11-24); `plain` the text colour (the Sweeps lists are signals, not a profit or a loss). One ticker once; `after`
// what follows a ticker (the Sweeps chips)
export type TickerTone = 'gain' | 'loss' | 'plain';
export function Tickers({ ps, tone, title, after }: { ps: Position[]; tone: TickerTone; title: string; after?: (p: Position) => React.ReactNode }) {
  const one = Array.from(new Map(ps.map((p) => [p.symbol, p] as [string, Position])).values());
  const cls = tone === 'plain' ? '' : tone;
  return (
    <div title={title} data-tickers={tone}>
      {one.map((p, i) => (
        <span key={p.symbol}>{i > 0 && <span className="text-slate-400">, </span>}
          {hasFundamentals(p)
            ? <FundamentalsLink p={p} className={`${cls} font-medium underline decoration-dotted underline-offset-2 hover:decoration-solid`}>{p.symbol}</FundamentalsLink>
            : <span className={`${cls} font-medium`}>{p.symbol}</span>}
          {after?.(p)}
        </span>
      ))}
    </div>
  );
}

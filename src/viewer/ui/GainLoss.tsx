import { signedPct, signedUsd, tone } from '../app/format';

// "+$12.30 (+1.25%)" in the gain or loss colour: the one way every card writes a change in $ and %. `stack`: on a phone the
// % goes under the $, for a table cell that must fit beside the name
export function GainLoss({ usd, pct, className = '', stack = false }: { stack?: boolean; usd: number | undefined | null; pct: number | undefined | null; className?: string }) {
  return <span className={`num ${tone(usd)} ${className}`}>{signedUsd(usd)} <span className={stack ? 'max-sm:block' : undefined}>({signedPct(pct)})</span></span>;
}

/// <reference lib="esnext" />
import { chartable } from '../app/fundamentals';
import { held, heldKey, openFundamentals, type Charted } from '../app/fund-window';
import { t } from '../app/i18n';
import { TickerLogo } from './TickerLogo';
import { useStore } from './useStore';

// A ticker that opens its charts (owner 2026-12-09: "we want to have clickable tickers so we can open charts right away",
// "whenever we have that ticker seen, its better to be clickable"): the one component of every ticker drawn on a page. A
// click opens the Fundamentals window over the current page, on the charts (app/fund-window.ts, ui/FundamentalsHost.tsx).
// It looks like the plain text and shows it is a button only on hover and for the keyboard; cash, pending lines and what
// is no ticker stay plain text (app/fundamentals.ts chartable). `p`: the row when the page has one, else the type of the
// held security of that ticker decides whether a Stocks page exists too (a stock), none known: the charts alone. The logo
// of the ticker follows the text (ui/TickerLogo.tsx); `logo={false}` leaves it out, `logo="small"` is for a ticker in small text
const LOOK = 'cursor-pointer rounded-sm text-left outline-none hover:text-brand hover:underline hover:decoration-dotted hover:underline-offset-2 keys-focus:text-brand keys-focus:underline';
export function TickerButton({ symbol, p, className = '', logo = true, children }: { symbol: string; p?: Charted; className?: string; logo?: boolean | 'small'; children?: React.ReactNode }) {
  const known = useStore(held);
  const security: Charted = p ?? known.get(heldKey(symbol)) ?? { symbol };
  if (!chartable(security)) return <span className={className}>{children ?? symbol}</span>;
  const title = t('Charts of {symbol}', { symbol });
  return (
    <button type="button" className={`${LOOK} ${className}`} title={title} aria-label={title} onClick={(e) => openFundamentals(security, e.currentTarget)} data-ticker={symbol}>{children ?? symbol}{logo && <TickerLogo symbol={symbol} small={logo === 'small'} />}</button>
  );
}

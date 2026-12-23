/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { LOGOS, LOGO_MIN_SIDE, LOGO_MIN_SIDE_SMALL, logoBox, logoEm, logoOf, logoUrl } from '../app/ticker-logos';
import { useStore } from './useStore';

// The logo of a ticker from the Stocks feed (plan ticker-logos), right after the ticker text. No logo, a failed image or
// no index: nothing is drawn, no placeholder (owner 2026-12-22). White tile so dark logos read in the dark theme. Sized in
// em, so it is as large beside a window title as beside small text (app/ticker-logos.ts logoEm); -my-1 keeps it out of the
// line's height, so rows with and without a logo are equally tall and nothing moves when the logos arrive; max-w-none: the
// reset's max-width of 100% let a table column count a logo as 0 wide, and it lay over the next column
// `small`: beside small text, a logo that would be a speck there is left out
export function TickerLogo({ symbol, small = false }: { symbol: string; small?: boolean }) {
  const state = useStore(LOGOS.store);
  const [broken, setBroken] = useState('');
  useEffect(() => { void LOGOS.ensure(); }, []);
  const logo = logoOf(state, symbol);
  const box = logo ? logoBox(logo.width, logo.height, small ? LOGO_MIN_SIDE_SMALL : LOGO_MIN_SIDE) : null;
  if (!logo || !box || broken === logo.file) return null;
  return <img src={logoUrl(logo.file)} alt="" width={box.width} height={box.height} style={logoEm(box)} loading="lazy" decoding="async" draggable={false} onError={() => setBroken(logo.file)} className="-my-1 ml-1.5 inline-block max-w-none flex-none select-none rounded-[3px] bg-white object-contain p-px align-middle" data-ticker-logo={symbol} />;
}

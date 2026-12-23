/// <reference lib="esnext" />
import { useEffect, useState } from 'react';
import { LOGOS, logoBox, logoOf, logoUrl } from '../app/ticker-logos';
import { useStore } from './useStore';

// The logo of a ticker from the Stocks feed (plan ticker-logos), right after the ticker text. No logo, a failed image or
// no index: nothing is drawn, no placeholder (owner 2026-12-22). White tile so dark logos read in the dark theme
export function TickerLogo({ symbol }: { symbol: string }) {
  const state = useStore(LOGOS.store);
  const [broken, setBroken] = useState('');
  useEffect(() => { void LOGOS.ensure(); }, []);
  const logo = logoOf(state, symbol);
  const box = logo ? logoBox(logo.width, logo.height) : null;
  if (!logo || !box || broken === logo.file) return null;
  return <img src={logoUrl(logo.file)} alt="" width={box.width} height={box.height} loading="lazy" decoding="async" draggable={false} onError={() => setBroken(logo.file)} className="ml-1.5 inline-block flex-none select-none rounded-[3px] bg-white object-contain p-px align-middle" data-ticker-logo={symbol} />;
}

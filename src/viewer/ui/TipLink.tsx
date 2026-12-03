/// <reference lib="esnext" />
import { useEffect, useRef, useState } from 'react';
import { tapOpens } from '../app/tap-link';

// A link to another tab whose words would take too much room (the ticker of the chart window, owner 2026-12-03: "arrow
// should be right next to ticker", "or as we click on ticker"): what it does is its tooltip. A mouse sees it on hover and
// a click opens the link; a touch screen has no hover, so the first tap shows the tooltip and the second opens it
// (rule app/tap-link.ts). A tap elsewhere or 4 s hide the tooltip again
export function TipLink({ href, tip, className = '', children }: { href: string; tip: string; className?: string; children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!shown) return undefined;
    const away = (e: PointerEvent): void => { if (!(e.target instanceof Node && box.current?.contains(e.target))) setShown(false); };
    const timer = setTimeout(() => setShown(false), 4000);
    document.addEventListener('pointerdown', away, true);
    return () => { clearTimeout(timer); document.removeEventListener('pointerdown', away, true); };
  }, [shown]);
  const onClick = (e: React.MouseEvent<HTMLAnchorElement>): void => {
    const touch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches;
    if (tapOpens(touch, shown)) { setShown(false); return; }
    e.preventDefault();
    setShown(true);
  };
  return (
    <a ref={box} href={href} target="_blank" rel="noreferrer" title={tip} onClick={onClick} className={`relative ${className}`} data-tip-link>
      {children}
      {shown && <span role="tooltip" className="absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-normal text-slate-700 shadow dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{tip}</span>}
    </a>
  );
}

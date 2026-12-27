// The tiles of the periods side by side, as many columns of at least 120 px as fit: the Income and the Income received
// cards. Where the card holds only two columns (under 392 px: 3 × 120 + 2 × 16), a third period takes the whole line, so
// no half stays empty (owner 2026-12-27). The card's own width decides (a container query), not the window's
const TILES = 'grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-x-4 [&>:nth-child(3):last-child]:col-span-full @min-[24.5rem]:[&>:nth-child(3):last-child]:col-auto';

export function PeriodTiles({ className = '', children, ...marks }: React.ComponentProps<'div'>) {
  return <div className="@container"><div className={`${TILES} ${className}`} {...marks}>{children}</div></div>;
}

/// <reference lib="esnext" />

// A group of controls in a card head that stands apart from the others (owner 2026-12-01: "separate options and
// multiselections, then we wouldn't need to separate it visually"): passed as the card's `lead`, it fills the room
// between the title and the card's tools and stands in its middle or at its right; on a phone it takes a line of its own
// under the title's, at the right edge like every line of chips. A choice of one (periods, % or $) and a set of chips
// (Funds Stocks, MTD QTD ...) of one card never stand side by side: one of them goes here, the other to the tools
export function HeadGroup({ place, children, name }: { place: 'middle' | 'right'; children: React.ReactNode; name?: string }) {
  return <div className={`flex flex-1 items-center gap-1 ${place === 'middle' ? 'justify-center' : 'justify-end'} max-sm:order-last max-sm:basis-full max-sm:justify-end`} data-head-group={name ?? place}>{children}</div>;
}

/// <reference lib="esnext" />

// A group of controls in a card head that stands apart from the others (owner 2026-12-01: "separate options and
// multiselections, then we wouldn't need to separate it visually"): passed as the card's `lead`, it fills the room
// between the title and the card's tools and stands in its middle or at its right; on a phone it takes a line of its own
// under the title's, at the right edge like every line of chips. A choice of one (periods, % or $) and a set of chips
// (Funds Stocks, MTD QTD ...) of one card never stand side by side: one of them goes here, the other to the tools
const PLACE = { middle: 'justify-center', right: 'justify-end' } as const;
// on a phone: `own` = a line of its own at the right edge (as before); `share` = the line under the title's, at its left,
// the card's tools at its right; `title` = on the title's line, right after the title
const PHONE = { own: 'max-sm:order-last max-sm:basis-full max-sm:justify-end', share: 'max-sm:order-3 max-sm:justify-start', title: 'max-sm:justify-start' } as const;

export function HeadGroup({ place, phone = 'own', children, name }: { place: 'middle' | 'right'; phone?: 'own' | 'share' | 'title'; children: React.ReactNode; name?: string }) {
  return <div className={`flex flex-1 items-center gap-1 ${PLACE[place]} ${PHONE[phone]}`} data-head-group={name ?? place} data-phone={phone}>{children}</div>;
}

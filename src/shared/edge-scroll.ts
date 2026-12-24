/// <reference lib="esnext" />
// Ported from daggerok/gex src/edge-scroll.ts (owner 2026-11-24: the accounts strip in the navbar scrolls like the gex
// Expirations and Levels panels). Pure view geometry, unit tested; ui/EdgeScrollRow.tsx measures and scrolls
/** Which sides of a horizontal scroller have more content: a fade and a button show on those sides. */
export interface ScrollEdges {
  left: boolean;
  right: boolean;
}

/** Scroll positions within this many px of an end count as that end: sub-pixel widths, and the 2 px room the chips keep
 * for their focus ring (the folding groups overflow by it), so a strip that fits shows no fade and no arrow */
const EDGE_EPSILON_PX = 2;

/** The sides of a scroller (its scrollLeft, clientWidth and scrollWidth) that have more content. */
export function scrollEdges(scrollLeft: number, clientWidth: number, scrollWidth: number): ScrollEdges {
  return {
    left: scrollLeft > EDGE_EPSILON_PX,
    right: scrollLeft + clientWidth < scrollWidth - EDGE_EPSILON_PX,
  };
}

/**
 * The scrollLeft that brings the next (`dir` 1) or the previous (`dir` -1) chip fully into view, or null when there is
 * none. `chips` are the chips' left and right edges in the scroller's content coordinates, in order. `inset` is the width
 * a button and its fade cover at an edge: a chip under it counts as hidden, and the revealed chip ends `inset` px inside
 * the edge so the button does not cover it. The result is clamped to the scroll range.
 */
export function edgeScrollTarget(
  chips: ReadonlyArray<{ left: number; right: number }>,
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
  dir: 1 | -1,
  inset: number,
): number | null {
  const max = Math.max(0, scrollWidth - clientWidth);
  const clamp = (x: number) => Math.min(max, Math.max(0, x));
  if (dir === 1) {
    const viewRight = scrollLeft + clientWidth - inset;
    const next = chips.find((c) => c.right > viewRight + EDGE_EPSILON_PX);
    return next ? clamp(next.right - clientWidth + inset) : null;
  }
  const viewLeft = scrollLeft + inset;
  let prev: { left: number; right: number } | undefined;
  for (const c of chips) if (c.left < viewLeft - EDGE_EPSILON_PX) prev = c;
  return prev ? clamp(prev.left - inset) : null;
}

/**
 * The scrollLeft that brings one chip (the chosen one) fully into view, `band` px inside the edge a button covers, or
 * null when it is in view already. A row too narrow for the band on both sides holds the chip in its middle. A chip at an end of the row needs no inset there: no button shows at that end.
 */
export function revealTarget(chip: { left: number; right: number }, scrollLeft: number, clientWidth: number, scrollWidth: number, band: number): number | null {
  const max = Math.max(0, scrollWidth - clientWidth);
  const clamp = (x: number) => Math.min(max, Math.max(0, x));
  const inset = Math.min(band, Math.max(0, (clientWidth - (chip.right - chip.left)) / 2));
  const hiddenLeft = chip.left < scrollLeft + (scrollLeft > EDGE_EPSILON_PX ? inset : 0) - EDGE_EPSILON_PX;
  const hiddenRight = chip.right > scrollLeft + clientWidth - (scrollLeft < max - EDGE_EPSILON_PX ? inset : 0) + EDGE_EPSILON_PX;
  const target = hiddenLeft ? clamp(chip.left - inset) : hiddenRight ? clamp(chip.right - clientWidth + inset) : scrollLeft;
  return Math.abs(target - scrollLeft) > EDGE_EPSILON_PX ? target : null;
}

/** the fade of a row this wide: `px`, less in a narrow row, so one chip of 44 px between the two arrows (`clear` px each) stays opaque */
export const edgeFadePx = (width: number, px: number, clear: number): number => Math.max(4, Math.min(px, Math.floor((width - 2 * clear - 44) / 2)));

/**
 * The CSS mask that fades the clipped sides of the row (`px` wide) and leaves the rest opaque; null with nothing clipped.
 * A mask (not a gradient overlay) so it works on any panel background, theme and palette.
 */
export function edgeFadeMask(edges: ScrollEdges, px: number, clear = 0): string | null {
  if (!edges.left && !edges.right) return null;
  // `clear` px at a clipped edge are fully hidden (the arrow sits there, no text under it), then the fade
  const left = !edges.left ? '#000 0' : clear ? `transparent 0, transparent ${clear}px, #000 ${clear + px}px` : `transparent 0, #000 ${px}px`;
  const right = !edges.right ? '#000 100%' : clear ? `#000 calc(100% - ${clear + px}px), transparent calc(100% - ${clear}px), transparent 100%` : `#000 calc(100% - ${px}px), transparent 100%`;
  return `linear-gradient(to right, ${left}, ${right})`;
}

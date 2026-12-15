/// <reference lib="esnext" />

// The text of the Positions tab while a screen is applied (owner 2026-12-14: "instead of Positions txt we should see text
// DRIPs when filter is applied", "but text shouldnt jump"): the screen's name takes the place of the page name, and both
// share one grid cell, the page name kept invisible as the sizer, so the tab keeps its width and its neighbors (the merge button after it) do not move; a long
// name is cut with an ellipsis inside that width (w-0 min-w-full: it fills the cell but adds nothing to its size)
export function TabText({ name, shown }: { name: string; shown: string }) {
  return (
    <span className="grid" title={name}>
      <span aria-hidden="true" className="invisible [grid-area:1/1]">{name}</span>
      <span className="w-0 min-w-full truncate text-center [grid-area:1/1]" title={shown}>{shown}</span>
    </span>
  );
}

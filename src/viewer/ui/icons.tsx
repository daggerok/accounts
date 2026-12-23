// Line icons for the card corners (owner 2026-11-24: the ⤢ glyph was too small, then a bit too big): an 18 px box whose
// drawing (13.5 px) is as tall as the capitals of a card title; the text colour
const svg = (children: React.ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]" aria-hidden>{children}</svg>
);
export const ExpandIcon = () => svg(<><path d="M15 3h6v6" /><path d="M9 21H3v-6" /><path d="M21 3l-7 7" /><path d="M3 21l7-7" /></>);
/** back to the standard view: an arrow going round (the price charts drawn again as they open) */
// ⤡: the arrows of ExpandIcon turned inwards, back from one chart to the ones before
export const ShrinkIcon = () => svg(<><path d="M4 14h6v6" /><path d="M20 10h-6V4" /><path d="M14 10l7-7" /><path d="M3 21l7-7" /></>);
export const ResetIcon = () => svg(<><path d="M3 12a9 9 0 1 0 2.6-6.4L3 8" /><path d="M3 3v5h5" /></>);
// Icons as tall as the letters of a pill (text-xs, owner 2026-12-03): a 16 px line box whose drawing is 10 px, the height
// of its digits, in the text colour; the donut or bars switch of an allocation card (ui/Allocation.tsx ViewSwitch)
const glyph = (children: React.ReactNode) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="size-4" aria-hidden>{children}</svg>
);
/** a donut with its first quarter filled (◔) */
export const PieIcon = () => glyph(<><circle cx="8" cy="8" r="4.7" /><path d="M8 3.3V8h4.7A4.7 4.7 0 0 0 8 3.3Z" fill="currentColor" stroke="none" /></>);
/** three bars (☰) */
export const BarsIcon = () => glyph(<path d="M3.5 4h9M3.5 8h9M3.5 12h9" />);
/** a line going up and down (the Line view of a balance chart) */
export const LineIcon = () => glyph(<path d="M2.5 11.5l3.5-4 3 2.5 4.5-6" strokeLinejoin="round" />);
/** a chevron left and right (the arrows of the Dividend calendar period and month) */
export const ChevronLeftIcon = () => glyph(<path d="M10 3.5L5.5 8l4.5 4.5" strokeLinejoin="round" />);
export const ChevronDownIcon = () => glyph(<path d="M3.5 6L8 10.5 12.5 6" strokeLinejoin="round" />);
export const ChevronRightIcon = () => glyph(<path d="M6 3.5L10.5 8 6 12.5" strokeLinejoin="round" />);
/** two arrows, up and down: an order, at the size of a pill's letters (the sort chip of ui/FoldPills.tsx) */
export const SortGlyph = () => glyph(<path d="M5 3v10M2.5 10.5 5 13l2.5-2.5M11 13V3M8.5 5.5 11 3l2.5 2.5" strokeLinejoin="round" />);
/** two candles, one filled, each with its wick (the Candles view of a balance chart) */
export const CandlesIcon = () => glyph(<><path d="M5 2.5V5M5 10v3.5M11 2.5v2.2M11 9.8v3.7" /><rect x="3.4" y="5" width="3.2" height="5" rx="0.4" fill="currentColor" stroke="none" /><rect x="9.6" y="4.7" width="2.8" height="5.1" rx="0.4" strokeWidth="1.3" /></>);
export const ArrowUpIcon = () => svg(<><path d="M12 19V5" /><path d="M5 12l7-7 7 7" /></>);
export const ArrowDownIcon = () => svg(<><path d="M12 5v14" /><path d="M19 12l-7 7-7-7" /></>);
export const DuplicateIcon = () => svg(<><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h8" /></>);
export const WrapIcon = () => svg(<><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 12h8" /></>);
export const RefreshIcon = () => svg(<><path d="M20.5 12a8.5 8.5 0 0 1-14.6 5.9L3.5 15.5" /><path d="M3.5 20v-4.5H8" /><path d="M3.5 12a8.5 8.5 0 0 1 14.6-5.9l2.4 2.4" /><path d="M20.5 4v4.5H16" /></>);
export const CloseIcon = () => svg(<path d="M18 6 6 18M6 6l12 12" />);
/** Export: an arrow down into a tray, the common sign of a download (owner 2026-12-04: one icon for Export in every app,
 * the word in the tooltip); Import is the same tray with the arrow up; the same drawings as fundamentals ui/icons.tsx */
export const ExportIcon = () => svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M7 10l5 5 5-5" /><path d="M12 15V3" /></>);
export const ImportIcon = () => svg(<><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="M17 8l-5-5-5 5" /><path d="M12 3v12" /></>);
/** back to the list this one was opened from */
export const BackIcon = () => svg(<><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></>);
/** done (Copied) */
export const CheckIcon = () => svg(<path d="M5 12.5l4.5 4.5L19 7.5" />);
/** settings sliders: a control that configures what a view shows (the positions columns) */
export const SlidersIcon = () => svg(<><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></>);
/** a loupe (owner 2026-12-14: "loopa logo"): the 🔍 Screens panel of filters and screeners */
export const FilterIcon = () => svg(<path d="M3 4h18l-7 8.5V19l-4 2v-8.5z" />);
export const SortIcon = () => svg(<><path d="M7 4v16" /><path d="M3 16l4 4 4-4" /><path d="M17 20V4" /><path d="M13 8l4-4 4 4" /></>);
export const ColumnsIcon = () => svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M15 4v16" /></>);
export const SearchIcon = () => svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" /></>);
/** merge, as the road sign (owner 2026-11-26: "replace merge icon with something like road sign"): a diamond sign with a
 * side lane joining the main one (the Positions of several accounts as one line per ticker) */
export const MergeIcon = () => svg(<><rect x="4.2" y="4.2" width="15.6" height="15.6" rx="2.2" transform="rotate(45 12 12)" /><path d="M13 16.5V8" /><path d="M9.8 16.5c0-2.8 3.2-2.6 3.2-5" /></>);

// the corner icon (owner 2026-11-24: "same spacing" as the title): measured live, the title's first letter starts 26 px
// from the left and 28 px from the top of the card. The drawing keeps 2.25 px inside its 18 px box and the button 4 px
// of padding, so the right margin of -5px lands the drawing 26 px from the right; centred on the title's line it starts
// 28 px from the top. No background on hover, only the colour, so it reads as an icon, not a button. On a touch screen
// its invisible hit area is 44 px tall (index.css .hit), the 26 px button was easy to miss
// no focus box on an icon, ever (owner 2026-12-01: "do not select like so any icons"): the keys see the focus as the brand colour
export const CORNER_BUTTON = 'hit [--hit-y:9px] -my-1 -ml-1 -mr-[5px] grid flex-none place-items-center p-1 text-slate-500 outline-none transition-colors hover:text-slate-900 keys-focus:text-brand dark:text-slate-400 dark:hover:text-white';
/** an icon button inside a row of tools (Export, Import): the corner button's look and hit area without the corner margins */
export const ICON_BUTTON = 'hit [--hit-y:9px] -my-1 grid flex-none place-items-center p-1 text-slate-500 outline-none transition-colors hover:text-slate-900 keys-focus:text-brand disabled:cursor-default disabled:opacity-40 disabled:hover:text-slate-500 dark:text-slate-400 dark:hover:text-white';

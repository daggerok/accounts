/// <reference lib="esnext" />
// Whether Combined | Separate stands in words (ui/SummaryViewSwitch.tsx; owner 2026-12-27): on a phone it has a line of
// its own with "As of", and shows the words where the measured widths fit, else the letters C and S

/** all in px, measured: `line` the room of the line, `asOf` the text before the switch, `gap` between them, `words` the
 * switch with words. Nothing measured yet: letters */
export const wordsFit = ({ line, asOf, gap, words }: { line: number; asOf: number; gap: number; words: number }): boolean =>
  line > 0 && words > 0 && asOf + gap + words <= line;

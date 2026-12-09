/// <reference lib="esnext" />
// How a window head keeps its controls on the title's line (the chart window, owner 2026-12-03): the controls have several
// looks from all words to all letters, each measured in an invisible copy, and the head takes the first look that fits.
// Measured, not guessed from the screen width ("you started shortener too early" at about 1020 px where the words fit)

/** what the head holds besides the title and the controls: the gap after the title, ✕ and the gap before it, a margin */
const HEAD_REST = 48;

/** the first look (0 = all words) whose controls fit next to the title; none fits: the last; nothing measured yet: 0 */
export function fitStep(room: number, title: number, looks: number[], rest = HEAD_REST): number {
  if (room <= 0 || !looks.length || looks.some((w) => w <= 0)) return 0;
  const i = looks.findIndex((w) => title + w + rest <= room);
  return i < 0 ? looks.length - 1 : i;
}

/** below this head width the tools sit on their own line under the title: Tailwind sm 640 less the window gutters 2*16, the card padding 2*24 and its borders 2*1 (measured: a 558 px head at 640) */
export const HEAD_OWN_LINE = 558;
/** the least room the company name keeps before the controls get shorter */
export const NAME_LEAST = 96;

/**
 * The room the title takes before the controls on one head line (owner 2026-12-08: the ticker, the company name, then the
 * controls): the ticker and at most NAME_LEAST of the name, which shrinks with an ellipsis before the controls get shorter;
 * 0 when the head is so narrow that the controls sit on their own line (the phone)
 */
export function headTitle(room: number, ticker: number, name: number, gap = 12): number {
  if (room > 0 && room < HEAD_OWN_LINE) return 0;
  return ticker + (name > 0 ? gap + Math.min(name, NAME_LEAST) : 0);
}

/** the looks of the chart window head, in the order they are tried */
export const CHART_HEAD_STEPS = 4;

/**
 * What each look of the chart window head shortens (owner 2026-12-03): first the intervals to M W D, then the switch's
 * other half to one letter (on the ticker page "Fundamentals is more important to see than Chart, so Chart could be C";
 * on the charts F), at last both halves
 */
export function chartHeadLook(step: number, chart: boolean): { letters: boolean; shortChart: boolean; shortFundamentals: boolean } {
  return {
    letters: step >= 1,
    shortChart: step >= 3 || (step >= 2 && !chart),
    shortFundamentals: step >= 3 || (step >= 2 && chart),
  };
}

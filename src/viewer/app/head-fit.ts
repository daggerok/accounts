/// <reference lib="esnext" />
// How a window head keeps its controls in the centre of the title's line (the chart window, owner 2026-12-03, centred
// 2026-12-09): the controls have several looks from all words to all letters, each measured in an invisible copy, and the
// head takes the first look that fits between two equal sides. Measured, not guessed from the screen width

/**
 * from Tailwind sm up, below this head width the tools sit on their own line under the title: sm 640 less the window
 * gutters 2*16, the card padding 2*24 and its borders 2*1 (measured: a 558 px head at 640). A phone's head is one by the
 * screen, not by this width: its card padding is 16, so just below sm it is wider (573 px at 639)
 */
export const HEAD_OWN_LINE = 558;
/** the least room the company name keeps before the controls get shorter */
export const NAME_LEAST = 96;

/** the gap between the three parts of the head line (Zoom gap-x-3) */
const HEAD_GAP = 12;
/** the least width of a side column: ✕ must fit in the right one */
export const CLOSE_LEAST = 28;
/** the gap between the view track and the controls after it (Zoom tools gap-2) */
export const TOOLS_GAP = 8;
/** the least room the sections strip keeps next to Chart | Fundamentals before that track gets shorter */
export const STRIP_LEAST = 200;

/** `end`: the group of the right side (the period and view switches) stands before ✕ in this look */
export interface HeadFit { step: number; side: number; end: boolean }

/**
 * The look of the controls and the least width of each side column of a head whose controls stand in the true centre
 * (owner 2026-12-09: "whoole the panel must be located in the mid of the page ... this panel should be static"): the
 * head is side | controls | side with equal sides, so the controls may take room - 2 * side - 2 * gap. The side holds
 * the ticker and at least NAME_LEAST of the name; the first look that fits wins; when none fits the last look is taken
 * and the name gives way down to nothing. `right[i]`: the width of the group that stands before ✕ at look i (the period and
 * view switches); when all are measured and a look fits with that group, the sides grow to hold it and `end` is true; else it
 * stays false and the caller leaves the group out of the head. `extra`: room kept besides the measured look (the sections strip).
 * A phone (`phone`, or room < HEAD_OWN_LINE): the controls have their own line, side 0. Nothing measured yet: look 0
 */
export function centredFit(room: number, ticker: number, name: number, looks: number[], extra = 0, gap = HEAD_GAP, right: number[] = [], phone = false): HeadFit {
  const last = Math.max(0, looks.length - 1);
  if (room <= 0 || !looks.length || looks.some((w) => w <= 0)) return { step: 0, side: Math.max(CLOSE_LEAST, ticker), end: false };
  if (phone || room < HEAD_OWN_LINE) {
    const i = looks.findIndex((w) => w + extra <= room);
    return { step: i < 0 ? last : i, side: 0, end: false };
  }
  const withName = Math.max(CLOSE_LEAST, ticker + (name > 0 ? gap + Math.min(name, NAME_LEAST) : 0));
  // a group before ✕ makes the sides as wide as it needs (side | tools | side stay equal): the first look that fits with it wins
  if (right.length === looks.length && right.every((w) => w > 0)) {
    const j = looks.findIndex((w, k) => 2 * Math.max(withName, right[k]! + gap + CLOSE_LEAST) + 2 * gap + w + extra <= room);
    if (j >= 0) return { step: j, side: Math.max(withName, right[j]! + gap + CLOSE_LEAST), end: true };
  }
  const i = looks.findIndex((w) => 2 * withName + 2 * gap + w + extra <= room);
  return i < 0 ? { step: last, side: Math.max(CLOSE_LEAST, ticker), end: false } : { step: i, side: withName, end: false };
}

/**
 * How far the view track starts from its new place when the view switched, in px (FLIP): `prevLeft` its layout left
 * before the switch, `drift` the translateX a still running slide had at that moment, `left` its layout left now.
 * Less than 1 px is no slide
 */
export function slideDx(prevLeft: number, drift: number, left: number): number {
  const dx = prevLeft + drift - left;
  return Math.abs(dx) < 1 ? 0 : dx;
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

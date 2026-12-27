/// <reference lib="esnext" />
// What the tooltip under a focused filter holds (ui/TypedHead.tsx; owner 2026-12-27: on a phone the help covered the
// rows the filter had found)

/** `why`: the filter cannot be read, its reason shows while the field is active, on any screen. `help`: the column's
 * explanation and the examples, which a touch screen (no hover, no `title`) gets only while the field is empty */
export function filterTip({ focused, touch, text, error }: { focused: boolean; touch: boolean; text: string; error: string }): { why: boolean; help: boolean } {
  return { why: focused && !!error, help: focused && touch && text === '' };
}

/// <reference lib="esnext" />
// The rule of a press away from a popup (ui/useOutsidePress.ts): a press is "outside" when no box holds its target

/** whether a press at `target` lies outside every box (a box not drawn yet, null, holds nothing) */
export function isOutside(target: Node | null, boxes: ReadonlyArray<{ contains(n: Node): boolean } | null | undefined>): boolean {
  if (!target) return true;
  return !boxes.some((b) => !!b && b.contains(target));
}

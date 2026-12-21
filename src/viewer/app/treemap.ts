/// <reference lib="esnext" />

// A treemap by the squarified rule (Bruls, Huizing, van Wijk): the items, largest first, laid out in a box so every
// rectangle's area is its weight's share of the whole and the rectangles stay near square. Pure: ui/Treemap.tsx draws it
export interface Rect { key: string; x: number; y: number; w: number; h: number }

const worst = (areas: readonly number[], side: number): number => {
  const sum = areas.reduce((s, a) => s + a, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  return Math.max((side * side * max) / (sum * sum), (sum * sum) / (side * side * min));
};

/** the rectangles of `items` (weight above 0) inside a box of `w` by `h`, in the order of the weights, largest first */
export function treemap(items: ReadonlyArray<{ key: string; weight: number }>, w = 100, h = 100): Rect[] {
  const list = items.filter((i) => i.weight > 0).sort((a, b) => b.weight - a.weight);
  const total = list.reduce((s, i) => s + i.weight, 0);
  if (total <= 0) return [];
  const area = (i: { weight: number }) => (i.weight / total) * w * h;
  const out: Rect[] = [];
  let x = 0;
  let y = 0;
  let bw = w;
  let bh = h;
  let at = 0;
  while (at < list.length) {
    const side = Math.min(bw, bh);
    let end = at + 1;
    let row = [area(list[at]!)];
    while (end < list.length) {
      const next = [...row, area(list[end]!)];
      if (worst(next, side) > worst(row, side)) break;
      row = next;
      end += 1;
    }
    const sum = row.reduce((s, a) => s + a, 0);
    if (bw >= bh) { // a column at the left, as high as the box
      const cw = sum / bh;
      let cy = y;
      row.forEach((a, n) => { const rh = a / cw; out.push({ key: list[at + n]!.key, x, y: cy, w: cw, h: rh }); cy += rh; });
      x += cw; bw -= cw;
    } else { // a row at the top, as wide as the box
      const rh = sum / bw;
      let cx = x;
      row.forEach((a, n) => { const cw = a / rh; out.push({ key: list[at + n]!.key, x: cx, y, w: cw, h: rh }); cx += cw; });
      y += rh; bh -= rh;
    }
    at = end;
  }
  return out;
}

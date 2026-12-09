/// <reference lib="esnext" />
// React keys of table lines built from data (review FT5, 2026-12-08): one symbol may stand twice in one account (cash
// and margin, two lots with an empty name), and since fidelity_positions keeps such rows both reach the table. A
// repeated key gets "#2", "#3", ... in order, so React never mixes two lines up; a key seen once stays as it is

/** the lines with every repeated key made unique by its count; the same array when nothing repeats */
export function uniqueKeys<T extends { key: string }>(lines: T[]): T[] {
  const seen = new Map<string, number>();
  let changed = false;
  const out = lines.map((l) => {
    const n = (seen.get(l.key) ?? 0) + 1;
    seen.set(l.key, n);
    if (n === 1) return l;
    changed = true;
    return { ...l, key: `${l.key}#${n}` };
  });
  return changed ? out : lines;
}

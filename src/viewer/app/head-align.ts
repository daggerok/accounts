/// <reference lib="esnext" />
// A column head is aligned as its values (owner 2026-12-22: "can we have same alignment for columns data and columns
// headers?"): numbers and money right, a one-letter column in the middle, text left (ui/TypedHead.tsx)
export type HeadAlign = 'left' | 'center' | 'right';
export const headAlign = (c: { right?: boolean; center?: boolean }): HeadAlign => (c.center ? 'center' : c.right ? 'right' : 'left');
/** `cols` with the ones named in `keys` as number columns */
export const rightCols = <T extends { key: string; right?: boolean }>(keys: readonly string[], cols: T[]): T[] => cols.map((c) => (keys.includes(c.key) ? { ...c, right: true } : c));

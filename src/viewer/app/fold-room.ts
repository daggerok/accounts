/// <reference lib="esnext" />
// How wide a fold strip may get: from its chip to the far edge of its box, whole px, never negative (ui/FoldPills.tsx)
export type FoldSide = 'right' | 'left';
export interface Edges { left: number; right: number }
export const foldRoom = (side: FoldSide, chip: Edges, box: Edges): number => Math.max(0, Math.floor(side === 'right' ? box.right - chip.left : chip.right - box.left));

/// <reference types="bun" />
// The first list of the columns window (owner 2026-12-15): Fidelity's groups only, Gain/loss on top of it; ours in the other lists
import { expect, test } from 'bun:test';
import { arrangeGroups } from '../app/column-groups';
import { COLUMNS } from './position-cols';

test('real columns: Gain/loss is the first group of the first list, all Fidelity groups with it, none of ours', () => {
  const cols = COLUMNS();
  const names = Array.from(new Set(cols.map((c) => c.group)));
  const groups = names.map((g) => ({ name: g, size: cols.filter((c) => c.group === g).length, ours: cols.some((c) => c.group === g && !!c.ours) }));
  for (const lists of [4, 3, 2]) {
    const out = arrangeGroups(groups, lists);
    expect(out[0]![0]).toBe('Gain/loss');
    expect(out[0]).toEqual(groups.filter((g) => !g.ours).map((g) => g.name));
    expect(out.slice(1).flat().every((n) => groups.find((g) => g.name === n)!.ours)).toBe(true);
  }
  expect(cols.filter((c) => c.group === 'Gain/loss').map((c) => c.label)).toEqual(expect.arrayContaining(["Today's %", "Today's $", 'Total %', 'Total $', "Today's $ & %", 'Total $ & %']));
});

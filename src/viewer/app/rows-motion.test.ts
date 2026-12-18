/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { ghostCellStyle, ghostTableStyle, planRows } from './rows-motion';

const m = (o: Record<string, number>) => new Map(Object.entries(o));

describe('planRows', () => {
  test('a row that changed place moves from where it was', () => {
    const plan = planRows(m({ DEMO: 10, AAA: 40 }), m({ DEMO: 40, AAA: 10 }));
    expect(plan.get('DEMO')).toEqual({ kind: 'move', dy: -30 });
    expect(plan.get('AAA')).toEqual({ kind: 'move', dy: 30 });
  });
  test('the same places play nothing, also within 1px', () => {
    expect(planRows(m({ A: 10, B: 40 }), m({ A: 10, B: 40 })).size).toBe(0);
    expect(planRows(m({ A: 10 }), m({ A: 10.8 })).size).toBe(0);
    expect(planRows(m({ A: 10 }), m({ A: 11.5 })).get('A')).toEqual({ kind: 'move', dy: -1.5 });
  });
  test('new keys enter and missing keys leave', () => {
    const plan = planRows(m({ A: 10, B: 40 }), m({ A: 10, C: 40 }));
    expect(plan.get('C')).toEqual({ kind: 'enter' });
    expect(plan.get('B')).toEqual({ kind: 'leave' });
    expect(plan.has('A')).toBe(false);
  });
  test('rows of an empty table just appear', () => {
    expect(planRows(m({}), m({ A: 10, B: 40 })).size).toBe(0);
  });
  test('all rows gone: every one leaves', () => {
    const plan = planRows(m({ A: 10, B: 40 }), m({}));
    expect([...plan.values()].map((p) => p.kind)).toEqual(['leave', 'leave']);
  });
});

describe('ghost styles', () => {
  test('a cell keeps its measured width and drops the max-w-0 limit of a truncating cell', () => {
    expect(ghostCellStyle(715)).toEqual({ width: '715px', minWidth: '715px', maxWidth: 'none' });
    expect(ghostCellStyle(104.4).width).toBe('104px');
    expect(ghostCellStyle(-3).minWidth).toBe('0px');
  });
  test('the table is fixed-layout, placed and as wide as the real one', () => {
    expect(ghostTableStyle(10, 4, 967)).toMatchObject({ top: '10px', left: '4px', width: '967px', minWidth: '967px', tableLayout: 'fixed', position: 'absolute' });
  });
});

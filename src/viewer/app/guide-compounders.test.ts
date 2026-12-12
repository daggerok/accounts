/// <reference types="bun" />
/// <reference lib="esnext" />
// The examples the Guide gives for the compounder score columns (Positions topic) parse and work as written
import { expect, test } from 'bun:test';
import { compileFilter } from '../../shared/filter-engine';
import { filterColumns } from './columns';
import { scale03 } from '../../shared/compounder-score';

const passes = (filter: string, n: number) => {
  const f = compileFilter(filter, 'number');
  if (!f || !f.ok) throw new Error(`not a filter: ${filter}`);
  return f.test(n, String(n));
};

test('Guide example: 2.5+ under Compounder average and 7..9 under Compounder available', () => {
  expect([2, 2.4, 2.5, 3].map((n) => passes('2.5+', n))).toEqual([false, false, true, true]);
  expect([6, 7, 9].map((n) => passes('7..9', n))).toEqual([false, true, true]);
});

test('Guide scale: below 0 is 0, 0 is 1, +1 is 2, +2 and up is 3; nine criteria make at most 27', () => {
  expect([-3, -1, 0, 1, 2].map(scale03)).toEqual([0, 0, 1, 2, 3]);
  expect(9 * scale03(2)).toBe(27);
});

test('Guide example: the columns window search "comp aver" and its Russian twin find the average column', () => {
  const en = [{ label: 'Compounder average', group: 'Our columns: Compounder score' }, { label: 'Compounder median', group: 'Our columns: Compounder score' }];
  expect(filterColumns(en, 'comp aver').map((c) => c.label)).toEqual(['Compounder average']);
  const ru = [{ label: 'Компаундер: среднее', group: 'Наши колонки: Оценка компаундера' }, { label: 'Компаундер: медиана', group: 'Наши колонки: Оценка компаундера' }];
  expect(filterColumns(ru, 'компаундер сред').map((c) => c.label)).toEqual(['Компаундер: среднее']);
});

/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { filterTip } from './filter-tip';

test('the help of a filter: a touch screen, an empty field; the reason of a filter that cannot be read: any screen', () => {
  const at = (touch: boolean, text: string, error = '') => filterTip({ focused: true, touch, text, error });
  expect(at(true, '')).toEqual({ why: false, help: true });
  expect(at(true, '>')).toEqual({ why: false, help: false });
  expect(at(true, ' ')).toEqual({ why: false, help: false });
  expect(at(true, 'abc', 'cannot read')).toEqual({ why: true, help: false });
  expect(at(false, '')).toEqual({ why: false, help: false });
  expect(at(false, 'abc', 'cannot read')).toEqual({ why: true, help: false });
  expect(filterTip({ focused: false, touch: true, text: '', error: 'cannot read' })).toEqual({ why: false, help: false });
});

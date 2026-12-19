/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { anyCellsOf, cellsOf, decodeHtml, rowsOf } from './html-cells';

test('rowsOf: every tr of a fragment with its class tokens', () => {
  const rows = rowsOf('<table><tr class="a b"><td>1</td></tr><tr><th>x</th></tr></table>');
  expect(rows.length).toBe(2);
  expect(rows.map((r) => r.cls)).toEqual([['a', 'b'], []]);
});

test('rowsOf: thead and tbody are neither rows nor cells', () => {
  expect(rowsOf('<thead><tr><th>x</th></tr></thead>').length).toBe(1);
  expect(rowsOf('<tbody></tbody>')).toEqual([]);
});

test('anyCellsOf: the text of td and th cells, decoded and trimmed', () => {
  expect(anyCellsOf('<th class="h">A &amp; B</th><td> 1 <span>x</span></td></tr>')).toEqual(['A & B', '1 x']);
});

test('cellsOf reads td cells only, decodeHtml the few entities', () => {
  expect(cellsOf('<th>h</th><td>a&nbsp;b</td><td>&lt;c&gt;</td></tr>')).toEqual(['a b', '<c>']);
  expect(decodeHtml('&quot;x&#39;')).toBe('"x\'');
});

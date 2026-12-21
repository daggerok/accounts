/// <reference types="bun" />
/// <reference lib="esnext" />
// The one row rule: cards of a row stretch to the tallest, and the grid is never items-start
import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { CardRow, ROW_CLASS } from './CardRow';

test('a row stretches its cards and keeps the page attribute', () => {
  const html = renderToStaticMarkup(<CardRow cols="lg:grid-cols-2" page="demo-page" pageValue="Demo"><i /></CardRow>);
  expect(ROW_CLASS).toContain('items-stretch');
  expect(ROW_CLASS).not.toContain('items-start');
  expect(html).toContain('data-card-row="demo-page"');
  expect(html).toContain('data-demo-page="Demo"');
  expect(html).toContain('lg:grid-cols-2');
});

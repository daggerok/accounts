/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { SlideFold } from './SlideFold';

test('a folded block is not open and inert, an open one slides down', () => {
  const shut = renderToStaticMarkup(<SlideFold id="demo-fold" open={false}><i /></SlideFold>);
  const open = renderToStaticMarkup(<SlideFold id="demo-fold" open><i /></SlideFold>);
  expect(shut).toContain('data-open="no"');
  expect(shut).toContain('inert');
  expect(shut).not.toContain('slide-wrap open');
  expect(open).toContain('data-open="yes"');
  expect(open).toContain('slide-wrap');
  expect(open).toContain('open');
  expect(open).not.toContain('inert');
});

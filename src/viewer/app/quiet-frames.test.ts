/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { isFrameRefusal, quietFrameRefusals } from './quiet-frames';

test('only happy-dom frame refusals are dropped, every other console.error still goes out', () => {
  const refusal = new Error('Failed to load iframe page "about:blank". Iframe page loading is disabled.');
  expect(isFrameRefusal([refusal])).toBe(true);
  expect(isFrameRefusal([refusal, 'more'])).toBe(false);
  expect(isFrameRefusal([refusal.message])).toBe(false);
  expect(isFrameRefusal([new Error('Failed to load iframe page "x". Something else.')])).toBe(false);
  expect(isFrameRefusal([new Error('boom')])).toBe(false);
  const seen: unknown[][] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => { seen.push(a); };
  try {
    const restore = quietFrameRefusals();
    console.error(refusal);
    console.error('a real error');
    restore();
    console.error(refusal);
  } finally { console.error = real; }
  expect(seen).toEqual([['a real error'], [refusal]]);
});

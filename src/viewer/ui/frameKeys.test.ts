/// <reference types="bun" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { frameKeys } from './frameKeys';

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

// happy-dom loads no frame pages: each frame gets a stand-in window; one of another site refuses listeners like a browser
function frame(win: object): HTMLIFrameElement {
  const f = document.createElement('iframe');
  Object.defineProperty(f, 'contentWindow', { get: () => win });
  return f;
}
const foreign = { addEventListener: () => { throw new Error('SecurityError'); }, removeEventListener: () => { throw new Error('SecurityError'); } };

test('a key pressed inside a frame of the window reaches the window, and stops reaching it when asked', () => {
  const root = document.createElement('div');
  const own = new EventTarget();
  root.appendChild(frame(own));
  root.appendChild(frame(foreign)); // another site: skipped, no error
  const keys: string[] = [];
  const stop = frameKeys(root, (e) => keys.push(e.key));
  own.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(keys).toEqual(['Escape']);
  // a frame whose page loads later is listened to after its load
  const next = new EventTarget();
  const later = frame(next);
  root.appendChild(later);
  later.dispatchEvent(new Event('load'));
  next.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(keys).toEqual(['Escape', 'Escape']);
  stop();
  own.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  next.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(keys).toEqual(['Escape', 'Escape']);
});

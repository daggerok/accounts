/// <reference types="bun" />
/// <reference lib="dom" />
/// <reference lib="esnext" />
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { quietFrameRefusals } from './quiet-frames';

let loud: () => void = () => {};

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://localhost:1237/', settings: { disableIframePageLoading: true } });
  loud = quietFrameRefusals();
});
afterAll(async () => {
  loud();
  await GlobalRegistrator.unregister();
});

// the frame's own messages: its answer to the ready question, its no-data note (app/tv-chart.ts tvFrameSignal)
const ready = (id: string): string => JSON.stringify({ id: 0, type: 'on', name: 'widgetReady', client_id: id, provider: 'TradingView' });
function say(f: HTMLIFrameElement, data: unknown, origin = 'https://s.tradingview.com', source: unknown = f.contentWindow): void {
  window.dispatchEvent(new MessageEvent('message', { data, origin, source: source as Window }));
}
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
// happy-dom loads no frame page here, so a frame has no window of its own: each frame gets a stand-in that keeps what the
// page posts to it
function frameWith(id: string): { frame: HTMLIFrameElement; sent: unknown[][] } {
  const frame = document.createElement('iframe');
  frame.id = id;
  const sent: unknown[][] = [];
  Object.defineProperty(frame, 'contentWindow', { value: { postMessage: (...a: unknown[]) => { sent.push(a); } } });
  return { frame, sent };
}

test('a frame put into the chart box stays invisible past its load, until its chart says it has drawn', async () => {
  const { hideUntilLoaded, tvCard } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = hideUntilLoaded(box);
  // the frame is added some time after the box exists
  const { frame } = frameWith('tv-a-frame');
  box.appendChild(document.createElement('div')).appendChild(frame);
  await tick();
  expect(frame.style.opacity).toBe('0');
  // TradingView's page has loaded, its candles not yet: still hidden
  frame.dispatchEvent(new Event('load'));
  expect(frame.style.opacity).toBe('0');
  // an answer for another frame, from another site or from another window changes nothing
  say(frame, ready('tv-b-frame'));
  say(frame, ready('tv-a-frame'), 'https://evil.example');
  say(frame, ready('tv-a-frame'), 'https://s.tradingview.com', window);
  say(frame, ready('tv-a-frame'), 'https://s.tradingview.com', null);
  expect(frame.style.opacity).toBe('0');
  say(frame, ready('tv-a-frame'));
  expect(frame.style.opacity).toBe('1');
  // a frame already shown is never hidden again
  box.appendChild(document.createElement('span'));
  await tick();
  expect(frame.style.opacity).toBe('1');
  stop();
  const late = document.createElement('iframe');
  box.appendChild(late);
  await tick();
  expect(late.style.opacity).toBe('');
  // the box under the frame has the chart's own card colour in each theme
  expect([tvCard(true), tvCard(false)]).toEqual(['#0f172a', '#ffffff']);
});

test('the frame is asked the ready question on its load, in its own id, only to TradingView', async () => {
  const { hideUntilLoaded } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = hideUntilLoaded(box);
  const { frame, sent } = frameWith('tv-q-frame');
  box.appendChild(frame);
  await tick();
  expect(sent).toEqual([]);
  frame.dispatchEvent(new Event('load'));
  expect(sent).toEqual([[JSON.stringify({ id: 0, type: 'get', name: 'widgetReady', client_id: 'tv-q-frame', data: {}, provider: 'TradingView' }), 'https://s.tradingview.com']]);
  stop();
});

test('an unknown symbol shows at once with its own note; a silent frame still shows after the longest waits', async () => {
  const { hideUntilLoaded } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  const stop = hideUntilLoaded(box, { load: 1000, ready: 1000 });
  const { frame } = frameWith('tv-n-frame');
  box.appendChild(frame);
  await tick();
  // the frame posts this one as an object, before its load
  say(frame, { name: 'tv-widget-no-data', frameElementId: 'tv-n-frame' });
  expect(frame.style.opacity).toBe('1');
  stop();
  // loaded but never answers: shown `ready` after the load
  const box2 = document.createElement('div');
  document.body.appendChild(box2);
  const stop2 = hideUntilLoaded(box2, { load: 1000, ready: 5 });
  const mute = document.createElement('iframe');
  box2.appendChild(mute);
  await tick();
  mute.dispatchEvent(new Event('load'));
  expect(mute.style.opacity).toBe('0');
  await tick(20);
  expect(mute.style.opacity).toBe('1');
  stop2();
  // no load ever comes: shown `load` after it was put in
  const box3 = document.createElement('div');
  document.body.appendChild(box3);
  const stop3 = hideUntilLoaded(box3, { load: 5, ready: 1000 });
  const silent = document.createElement('iframe');
  box3.appendChild(silent);
  await tick();
  expect(silent.style.opacity).toBe('0');
  await tick(20);
  expect(silent.style.opacity).toBe('1');
  stop3();
});

test('the box hears when its chart shows, once, so its loading overlay can go', async () => {
  const { hideUntilLoaded } = await import('./tv-chart');
  const box = document.createElement('div');
  document.body.appendChild(box);
  let shown = 0;
  const stop = hideUntilLoaded(box, { load: 5, ready: 5 }, () => { shown += 1; });
  const { frame } = frameWith('tv-o-frame');
  box.appendChild(frame);
  await tick();
  expect(shown).toBe(0);
  frame.dispatchEvent(new Event('load'));
  say(frame, ready('tv-o-frame'));
  expect(shown).toBe(1);
  // the longest waits and a second answer change nothing
  say(frame, ready('tv-o-frame'));
  await tick(20);
  expect(shown).toBe(1);
  stop();
});

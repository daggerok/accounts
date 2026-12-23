/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOGOS_INDEX_URL } from '../viewer/app/ticker-logos';
import { CONNECT, PAGES_SCRIPTS, cspFor, inlineScriptHashes, withCsp } from './csp';

const html = readFileSync(join(__dirname, '..', 'viewer', 'index.html'), 'utf8');

test('the inline theme script is allowed by its hash, module scripts by self', () => {
  const body = html.match(/<script id="theme-boot">([\s\S]*?)<\/script>/)![1]!;
  const hash = `'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`;
  expect(inlineScriptHashes(html)).toEqual([hash]);
  expect(cspFor(html)).toContain(`script-src 'self' ${hash} https://accounts.google.com/gsi/client`);
  expect(cspFor(html)).toContain('connect-src \'self\' https://sheets.googleapis.com');
  expect(cspFor(html)).not.toContain("'unsafe-eval'");
});

test('the TradingView chart of the Fundamentals window is only a frame: no tradingview host may run a script', () => {
  const csp = cspFor(html);
  const part = (name: string) => csp.split('; ').find((d) => d.startsWith(name + ' '))!;
  expect(part('script-src')).not.toContain('tradingview');
  expect(part('frame-src')).toContain('https://s.tradingview.com');
  expect(part('frame-src')).toContain('https://daggerok.github.io/Stocks/');
});

test('fonts come from the app: no Google Fonts host in the CSP or the page', () => {
  const csp = cspFor(html);
  expect(csp).not.toContain('fonts.googleapis.com');
  expect(csp).not.toContain('fonts.gstatic.com');
  expect(html).not.toContain('fonts.g');
  expect(csp).toContain("font-src 'self' data:;");
});

test('the meta goes right after the charset', () => {
  const out = withCsp(html);
  expect(out.indexOf('Content-Security-Policy')).toBeGreaterThan(out.indexOf('charset'));
  expect(out.indexOf('Content-Security-Policy')).toBeLessThan(out.indexOf('<title>'));
});

test('a page without the charset meta fails the build instead of shipping without a policy', () => {
  expect(() => withCsp('<html><head><title>x</title></head></html>')).toThrow('CSP');
  expect(withCsp("<meta charset='UTF-8'><title>x</title>")).toContain('Content-Security-Policy');
});

test("the price range feeds of the Stocks app and the ETF brands come from this origin: connect-src keeps 'self'", () => {
  // app/price-ranges.ts reads https://daggerok.github.io/<repo>/api/<feed>/ranges.json, the origin of the Pages site
  expect(CONNECT).toContain("'self'");
});

test("the buy criteria files of the Stocks app and the ETFs hub are on this origin too: connect-src 'self' covers them", async () => {
  const { ETFS_CRITERIA_URL, STOCKS_CRITERIA_URL } = await import('../viewer/app/criteria-feed');
  expect(new URL(STOCKS_CRITERIA_URL).origin).toBe('https://daggerok.github.io');
  expect(new URL(ETFS_CRITERIA_URL).origin).toBe('https://daggerok.github.io');
  expect(CONNECT).toContain("'self'");
});

test('the Pages build allows scripts only from this app folder, a local build keeps self', () => {
  const pages = html.replace(/<\/head>/, '<script type="module" src="/accounts/index.abc.js"></script></head>');
  const part = (csp: string) => csp.split('; ').find((d) => d.startsWith('script-src '))!;
  expect(part(cspFor(pages))).toStartWith(`script-src ${PAGES_SCRIPTS} `);
  expect(part(cspFor(pages))).not.toContain("'self'");
  expect(part(cspFor(pages))).not.toContain('https://daggerok.github.io/Stocks');
  expect(part(cspFor(html))).toStartWith("script-src 'self' ");
});

test('the ticker logos come from the Pages origin, which img-src self covers there', () => {
  expect(new URL(LOGOS_INDEX_URL).origin).toBe('https://daggerok.github.io');
  expect(cspFor(html)).toContain("img-src 'self'");
});

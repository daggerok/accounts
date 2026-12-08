/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Content-Security-Policy of the built viewer: the page talks only to Google (sign-in and Sheets); the TradingView chart
// of the Fundamentals window loads its widget script and its frame (app/tv-chart.ts).
// Added at build time, not in src/index.html: the dev server injects its own hot-reload scripts.
// The inline theme script is allowed by its sha256, nothing else inline runs
import { createHash } from 'node:crypto';

export const CONNECT = [
  "'self'",
  'https://sheets.googleapis.com',
  'https://oauth2.googleapis.com',
  'https://www.googleapis.com',
];

// the chart's script (TV_SCRIPT, tv.js) and its frame
export const TV_SCRIPT_HOST = 'https://s3.tradingview.com';
export const TV_FRAMES = ['https://s.tradingview.com'];

export function inlineScriptHashes(html: string): string[] {
  const out: string[] = [];
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) out.push(`'sha256-${createHash('sha256').update(m[1]!, 'utf8').digest('base64')}'`);
  return out;
}

// Own scripts: on Pages only this app's folder (the origin is shared with the owner's other apps, a script of a sibling
// repo must not load); a local build (`bun run build` without --public-url, scripts at /) keeps 'self'
export const PAGES_SCRIPTS = 'https://daggerok.github.io/accounts/';

export function ownScriptSrc(html: string): string {
  return /\bsrc=["']?\/accounts\//.test(html) ? PAGES_SCRIPTS : "'self'";
}

export function cspFor(html: string): string {
  return [
    "default-src 'self'",
    `script-src ${ownScriptSrc(html)} ${inlineScriptHashes(html).join(' ')} https://accounts.google.com/gsi/client ${TV_SCRIPT_HOST}`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: https://*.googleusercontent.com",
    `connect-src ${CONNECT.join(' ')}`,
    // the Stocks app's ticker page and the TradingView chart in the Fundamentals window of Positions
    `frame-src https://accounts.google.com https://daggerok.github.io/Stocks/ ${TV_FRAMES.join(' ')}`,
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');
}

export function withCsp(html: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${cspFor(html)}" />`;
  const out = html.replace(/<meta charset=["']?utf-8["']?\s*\/?>/i, (m) => `${m}\n    ${meta}`);
  // a page without its policy must not ship (review 2026-11-22: a rewritten charset tag skipped it silently)
  if (out === html) throw new Error('CSP: no <meta charset="utf-8"> in the built page, the policy could not be added');
  return out;
}

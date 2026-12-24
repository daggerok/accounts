/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
// Every text of the viewer follows the language (owner 2026-12-22: "fix all and every transaltions in our accounts app"),
// read from the source (src/test/words-scan.ts). A failure names the file and the line:
// bareMemo - use memoWords, keptWords - use useMemoWords, frozen - call t() inside a function, untranslated - use t()
import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { scanWords } from '../../test/words-scan';

// the same in every language: names, tickers, kinds, addresses, CSS classes
const SAME = new Set(['daggerok ©', 'CSV', 'DRIP', 'DRIPs', 'DRIP $', 'ADP · 401k', '· ISIN', 'Fidelity', 'Google OAuth Client ID', 'Tampermonkey', 'Accounts', '1234567890-abc.apps.googleusercontent.com', 'https://docs.google.com/spreadsheets/d/1abc…/edit']);
// words of the code, not of the page: said by t() where they are drawn (each has its Russian line, i18n.test.ts)
const KEYS = /^viewer\/(app\/(adp-fund|position-columns|embed-tabs|merge)\.ts|ui\/RatingThresholds\.tsx):/;
const CODE = /^(mix|adp|fidelity|max-sm:\S+|sticky top-0 z-10)$/;

test('every text of the viewer is said by t() and is built again when the language changes', () => {
  const found = scanWords(join(__dirname, '../..'), (s) => SAME.has(s) || CODE.test(s));
  expect({ ...found, untranslated: found.untranslated.filter((l) => !KEYS.test(l)) }).toEqual({ bareMemo: [], keptWords: [], frozen: [], untranslated: [] });
});

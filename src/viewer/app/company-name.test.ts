/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { companyNameUrl, loadCompanyName, pickCompanyName, readCompanyName } from './company-name';

test('the company file of a ticker and the name in it', () => {
  expect(companyNameUrl('BRK-B')).toBe('https://daggerok.github.io/Stocks/api/stocks/companies/BRK-B/meta.json');
  expect(readCompanyName({ name: '  Made Up   Markets, Inc. ' })).toBe('Made Up Markets, Inc.');
  expect(readCompanyName({ name: 5 })).toBe('');
  expect(readCompanyName(null)).toBe('');
  expect(readCompanyName({ name: 'x'.repeat(130) })).toHaveLength(120);
});

test('the frame name first, then the file, nothing while it loads, then the description', () => {
  expect(pickCompanyName({ frame: 'A Inc.', feed: 'B Inc.', description: 'C INC' })).toBe('A Inc.');
  expect(pickCompanyName({ frame: '', feed: 'B Inc.', description: 'C INC' })).toBe('B Inc.');
  expect(pickCompanyName({ frame: '', feed: undefined, description: 'C INC' })).toBe('');
  expect(pickCompanyName({ frame: '', feed: null, description: 'C INC' })).toBe('C INC');
  expect(pickCompanyName({ frame: '', feed: '', description: 'C INC' })).toBe('C INC');
  expect(pickCompanyName({ frame: '', feed: null, description: '  ' })).toBe('');
});

test('one read a ticker; a failure is asked again; a bad ticker is never asked', async () => {
  let count = 0;
  const fake = async () => { count += 1; return new Response('{"name":"Made Up, Inc."}'); };
  expect(await loadCompanyName('ZZZA', fake)).toBe('Made Up, Inc.');
  expect(await loadCompanyName('ZZZA', fake)).toBe('Made Up, Inc.');
  expect(count).toBe(1);
  let asked = 0;
  const failing = async () => { asked += 1; return new Response('nope', { status: 404 }); };
  expect(await loadCompanyName('ZZZB', failing)).toBeNull();
  expect(await loadCompanyName('ZZZB', failing)).toBeNull();
  expect(asked).toBe(2);
  expect(await loadCompanyName('bad ticker', fake)).toBeNull();
  expect(count).toBe(1);
});

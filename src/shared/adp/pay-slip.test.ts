/// <reference types="bun" />
/// <reference lib="esnext" />
// The additional withholding out of a pay statement's PDF. Every name and amount is made up (public repo)
import { expect, test } from 'bun:test';
import { drawn, slipPage, slipPdf, type Drawn } from '../fixtures/pay-slip-pdf';
import { isPdf, parsePaySlip } from './pay-slip';

const PLAIN = 'Federal: Standard Withholding Table';
const read = (...pages: Drawn[][]) => parsePaySlip(slipPdf(...pages));
const both = (federal: string, state = 'NJ: Table B') => { const s = read(slipPage(federal, state)); return [s.federalExtra, s.stateExtra]; };

test('the two amounts, and 0 where the line names none', () => {
  expect(read(slipPage(`${PLAIN},$50 Extra`, 'NJ: Table B,$10 Additional Tax'))).toEqual({ federalExtra: 50, stateExtra: 10 });
  expect(both(PLAIN)).toEqual([0, 0]);
  expect(both(`${PLAIN},$1,250.50 Extra`, 'NJ: Table B,$2,000 Additional Tax')).toEqual([1250.5, 2000]);
  expect(both(PLAIN, 'PA: Table A,$5 Additional Tax')).toEqual([0, 5]);
});

test('a line that is not there or has another shape is unknown, never 0', () => {
  expect(read(drawn(40, 700, 'Demo Employer Inc'))).toEqual({ federalExtra: null, stateExtra: null });
  // the filing status alone says nothing about the amount
  expect(read(drawn(40, 700, 'NJ: Married').concat(drawn(40, 680, 'Federal: Married')))).toEqual({ federalExtra: null, stateExtra: null });
  [`${PLAIN},$50`, `${PLAIN} $50 Extra`, `${PLAIN},$5,0 Extra`, `${PLAIN},50% Extra`, 'Federal: Table,$50 Extra', `${PLAIN} Exempt`].forEach((line) => expect([line, both(line)[0]]).toEqual([line, null]));
  expect(both(PLAIN, 'NJ: Table B,$10')[1]).toBeNull();
  // one state understood, the other not
  expect(read(slipPage(PLAIN, 'NJ: Table B').concat(drawn(40, 560, 'NY: Married 2 Additional $5'))).stateExtra).toBeNull();
});

test('the same line twice counts once, two different amounts are unknown, two states are one sum', () => {
  const twice = (a: string, b: string) => read(drawn(40, 680, a).concat(drawn(40, 300, b))).federalExtra;
  expect(twice(`${PLAIN},$50 Extra`, `${PLAIN},$50 Extra`)).toBe(50);
  expect(twice(`${PLAIN},$50 Extra`, `${PLAIN},$60 Extra`)).toBeNull();
  expect(twice(`${PLAIN},$50 Extra`, PLAIN)).toBeNull();
  expect(read(drawn(40, 680, 'NJ: Table B,$10 Additional Tax').concat(drawn(40, 300, 'PA: Table A,$5 Additional Tax'))).stateExtra).toBe(15);
});

test('a kerned word, words out of order, a small step in height, a line that goes on below, another column beside it', () => {
  const line = drawn(40, 680, `${PLAIN},$50 Extra`);
  const kerned = line.map((w, i) => ({ ...w, y: w.y + (i % 2 ? 1 : 0), parts: [w.parts[0]!.slice(0, 2), w.parts[0]!.slice(2)] })).reverse();
  expect(read(kerned).federalExtra).toBe(50);
  expect(read(drawn(40, 680, `${PLAIN},$1,250.00`).concat(drawn(80, 670, 'Extra Withholding'))).federalExtra).toBe(1250);
  expect(read(drawn(40, 680, PLAIN).concat(drawn(400, 680, 'Net Pay $1,234.56'))).federalExtra).toBe(0);
  expect(read(drawn(40, 680, PLAIN).concat(drawn(200, 680, 'NJ: Table B,$10 Additional Tax')))).toEqual({ federalExtra: 0, stateExtra: 10 });
});

test('the lines may be on a later page, and two pages never mix', () => {
  expect(read(drawn(40, 680, 'Demo Employer'), slipPage(`${PLAIN},$50 Extra`, 'NJ: Table B')).federalExtra).toBe(50);
  expect(read(drawn(40, 680, PLAIN), drawn(200, 680, 'Demo $9 Extra')).federalExtra).toBe(0);
});

test('escapes in a string, and what is no PDF or a compressed one: unknown, no error', () => {
  const bytes = (s: string) => new TextEncoder().encode(s);
  const stream = '1 0 0 1 9 9 Tm (\\106ederal:) Tj 1 0 0 1 20 9 Tm (Standard (\\)) Tj';
  expect(parsePaySlip(bytes(`%PDF-1.4\n1 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`))).toEqual({ federalExtra: null, stateExtra: null });
  ['', '<html>', '%PDF-', '%PDF-1.4 stream\n', '%PDF-1.4\n1 0 obj << /Length 5 >> stream\n(((((endstream'].forEach((s) => expect(parsePaySlip(bytes(s))).toEqual({ federalExtra: null, stateExtra: null }));
  const zipped = `${PLAIN}`;
  expect(parsePaySlip(bytes(`%PDF-1.4\n1 0 obj\n<< /Filter /FlateDecode /Length 90 >> stream\nBT 1 0 0 1 9 9 Tm (${zipped}) Tj ET\nendstream`)).federalExtra).toBeNull();
  // a length that is wrong or in another object: the stream still ends at its own word
  ['7', '9 0 R'].forEach((length) => expect(parsePaySlip(bytes(`%PDF-1.4\n1 0 obj\n<< /Length ${length} >> stream\nBT 1 0 0 1 9 9 Tm (Federal:) Tj 1 0 0 1 20 9 Tm (Standard Withholding Table) Tj ET\nendstream`)).federalExtra).toBe(0));
  expect([isPdf(bytes('%PDF-1.7')), isPdf(bytes('PDF-1.7'))]).toEqual([true, false]);
});

test('nothing but the two numbers comes out', () => {
  expect(JSON.stringify(read(slipPage(`${PLAIN},$50 Extra`, 'NJ: Table B')))).toBe('{"federalExtra":50,"stateExtra":0}');
});

/// <reference lib="esnext" />
// A stored year of closed positions with their lots (shared/realized.ts), every account, symbol, date and amount made
// up: X00001111 is taxable (a wash sale on the short term), X00002222 a Roth IRA. Used by the tests of the store, the
// tabs, the viewer's rules and the card
import type { RealizedStore } from '../realized';

export const REALIZED_STORE: RealizedStore = {
  version: 1,
  at: '2026-12-18T21:00:00.000Z',
  years: {
    '2026': {
      X00001111: {
        shortTerm: 5.5, longTerm: 20, total: 25.5, washShort: 2, washLong: null,
        positions: [
          {
            symbol: 'AAAA', description: 'AAAA DEMO CORP', cusip: '000000AA1', cost: 100, proceeds: 130.5, shortTerm: 10.5, longTerm: 20, total: 30.5,
            lots: [
              { acquired: '2026-11-20', sold: '2026-12-18', quantity: 1, cost: 40, proceeds: 50.5, gain: 10.5, term: 'short' },
              { acquired: '2025-01-05', sold: '2026-12-18', quantity: 2, cost: 60, proceeds: 80, gain: 20, term: 'long' },
            ],
            lotsPrint: '100|130.5|10.5|20',
          },
          {
            symbol: 'BBBB', description: 'BBBB DEMO INC', cusip: '000000BB2', cost: 50, proceeds: 45, shortTerm: -5, longTerm: null, total: -5,
            lots: [{ acquired: '2026-02-02', sold: '2026-03-10', quantity: 5, cost: 50, proceeds: 45, gain: -5, term: 'short' }],
            lotsPrint: '50|45|-5|',
          },
        ],
      },
      X00002222: {
        shortTerm: null, longTerm: 12.25, total: 12.25, washShort: null, washLong: null,
        positions: [
          {
            symbol: 'CCCC', description: 'CCCC DEMO ETF', cusip: '000000CC3', cost: 40, proceeds: 52.25, shortTerm: null, longTerm: 12.25, total: 12.25,
            lots: [{ acquired: '2026-06-01', sold: '2026-12-18', quantity: 1, cost: 40, proceeds: 52.25, gain: 12.25, term: 'long' }],
            lotsPrint: '40|52.25||12.25',
          },
        ],
      },
    },
  },
};

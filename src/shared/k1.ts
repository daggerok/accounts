/// <reference lib="esnext" />
// K-1 by name (plan composable-screener, step 3): which held securities send a Schedule K-1 instead of a Form 1099.
// Pure, no imports. The name decides first (a limited partnership says LP), the Fidelity/criteria tax form when it is known,
// and two exception lists, each entry proven by the issuer's own tax page (url, day it was read, the deciding sentence)

/** a name that says limited partnership: SEC and Yahoo names ("Enterprise Products Partners L.P.", "MPLX LP") and Fidelity's upper-case descriptions */
export const K1_NAME = /(^|[ ,])(L\.? ?P\.?|LIMITED PARTNERSHIP)([ ,]|$)/i;

/** the proof of one exception: the issuer's own page, the day it was read and the sentence that decides */
export type K1Proof = { symbol: string; issuer: string; url: string; checked: string; quote: string };   // checked: YYYY-MM-DD

const PROSHARES = 'https://www.proshares.com/resources/tax-and-filing-documents/k-1s-form-1065';
const PROSHARES_QUOTE = 'All ProShares Trust II products are structured as commodity pools, which generate K-1 forms.';
const USCF = 'https://www.uscfinvestments.com/tax-information';
const USCF_QUOTE = 'They issue a Schedule K-1 to each shareholder to report the shareholder’s share of income, gains, losses deductions, or any other taxable event instead of a Form 1099.';
const proshares = (symbol: string): K1Proof => ({ symbol, issuer: 'ProShares Trust II', url: PROSHARES, checked: '2026-12-16', quote: PROSHARES_QUOTE });
const uscf = (symbol: string): K1Proof => ({ symbol, issuer: 'United States Commodity Funds', url: USCF, checked: '2026-12-16', quote: USCF_QUOTE });

/** issuers of a Schedule K-1 whose name has no LP marker (commodity pool funds and the like), each proven by its issuer's page.
 * The ProShares tickers are the ones the page lists under "Funds that generate a K-1" (raw read 2026-12-16, each ticker found on it) */
export const K1_EXTRA: readonly K1Proof[] = [
  ...['UVXY', 'VIXY', 'VIXM', 'SVXY', 'UCO', 'BOIL', 'UGL', 'AGQ', 'SCO', 'KOLD', 'GLL', 'ZSL', 'ULE', 'YCL', 'EUO', 'YCS'].map(proshares),
  uscf('USO'), uscf('UNG'),
];

/** issuers with an LP name that send a Form 1099 (taxed as a corporation), each proven by its issuer's page */
export const K1_NOT: readonly K1Proof[] = [
  { symbol: 'KRP', issuer: 'Kimbell Royalty Partners, LP', url: 'https://kimbellrp.investorroom.com/tax-information', checked: '2026-12-16', quote: 'Thus, a K-1 is not provided for investors in these units. A 1099-DIV should be provided by your broker-dealer.' },
];

/** a security sends a K-1: in this order: K1_NOT has the symbol -> false; K1_EXTRA has it -> true; taxForm matches /k-?1/i -> true;
 * taxForm matches /1099/ -> false; else any name matches K1_NAME */
export function isK1(symbol: string, names: ReadonlyArray<string | undefined>, taxForm?: string): boolean {
  const s = symbol.trim().toUpperCase();
  if (K1_NOT.some((x) => x.symbol === s)) return false;
  if (K1_EXTRA.some((x) => x.symbol === s)) return true;
  if (taxForm !== undefined) {
    if (/k-?1/i.test(taxForm)) return true;
    if (/1099/.test(taxForm)) return false;
  }
  return names.some((n) => n !== undefined && K1_NAME.test(n));
}

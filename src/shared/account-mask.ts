// How an account number is shown on screen (owner 2026-12-09: "I wanted to have different view like 3 dots on bottom,
// not on the middle ...NUMBER"): one ellipsis, three dots on the baseline, then the last four digits. Until 2026-12-09
// it was three middle dots, so a filter saved or typed with those still has to find the account (fromLegacyMask)

/** the mask glyph: U+2026 HORIZONTAL ELLIPSIS */
export const MASK = '…';
const LEGACY_MASK = /·{3}/g;

/** "…1234": the last four of an account number after the mask; empty for no number */
export const maskTail = (number: string): string => (number ? `${MASK}${number.slice(-4)}` : '');

/** a text with the old mask (three middle dots) written as the current one, so an old filter still matches */
export const fromLegacyMask = (text: string): string => text.replace(LEGACY_MASK, MASK);

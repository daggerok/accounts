// The price marks of a DRIP (owner 2026-12-27): under $50 a share a strong mark, from $50 to under $90 a light one. In the
// theme colour: green and red mean profit and loss. Pure
export const STRONG_PRICE = 50;
export const LIGHT_PRICE = 90;
export type PriceMark = 'strong' | 'light';
export const priceMark = (price: number | undefined): PriceMark | null =>
  (price === undefined || !(price > 0) || price >= LIGHT_PRICE ? null : price < STRONG_PRICE ? 'strong' : 'light');

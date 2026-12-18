import { createElement } from 'react';
import { tone } from '../app/format';
import { gainLossParts, type GlUnit } from '../app/gain-loss-parts';

/**
 * A change as two cells, the $ and the (%), each right-aligned in the gain or loss colour, so both line up from row to row
 * (app/gain-loss-parts.ts): `last` is the unit the list is sorted by, `as` the element of each part (a table cell or a
 * grid item), `classes` the place of each part, the first and the last
 */
export function GainLossParts({ usd, pct, last = 'pct', as = 'span', classes = ['', ''] }: {
  usd: number | undefined | null; pct: number | undefined | null; last?: GlUnit; as?: 'span' | 'td' | 'div'; classes?: [string, string];
}) {
  const parts = gainLossParts(usd, pct, last);
  const color = tone(usd);
  return <>{parts.map((text, i) => createElement(as, { key: i, className: `num whitespace-nowrap text-right ${color} ${classes[i]}`, 'data-gl-part': i === 0 ? 'first' : 'last' }, text))}</>;
}

/// <reference lib="esnext" />
// The answer of Fidelity's closedlots POST in the shape seen live on 2026-12-18: an HTML fragment with the paging meta
// tags (a one-page answer names itself as next and last page, pageSize is the number of rows returned) and one table of
// nine columns, every date, quantity and amount made up

export const LOTS_HEADERS = ['Acquired', 'Date sold', 'Quantity', 'Cost basis', 'Cost basis per share', 'Proceeds', 'Proceeds per share', 'Short-term gain/loss', 'Long-term gain/loss'];

/** one lot row of nine cells, the two gain cells marked as the page marks them */
export const lotRow = (cells: readonly string[]): string =>
  `<tr class="pvd-table__row posweb-lots-table-row">${cells.map((c, i) => `<td class="pvd-table__data-cell${i >= 7 ? ' posweb-cell-gain' : ''}"><span>${c}</span></td>`).join('')}</tr>`;

/** the whole fragment: meta tags, the header row (unless null) and the rows */
export function lotsHtml(rows: ReadonlyArray<readonly string[]>, opts: { next?: string; last?: string; headers?: readonly string[] | null; headTag?: 'th' | 'td' } = {}): string {
  const headers = opts.headers === undefined ? LOTS_HEADERS : opts.headers;
  const tag = opts.headTag ?? 'th';
  const head = headers ? `<thead><tr class="pvd-table__row posweb-lots-table-row-header">${headers.map((h) => `<${tag} class="pvd-table__header-cell">${h}</${tag}>`).join('')}</tr></thead>` : '';
  return `<meta name="nextPage" content="${opts.next ?? '1'}"><meta name="prevPage" content="1"><meta content="${opts.last ?? '1'}" name="lastPage">`
    + `<meta name='pageSize' content='${rows.length}'><meta name="drSize" content="${rows.length}">`
    + `<div class="posweb-lots"><table class="pvd-table">${head}<tbody>${rows.map(lotRow).join('')}</tbody></table></div>`;
}

export const LOTS_ROWS: string[][] = [
  ['Nov-20-2026', 'Dec-18-2026', '0.5', '$10.00', '$20.00', '$12.50', '$25.00', '+$2.50', '--'],
  ['Jan-05-2025', 'Dec-18-2026', '1,000.25', '$1,000.00', '$1.00', '$900.00', '$0.90', '--', '-$100.00'],
  ['Mar-03-2026', 'Dec-18-2026', '2', '$40.00', '$20.00', '$40.00', '$20.00', '$0.00', '--'],
];

export const CLOSED_LOTS_HTML: string = lotsHtml(LOTS_ROWS);

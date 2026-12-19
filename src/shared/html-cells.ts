/// <reference lib="esnext" />
// The rows and cells of an HTML fragment read as text, without a DOM: the userscript reads pages and fragments that
// are only ever text (mykplan's history form, Fidelity's closed lots), and the tests run them without a browser.
// Framework-free, pure

/** the few entities these pages use, as text */
export const decodeHtml = (s: string): string => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

// a cell's html as its text: tags dropped, entities decoded, spaces collapsed
const cellText = (c: string): string => decodeHtml(c.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/** the text of the td cells of one row */
export const cellsOf = (row: string): string[] => (row.match(/<td[\s\S]*?(?=<td|<\/tr|$)/gi) ?? []).map(cellText);

/** every `<tr ...>` of a fragment as { cls: class tokens, html: the rest of the row } */
export function rowsOf(html: string): Array<{ cls: string[]; html: string }> {
  return html.split(/<tr(?=[\s>])/i).slice(1).map((part) => {
    const m = /^[^>]*\bclass\s*=\s*["']([^"']*)["']/i.exec(part);
    return { cls: m ? m[1]!.split(/\s+/).filter((t) => t !== '') : [], html: part };
  });
}

/** the text of the td AND th cells of one row, decoded and trimmed */
export const anyCellsOf = (row: string): string[] => (row.match(/<t[dh][\s>][\s\S]*?(?=<t[dh][\s>]|<\/tr|$)/gi) ?? []).map(cellText);

/// <reference lib="esnext" />
// A made-up pay statement PDF in the shape ADP writes (public repo: no real name or amount): every word its own text
// operator, the content streams not compressed, an image stream that is

/** one drawn text: `parts` of one word (a kerned word is several strings) */
export interface Drawn { x: number; y: number; parts: string[] }
/** the words of a line, one after another in letters of 8 points; the text of a label ("NJ:") starts in a column of its own */
export function drawn(x: number, y: number, text: string): Drawn[] {
  let at = x;
  return text.split(' ').map((w) => {
    const word = { x: at, y, parts: [w] };
    at = /:$/.test(w) ? x + 40 : at + w.length * 4 + 2;
    return word;
  });
}

const escaped = (s: string): string => s.replace(/[\\()]/g, '\\$&');
const page = (words: readonly Drawn[]): string => words.map((w) => `BT\n/F1 8 Tf\n1 0 0 1 ${w.x} ${w.y} Tm [${w.parts.map((p) => `(${escaped(p)})`).join(' -12.5 ')}] TJ\nET`).join('\n');

/** the bytes of a PDF with these pages */
export function slipPdf(...pages: ReadonlyArray<readonly Drawn[]>): Uint8Array {
  const image = '\u0001\u0002BT (Federal:) Tj\u00ff';
  const objects = [`<< /Type /XObject /Filter /FlateDecode /Length ${image.length} >> stream \n${image}\nendstream`]
    .concat(pages.map((words) => { const s = page(words); return `<< /Length ${s.length} >> stream \n${s}\nendstream`; }));
  const text = `%PDF-1.4\n${objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join('')}trailer\n%%EOF`;
  return Uint8Array.from(Array.from(text), (c) => c.charCodeAt(0));
}

/** a page with the withholding lines of a statement and other made-up lines around them */
export const slipPage = (federal: string, state: string): Drawn[] => [
  ...drawn(40, 740, 'Demo Employer Inc'), ...drawn(40, 700, 'NJ: Married'),
  ...drawn(40, 680, federal), ...(/Extra$/.test(federal) ? drawn(80, 670, 'Withholding') : []),
  ...drawn(40, 650, state), ...drawn(40, 600, 'Demo Bank $1,234.56'),
];

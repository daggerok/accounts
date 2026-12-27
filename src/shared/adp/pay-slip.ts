/// <reference lib="esnext" />
// The PDF of an ADP pay statement (owner 2026-12-26): the only place that says how much additional income tax was asked to
// be withheld from that paycheck ("Federal: Standard Withholding Table,$50 Extra Withholding", "NJ: Table B,$10 Additional
// Tax"). Two numbers come out and nothing else: the text also names the employer, the address and the bank, so it is never
// returned, kept, logged or put into an error. No PDF library: ADP writes the text of a page as plain content streams
// (seen 2026-12-26: PDF 1.4, not encrypted, only the images are compressed), one word per text operator. Pure

/** the additional withholding of one paycheck; 0: its line is there without an amount, null: not found or not recognised */
export interface PaySlip { federalExtra: number | null; stateExtra: number | null }

/** the way the text is read; a higher number makes the script read the PDFs an older one did not understand once more */
export const SLIP_VERSION = 1;

/** the bytes start as a PDF does */
export const isPdf = (bytes: Uint8Array): boolean => [0x25, 0x50, 0x44, 0x46, 0x2d].every((b, i) => bytes[i] === b); // %PDF-

interface Word { text: string; x: number; y: number; size: number }

/** the content streams that are not compressed, as text of one character a byte */
function plainStreams(pdf: string): string[] {
  const out: string[] = [];
  const start = /\bstream[ \t]*\r?\n/g;
  for (let m = start.exec(pdf); m; m = start.exec(pdf)) {
    const from = m.index + m[0].length;
    const dict = pdf.slice(Math.max(pdf.lastIndexOf(' obj', m.index), pdf.lastIndexOf('endobj', m.index), 0), m.index);
    const length = /\/Length\s+(\d+)(?!\s+\d+\s+R)\b/.exec(dict);
    const named = length ? from + Number(length[1]) : -1;
    // the length may be wrong or kept in another object: then the end is where the word says it is
    const end = named >= 0 && /^\s*endstream/.test(pdf.slice(named, named + 20)) ? named : pdf.indexOf('endstream', from);
    if (end < 0) break;
    if (!/\/Filter\b/.test(dict)) out.push(pdf.slice(from, end));
    start.lastIndex = end + 'endstream'.length;
  }
  return out;
}

const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
/** the string that opens at `at` ("(" there), its escapes undone, and the place after its end */
function pdfString(s: string, at: number): { text: string; end: number } {
  let text = '';
  let depth = 1;
  let i = at + 1;
  for (; i < s.length; i += 1) {
    const c = s.charAt(i);
    if (c === '\\') {
      const octal = /^[0-7]{1,3}/.exec(s.slice(i + 1, i + 4));
      if (octal) { text += String.fromCharCode(parseInt(octal[0], 8) & 255); i += octal[0].length; continue; }
      i += 1;
      const e = s.charAt(i);
      if (e === '\r' && s.charAt(i + 1) === '\n') i += 1; // a line break after \ is not part of the string
      else if (e !== '\n' && e !== '\r') text += ESCAPES[e] ?? e;
      continue;
    }
    if (c === '(') depth += 1;
    if (c === ')') { depth -= 1; if (depth === 0) break; }
    text += c;
  }
  return { text, end: i + 1 };
}

/** the words of a content stream with their places. Read: Tf (the size), Tm, Td, TD (the place), Tj and TJ (the text) */
function wordsOf(stream: string): Word[] {
  const out: Word[] = [];
  let nums: number[] = [];
  let text = ''; // the strings since the last operator: a kerned word is several strings of one TJ
  let font = 0;
  let scale = 1;
  let x = 0;
  let y = 0;
  const token = /[-+]?(?:\d+\.?\d*|\.\d+)|[A-Za-z'"*]+|\/[^\s()<>[\]{}/%]*|<[0-9A-Fa-f\s]*>|\(/g;
  for (let m = token.exec(stream); m; m = token.exec(stream)) {
    const t = m[0];
    if (t === '(') {
      const s = pdfString(stream, m.index);
      text += s.text;
      token.lastIndex = s.end;
      continue;
    }
    if (/^[-+.\d]/.test(t)) { nums.push(Number(t)); continue; }
    if (t.charAt(0) === '/' || t.charAt(0) === '<') continue;
    const last = (n: number): number => nums[nums.length - n] ?? 0;
    if (t === 'BT') { x = 0; y = 0; scale = 1; }
    else if (t === 'Tf') font = last(1);
    else if (t === 'Tm' && nums.length >= 6) { scale = last(6); x = last(2); y = last(1); }
    else if ((t === 'Td' || t === 'TD') && nums.length >= 2) { x += last(2) * scale; y += last(1) * scale; }
    else if ((t === 'Tj' || t === 'TJ') && text.trim()) out.push({ text: text.trim(), x, y, size: Math.abs(font * scale) });
    nums = [];
    text = '';
  }
  return out;
}

/** words this close in height are one line */
const SAME_LINE = 1.2;
/** the text of a label may stand in a column of its own, so far from the label's end (in letter sizes) */
const AFTER_LABEL = 8;
/** is `next` too far right of `w` for the same sentence (another column of the page): Helvetica is about half its size wide */
const farRight = (w: Word, next: Word): boolean => w.size > 0 && next.x - w.x > w.size * (w.text.length * 0.6 + (/:$/.test(w.text) ? AFTER_LABEL : 1.5));

/** the words that follow `first` in its line, up to a gap or the next label ("NJ:") */
function sentence(words: readonly Word[], first: Word): Word[] {
  const line = words.filter((w) => w !== first && Math.abs(w.y - first.y) <= SAME_LINE && w.x > first.x).sort((a, b) => a.x - b.x);
  const out = [first];
  for (let i = 0; i < line.length; i += 1) {
    const w = line[i]!;
    if (/:$/.test(w.text) || farRight(out[out.length - 1]!, w)) break;
    out.push(w);
  }
  return out;
}

const said = (words: readonly Word[]): string => words.map((w) => w.text).join(' ').replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',');

/** the line under a sentence, in its own column: where a long one goes on; '' when that line starts with a label */
function under(words: readonly Word[], line: readonly Word[]): string {
  const first = line[0]!;
  const last = line[line.length - 1]!;
  const depth = first.size > 0 ? first.size * 2 : 20;
  const below = words.filter((w) => first.y - w.y > SAME_LINE && first.y - w.y <= depth && w.x >= first.x - 1 && w.x <= last.x + 1);
  if (!below.length) return '';
  const y = Math.max(...below.map((w) => w.y));
  const start = below.filter((w) => Math.abs(w.y - y) <= SAME_LINE).sort((a, b) => a.x - b.x)[0]!;
  return /:$/.test(start.text) ? '' : said(sentence(words, start));
}

const AMOUNT = '\\$?((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?)(?![\\d,.])';
interface Rule { plain: RegExp; extra: RegExp }
const FEDERAL: Rule = { plain: /^Standard Withholding Table$/i, extra: new RegExp(`^Standard Withholding Table,${AMOUNT} Extra(?: Withholding)?(?: |$)`, 'i') };
const STATE: Rule = { plain: /^Table [A-Z]$/i, extra: new RegExp(`^Table [A-Z],${AMOUNT} Additional(?: Tax)?(?: |$)`, 'i') };
/** a line of the label that is about the withholding; another one ("NJ: Married") is the filing status */
const ABOUT = /\b(table|extra|additional)\b/i;

/** the amount the lines of one label name: the same line twice counts once, two amounts or a line of another shape: null */
function extraOf(words: readonly Word[], label: string, rule: Rule): number | null {
  const found: Array<number | null> = [];
  words.filter((w) => w.text === label).forEach((w) => {
    const line = sentence(words, w);
    const own = said(line.slice(1));
    const next = under(words, line);
    if (!ABOUT.test(own)) return;
    if (rule.plain.test(own)) { found.push(/^([,$]|(extra|additional)\b)/i.test(next) ? null : 0); return; }
    const m = rule.extra.exec(own) ?? rule.extra.exec(said([{ ...w, text: own }, { ...w, text: next }]));
    found.push(m ? Number(m[1]!.replace(/,/g, '')) : null);
  });
  const first = found[0];
  return first !== undefined && found.every((x) => x === first) ? first : null;
}

/** the two numbers of a pay statement's PDF; whatever is not understood is null, never 0 */
export function parsePaySlip(bytes: Uint8Array): PaySlip {
  if (!isPdf(bytes)) return { federalExtra: null, stateExtra: null };
  // every page on its own: the same heights mean another line on another page
  const pages = plainStreams(new TextDecoder('latin1').decode(bytes)).map(wordsOf);
  // one sentence never crosses a page, so the pages are set far apart
  const words = pages.flatMap((page, i) => page.map((w) => ({ ...w, y: w.y - i * 100_000 })));
  const states = Array.from(new Set(words.map((w) => w.text).filter((s) => /^[A-Z]{2}:$/.test(s))))
    .filter((label) => words.some((w) => w.text === label && ABOUT.test(said(sentence(words, w).slice(1)))))
    .map((label) => extraOf(words, label, STATE));
  // two states: both are state income tax
  const stateExtra = states.length && states.every((x) => x !== null) ? Math.round(states.reduce<number>((sum, x) => sum + x! * 100, 0)) / 100 : null;
  return { federalExtra: extraOf(words, 'Federal:', FEDERAL), stateExtra };
}

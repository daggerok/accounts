// A quick filter chip writes its words into the filters of the columns it names, and is on while they are there (plan
// etf-strategy-enums section 6, P4). Words after one another narrow together (a space is AND), so chips stack. Pure
export interface FilterChip { id: string; filters: Record<string, string> }

/** the words of a filter text that has no comma; [] for one with a comma (a list of picks is not a chip's text) */
export const chipTokens = (text: string): string[] => (text.indexOf(',') >= 0 ? [] : text.trim().split(/\s+/).filter(Boolean));
const has = (words: readonly string[], word: string): boolean => words.some((w) => w.toLowerCase() === word.toLowerCase());

/** every column of the chip holds the chip's word */
export const chipOn = (filters: Record<string, string>, chip: FilterChip): boolean =>
  Object.keys(chip.filters).every((key) => has(chipTokens(filters[key] ?? ''), chip.filters[key]!));

/** on: its words leave (an emptied column is dropped); off: they are added after the words already there; a text with a comma is replaced */
export function toggleChip(filters: Record<string, string>, chip: FilterChip): Record<string, string> {
  const on = chipOn(filters, chip);
  const next = { ...filters };
  Object.keys(chip.filters).forEach((key) => {
    const word = chip.filters[key]!;
    const words = chipTokens(next[key] ?? '');
    const now = on ? words.filter((w) => w.toLowerCase() !== word.toLowerCase()) : has(words, word) ? words : words.concat(word);
    if (now.length) next[key] = now.join(' ');
    else delete next[key];
  });
  return next;
}

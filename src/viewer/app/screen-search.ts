/** The quick search of the 🔍 Screeners & Filters list: a screen stays when every word of the query is in its name or hint
 * (case ignored); an empty query keeps all */
export function matchesScreenQuery(name: string, hint: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = `${name} ${hint}`.toLowerCase();
  return words.every((w) => hay.includes(w));
}

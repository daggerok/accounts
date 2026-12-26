/// <reference lib="esnext" />
// The search field of the 🔍 Screeners & Filters list: what a filter is found by, which one Enter toggles and where the arrows
// go (drawn by ui/ScreensPanel.tsx and ui/FilterField.tsx)
import { GROUP_LABEL, screenLabel, type Screen } from './screens';
import { t } from './i18n';

/** words a filter is looked for by that are not in its texts, in both languages, by the id of the ready screen */
export const SCREEN_KEYWORDS: Record<string, string> = {
  drips: 'reinvest реинвестирование', trap: 'sell продать ловушка', 'no-trap': 'safe безопасные', k1: 'partnership mlp партнёрство',
  'q-hide': 'bad плохие', 'q-sell': 'продать', 'q-fcf-positive-5y': 'cash денежный поток', 'q-fcf-margin': 'cash денежный поток',
  'q-fcf-conversion': 'cash денежный поток', 'q-share-count-change': 'buyback dilution выкуп размытие', 'q-net-debt-to-ebitda': 'leverage долг',
  'q-debt-to-equity': 'leverage долг', 'q-interest-coverage': 'debt долг проценты', 'q-fcf-payout': 'dividend дивиденды',
  'q-dps-stable-5y': 'dividend дивиденды', 'q-1099': 'k-1 partnership mlp tax налоги', 'q-no-risky': 'industry отрасль', 'q-clear': 'industry отрасль',
  'h-yield': 'доходность', 'h-growth': 'рост дивидендов', 'h-fcf': 'cash payout', 'h-debt': 'leverage долг', 'h-roe': 'return on equity', 'h-cap': 'size капитализация',
  'b-yield': 'dividend доходность', 'b-streak': 'aristocrat аристократ', 'b-payout': 'dividends выплаты', 'b-leverage': 'debt долг', 'b-coverage': 'debt долг',
  'b-roic': 'return on capital', 'b-pe': 'valuation price earnings оценка', 'b-buyback': 'dilution выкуп', 'b-shyield': 'buyback выкуп', 'b-beta': 'volatility risk волатильность',
  'b-1099': 'k-1 partnership mlp tax налоги',
};

export interface SearchItem { id: string; name: string; text: string }

/** lower case, ё as е, K-1 as k1, P/E as pe, then the words */
export const wordsOf = (s: string): string[] =>
  s.toLowerCase().replace(/ё/g, 'е').replace(/k-1/g, 'k1').replace(/p\/e/g, 'pe').split(/[^a-zа-я0-9.%$]+/).filter(Boolean);

/** every word of the query starts some word of the text; an empty query fits all */
export function matchesQuery(text: string, query: string): boolean {
  const words = wordsOf(text);
  return wordsOf(query).every((q) => words.some((w) => w.startsWith(q)));
}

/** what a screen is searched by: the name shown, the English name, the short name, the group in both languages, the explanation, the keywords */
export function searchItem(s: Screen, hint: string): SearchItem {
  const name = screenLabel(s);
  const group = s.group ? `${GROUP_LABEL[s.group]} ${t(GROUP_LABEL[s.group])}` : '';
  return { id: s.id, name, text: [name, s.name, s.alias ?? '', group, hint, SCREEN_KEYWORDS[s.id] ?? ''].join(' ') };
}

/** the row Enter toggles: the first whose NAME fits, else the first that fits; null with an empty query or no match */
export function firstHit(items: readonly SearchItem[], query: string): string | null {
  if (wordsOf(query).length === 0) return null;
  const hit = items.find((i) => matchesQuery(i.name, query)) ?? items.find((i) => matchesQuery(i.text, query));
  return hit ? hit.id : null;
}

/** the explanation without the name it starts with ("Interest coverage (Bahnsen): EBIT covers..." -> "EBIT covers...") */
export function plainHint(name: string, hint: string): string {
  const at = hint.indexOf(': ');
  if (at <= 0) return hint;
  const head = hint.slice(0, at).toLowerCase();
  const shown = name.toLowerCase();
  if (!head.startsWith(shown) && !shown.includes(head)) return hint;
  const rest = hint.slice(at + 2);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** where the arrows go in a list of `count` checkboxes; `at` -1 is the field; null = not a step */
export function pickerStep(count: number, at: number, key: string): number | 'field' | null {
  if (count <= 0) return null;
  if (key === 'ArrowDown') return Math.min(count - 1, at + 1);
  if (key === 'ArrowUp' && at >= 0) return at === 0 ? 'field' : at - 1;
  return null;
}

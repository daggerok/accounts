/// <reference lib="esnext" />
// Fidelity's price history: the request the quote pages make for their price chart (fastquote, GET, JSONP) and its
// answer. READ ONLY, two readers: the betas of what is not a stock (beta.ts, userscript/beta-sync.ts) and the price
// ranges 1W to 10Y of held funds (price-ranges.ts, userscript/ranges-sync.ts). Both may send this GET and nothing else
// to fastquote (`chartAllowed`). Seen live 2026-12-06: one DAILY request answers 10 years (about 2,520 bars a symbol),
// 5 symbols in one request work, mutual funds have one bar a day, closes are split-adjusted (a split shows as action SP)

export const CHART_URL = 'https://fastquote.fidelity.com/service/marketdata/historical/chart/json';

export type BarWidth = 'DAILY' | 'WEEKLY' | 'MONTHLY';
const two = (n: number): string => String(n).padStart(2, '0');
const chartDay = (d: Date, end: boolean): string => `${d.getFullYear()}/${two(d.getMonth() + 1)}/${two(d.getDate())}-${end ? '23:59:59' : '00:00:00'}`;

/** the price history request the quote pages make: several symbols at once, JSONP with `callback` (required) */
export function chartUrl(symbols: string[], from: Date, to: Date, bar: BarWidth, callback = 'cb'): string {
  const q: Array<[string, string]> = [['corpActions', 'Y'], ['timestamp', 'start'], ['symbols', symbols.join(',')], ['startDate', chartDay(from, false)], ['endDate', chartDay(to, true)], ['barWidth', bar], ['extendedHours', 'N'], ['productid', 'researchexperience'], ['callback', callback]];
  return `${CHART_URL}?${q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

/** the only request to the price history: a GET of the chart address with a query, no fragment */
export const chartAllowed = (method: string, url: string): boolean => method === 'GET' && url.startsWith(`${CHART_URL}?`) && url.indexOf('#') < 0;

/** the JSON inside a JSONP answer: optional whitespace, name(, JSON, ), optional ; */
export function parseJsonp(text: string): unknown {
  const m = /^\s*[\w$.]+\s*\(([\s\S]*)\)\s*;?\s*$/.exec(text);
  if (!m) throw new Error('the price history answer is not JSONP');
  return JSON.parse(m[1]!) as unknown;
}

export interface Bar { date: string; close: number }
export interface Series { bars: Bar[]; dividends: Record<string, number> } // dividends: ex-date (YYYY-MM-DD) -> cash per share

/** symbol -> its bars (oldest first) and cash dividends; throws when the answer has another shape */
export function parseChart(json: unknown): Record<string, Series> {
  const list = (json as { Symbol?: unknown } | null)?.Symbol;
  if (!Array.isArray(list)) throw new Error('no Symbol list in the price history answer');
  const out: Record<string, Series> = {};
  list.forEach((raw) => {
    const s = raw as { Identifier?: string; RequestedSymbol?: string; BarList?: { BarRecord?: unknown }; CorporateActions?: { CorporateActionsList?: unknown } };
    const sym = String(s.RequestedSymbol || s.Identifier || '').trim().toUpperCase();
    if (!sym) return;
    const recs = Array.isArray(s.BarList?.BarRecord) ? (s.BarList!.BarRecord as Array<{ lt?: string; cl?: string }>) : [];
    const bars: Bar[] = [];
    recs.forEach((b) => {
      const m = /^(\d{4})\/(\d{2})\/(\d{2})/.exec(String(b.lt ?? ''));
      const close = Number(b.cl);
      if (m && Number.isFinite(close) && close > 0) bars.push({ date: `${m[1]}-${m[2]}-${m[3]}`, close });
    });
    bars.sort((a, b) => (a.date < b.date ? -1 : 1));
    const dividends: Record<string, number> = {};
    const acts = Array.isArray(s.CorporateActions?.CorporateActionsList) ? (s.CorporateActions!.CorporateActionsList as Array<{ actionType?: string; rate?: string; exDate?: string }>) : [];
    acts.forEach((a) => {
      // cash dividends only (CD.R regular, other CD.* kinds too); splits and the rest are not income
      if (!/^CD\b/.test(String(a.actionType ?? ''))) return;
      const rate = Number(a.rate);
      const secs = Number(a.exDate);
      if (!Number.isFinite(rate) || rate <= 0 || !Number.isFinite(secs) || secs <= 0) return;
      const day = new Date(secs * 1000).toISOString().slice(0, 10);
      dividends[day] = (dividends[day] ?? 0) + rate;
    });
    out[sym] = { bars, dividends };
  });
  return out;
}

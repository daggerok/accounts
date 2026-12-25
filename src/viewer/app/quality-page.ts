/// <reference lib="esnext" />
// What the page /quality shows: the ready quality screens picked and joined, its two switches, and the rows that pass. The rules,
// the trees and the joining are the ones of Positions (app/screen-predicates.ts, shared/filter-combine.ts). Pure
import type { Position } from '../../shared/model';
import { combineScreens } from '../../shared/filter-combine';
import { evaluateFilterTree, type FilterGroupNode, type FilterRegistry } from '../../shared/filter-tree';
import { qualityScore } from '../../shared/quality';
import { Q_SCORE, qKey } from './quality-columns';
import { CLEAR_TREE, Q_CORE, QUALITY_SCREENS, isQualityScreen } from './quality-presets';
import { keepNaTree } from './quality-rules';
import type { Screen } from './screens';

export interface QualityView { picks: string[]; op: 'AND' | 'OR'; /** clear business sectors only */ clear: boolean; keepNa: boolean; guide: boolean }
export const DEFAULT_QUALITY_VIEW: QualityView = { picks: [Q_CORE], op: 'AND', clear: true, keepNa: false, guide: false };

/** the saved view; an unknown screen is dropped, a part that cannot be read gets its default */
export function asQualityView(raw: unknown): QualityView {
  const v = raw as Partial<QualityView> | null;
  if (!v || typeof v !== 'object') return DEFAULT_QUALITY_VIEW;
  return {
    picks: Array.isArray(v.picks) ? v.picks.filter((x, i, all): x is string => typeof x === 'string' && isQualityScreen(x) && all.indexOf(x) === i) : DEFAULT_QUALITY_VIEW.picks,
    op: v.op === 'OR' ? 'OR' : 'AND', clear: v.clear !== false, keepNa: v.keepNa === true, guide: v.guide === true,
  };
}

export const pickedScreens = (view: QualityView): Screen[] => view.picks.map((id) => QUALITY_SCREENS.find((s) => s.id === id)).filter((s): s is Screen => !!s);
/** a press on a pill: the screen joins the picked ones or leaves them; the second one joins with AND */
export function togglePick(view: QualityView, id: string): QualityView {
  const has = view.picks.indexOf(id) >= 0;
  return { ...view, picks: has ? view.picks.filter((x) => x !== id) : view.picks.concat(id), op: !has && view.picks.length < 2 ? 'AND' : view.op };
}

/** the whole filter of the page as one tree, null when nothing is asked: the picked screens, the clear sectors, the N/A switch */
export function qualityTree(view: QualityView): FilterGroupNode | null {
  const trees = pickedScreens(view).map((s) => s.def.tree);
  const parts = (trees.length ? [combineScreens(view.op, trees)] : []).concat(view.clear ? [CLEAR_TREE] : []);
  return parts.length ? keepNaTree(combineScreens('AND', parts), view.keepNa) : null;
}

/** the companies that pass, the best score first, then by ticker; no score last */
export function qualityFound(rows: readonly Position[], tree: FilterGroupNode | null, registry: FilterRegistry<Position>): Position[] {
  const score = (p: Position): number => (p.quality ? qualityScore(p.quality) ?? -9 : -9);
  return (tree ? rows.filter((p) => evaluateFilterTree(tree, p, registry).matched) : rows.slice()).map((p) => ({ p, s: score(p) }))
    .sort((a, b) => b.s - a.s || (a.p.symbol < b.p.symbol ? -1 : a.p.symbol > b.p.symbol ? 1 : 0)).map((x) => x.p);
}

const BASE_KEYS: readonly string[] = [Q_SCORE].concat((['fcfMargin', 'grossMargin', 'roic', 'shareCountChange', 'netDebtToEbitda', 'interestCoverage', 'fcfPayoutRatio'] as const).map(qKey));
/** the columns of the table: the main ones, then those the picked screens add */
export function qualityPageKeys(view: QualityView): string[] {
  const out = BASE_KEYS.slice();
  pickedScreens(view).forEach((s) => s.def.show.forEach((k) => { if (out.indexOf(k) < 0) out.push(k); }));
  return out;
}

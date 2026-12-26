/// <reference lib="esnext" />
// The ready quality screens (owner 2026-12-25): trees of the rules of app/quality-rules.ts, used by the 🔍 panel on Positions,
// by the page /quality and by the guide. The presets stay at most 2 levels deep, so any of them can be joined with others
import type { FilterGroupNode, FilterNode, FilterParams, FilterRuleNode } from '../../shared/filter-tree';
import { QUALITY_CRITERIA, criterionOf, type QualityId } from '../../shared/quality';
import { t } from './i18n';
import { Q_DIVIDENDS, Q_SCORE, qKey } from './quality-columns';
import { QUALITY_RULE, qualityRules } from './quality-rules';
import type { Screen, ScreenDef } from './screens';

/** a leaf without an id: numbered where the tree is made */
type Leaf = { key: string; not?: boolean; params?: FilterParams };
const rule = (id: QualityId, params?: FilterParams): Leaf => ({ key: `${QUALITY_RULE}${criterionOf(id).rule}`, params });
const named = (key: string, not = false, params?: FilterParams): Leaf => ({ key: `${QUALITY_RULE}${key}`, not, params });
const K1: Leaf = { key: 'k1_partnership' };

const leaf = (l: Leaf, id: string): FilterRuleNode => ({ id, kind: 'rule', predicateKey: l.key, ...(l.params ? { params: l.params } : {}), ...(l.not ? { negated: true } : {}) });
const group = (combinator: 'AND' | 'OR', leaves: readonly Leaf[]): FilterGroupNode => ({ id: 'n0', kind: 'group', combinator, children: leaves.map((l, i): FilterNode => leaf(l, `n${i + 1}`)) });

/** the formula of Quality Core: the six checks, no risky sector, no K-1; `strict` takes the strict ROIC */
const core = (strict = false): Leaf[] => [
  rule('fcfPositive5Y'), rule('grossMargin'), rule('roic', strict ? { border: criterionOf('roic').strict! } : undefined), rule('netDebtToEbitda'), rule('interestCoverage'), rule('shareCountChange'),
  named('excluded_sectors', true), { ...K1, not: true },
];
/** any one condemns: the four kill switches and a K-1 */
const kills = (params?: FilterParams): Leaf[] => QUALITY_CRITERIA.filter((c) => c.kill).map((c) => named(c.kill!.rule, false, params)).concat(K1);

const BEST = { key: Q_SCORE, dir: -1 } as const;
const WORST = { key: Q_SCORE, dir: 1 } as const;
const KEY_COLUMNS: readonly string[] = [Q_SCORE, qKey('fcfMargin'), qKey('roic'), qKey('netDebtToEbitda'), qKey('interestCoverage')];
const PAYOUT = qKey('fcfPayoutRatio');

const CORE_DEF: ScreenDef = { tree: group('AND', core()), sort: { ...BEST }, show: KEY_COLUMNS.slice() };
const SAFE_DEF: ScreenDef = { tree: group('AND', core().concat(rule('fcfPayoutRatio'), rule('dpsStable5Y'), named('form_1099'))), sort: { ...BEST }, show: KEY_COLUMNS.concat(PAYOUT) };
/** a fund and a company with no data stay: only a proven failure hides a row */
const HIDE_DEF: ScreenDef = { tree: { ...group('OR', kills({ na: 'no' })), negated: true }, sort: { ...BEST }, show: KEY_COLUMNS.concat(PAYOUT) };
const SELL_DEF: ScreenDef = { tree: group('OR', kills()), sort: { ...WORST }, show: KEY_COLUMNS.concat(PAYOUT) };
const LONG_DEF: ScreenDef = { tree: group('AND', core(true).concat(rule('fcfMargin', { border: criterionOf('fcfMargin').strict! }), named('clear_sectors'))), sort: { ...BEST }, show: KEY_COLUMNS.slice() };
const DIVIDENDS_DEF: ScreenDef = { tree: group('AND', core().concat(named('dividends_score'))), sort: { key: Q_DIVIDENDS, dir: -1 }, show: KEY_COLUMNS.concat(Q_DIVIDENDS) };

/** the ids of the two tabs of the page /quality */
export const Q_CORE = 'q-core';
export const Q_SAFE = 'q-safe';

const PRESETS: Screen[] = [
  { id: Q_CORE, name: 'Quality Core (Munger/Buffett)', alias: 'QCore', def: CORE_DEF },
  { id: Q_SAFE, name: 'Quality + Safe Dividends', alias: 'QSafeDiv', def: SAFE_DEF },
  { id: 'q-hide', name: 'Kill-Switch Filter (Hide Bad)', alias: 'HideBad', def: HIDE_DEF },
  { id: 'q-sell', name: 'Candidates to sell', alias: 'ToSell', def: SELL_DEF },
  { id: 'q-long', name: 'Core for 10+ years', alias: 'Core10Y', def: LONG_DEF },
  { id: 'q-dividends', name: 'Quality + dividends score 2+', alias: 'QDiv2', def: DIVIDENDS_DEF },
].map((s) => ({ ...s, own: false, group: 'quality' as const }));

/** one screen a rule, to be joined with AND and OR as the owner likes: the criteria, then the form, the sectors and the scores */
const atom = (id: string, name: string, alias: string, l: Leaf, show: string[]): Screen => ({ id, name, alias, own: false, group: 'quality', def: { tree: group('AND', [l]), sort: null, show } });
const ATOMS: Screen[] = ([
  ['fcfPositive5Y', 'FCF above 0 every year 5Y', 'FCF5Y'], ['fcfMargin', 'FCF margin 10%+', 'FCFMarg'], ['fcfConversion', 'FCF / net income 0.8+', 'FCFtoNI'], ['revenueStability5Y', 'Revenue stability 5Y', 'RevStab'],
  ['grossMargin', 'Gross margin 40%+', 'GrossM'], ['operatingMargin', 'Operating margin 15%+', 'OperM'], ['roic', 'ROIC 12%+', 'ROIC12'], ['shareCountChange', 'Share count not up 5Y', 'Shares5Y'],
  ['netDebtToEbitda', 'Net debt / EBITDA below 3', 'NetDebt3'], ['debtToEquity', 'Debt / equity below 1.5', 'DebtEq'], ['interestCoverage', 'Interest coverage 4+', 'IntCov4'], ['fcfPayoutRatio', 'FCF payout up to 75%', 'FCFPay75'], ['dpsStable5Y', 'Dividend not cut 5Y', 'NoCut5Y'],
] as Array<[QualityId, string, string]>).map(([id, name, alias]) => atom(`q-${criterionOf(id).rule.replace(/_/g, '-')}`, name, alias, rule(id), [qKey(id)])).concat([
  atom('q-1099', 'Form 1099 only', 'Form1099', named('form_1099'), []),
  atom('q-no-risky', 'No risky sectors', 'NoRisky', named('excluded_sectors', true), []),
  atom('q-clear', 'Clear sectors', 'Clear', named('clear_sectors'), []),
  atom('q-score', 'Quality score 2+', 'QScore2', named('score'), [Q_SCORE]),
]);

/** every ready quality screen, the presets first */
export const QUALITY_SCREENS: readonly Screen[] = PRESETS.concat(ATOMS);
/** the ids of the presets: the buttons and the examples of the guide */
export const QUALITY_PRESETS: readonly string[] = PRESETS.map((s) => s.id);
export const isQualityScreen = (id: string): boolean => QUALITY_SCREENS.some((s) => s.id === id);

/** the switch Clear business sectors only of the page, as a tree to join */
export const CLEAR_TREE: FilterGroupNode = group('AND', [named('clear_sectors')]);

/** the hint of the rule a screen of one rule holds */
export function ruleHint(id: string): string {
  const only = QUALITY_SCREENS.find((s) => s.id === id)?.def.tree.children[0];
  return (only?.kind === 'rule' && qualityRules().find((r) => r.key === only.predicateKey)?.hint) || '';
}

/** what a quality screen is for: a preset says it itself, one of a single rule by the hint of the rule */
export const qualityHint = (id: string): string => presetHint(id) || ruleHint(id);

/** what a preset is for, one line; '' for the screens of one rule (the rule has its own hint) */
export const presetHint = (id: string): string => ({
  [Q_CORE]: t('Quality Core: cash above 0 every year, high margins and return on capital, little debt, no dilution, no risky sector, no K-1. The base list of strong businesses'),
  [Q_SAFE]: t('Quality + Safe Dividends: Quality Core that also pays a dividend from its cash (up to 75%), did not cut it in 5 years and sends a Form 1099'),
  'q-hide': t('Hide Bad: hides a company once one kill switch is proven: no free cash flow, net debt of 3 EBITDA and more, weak interest coverage, a payout above 80% of cash, or a K-1. Funds and rows with no data stay'),
  'q-sell': t('Candidates to sell: at least one kill switch fired, the worst first. Use it on Positions to check what you hold'),
  'q-long': t('Core for 10+ years: Quality Core with the strict ROIC (15%) and FCF margin (15%), clear sectors only'),
  'q-dividends': t('Quality + dividends score 2+: Quality Core whose dividend criteria average at least 2 of 3'),
} as Record<string, string>)[id] ?? '';

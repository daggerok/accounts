/// <reference lib="esnext" />
// The quality criteria (shared/quality.ts) as named rules of the filter trees: one rule a criterion with its number, the kill
// switches, the tax form, the sectors and the two scores. Every rule says what a row with no data counts as (`na`), applied
// before the ! of the tree: unknown (the row is not listed, as with every other rule), yes or no
import type { Position } from '../../shared/model';
import type { FilterGroupNode, FilterNode, FilterParams, RuleResult } from '../../shared/filter-tree';
import { CLEAR_SECTORS, EXCLUDED_KINDS, QUALITY_CRITERIA, REVENUE_MAX_DROP, REVENUE_MIN_CAGR, judge, judgeKill, qualityScore, type ClearSector, type ExcludedKind, type QualityCriterion, type QualityFacts, type QualityOptions, type Verdict } from '../../shared/quality';
import { t } from './i18n';
import { borderText, clearName, excludedName, qualityName, qualityWhy } from './quality-texts';
import { makeRule, notStock, num, on, type NamedRule, type ParamDef } from './rule-parts';

export const QUALITY_RULE = 'quality_';
export const isQualityRule = (key: string): boolean => key.startsWith(QUALITY_RULE);

const NA = ['unknown', 'yes', 'no'] as const;
type Na = (typeof NA)[number];
const naWord = (v: string): string => (v === 'yes' ? t('Yes') : v === 'no' ? t('No') : t('Not listed'));
const naParam = (): ParamDef => ({ key: 'na', label: t('No data counts as'), hint: t('What a row with no data (N/A) counts as in this rule: Not listed leaves it out, Yes passes it, No fails it. It is read before the ! of the rule'), kind: 'choice', default: 'unknown', choices: NA.slice(), choiceLabel: naWord });

const STATE: Record<Verdict, RuleResult['state']> = { pass: 'match', fail: 'fail', unknown: 'missing', skip: 'skip' };

/** a rule over the quality facts of a row; a fund and a stock with no facts are no data */
function qualityRule(r: Pick<NamedRule, 'label' | 'hint' | 'params' | 'text'> & { id: string }, run: (f: QualityFacts, q: FilterParams) => Verdict): NamedRule {
  const { id, ...rest } = r;
  return makeRule({ ...rest, key: `${QUALITY_RULE}${id}`, group: 'quality', needs: ['quality'], params: r.params.concat(naParam()) }, (p: Position, q) => {
    const none = notStock(p);
    const f = p.quality;
    const result: RuleResult = none ?? (f ? { state: STATE[run(f, q)] } : { state: 'missing' });
    if (result.state !== 'missing') return result;
    const na = q.na as Na;
    return na === 'yes' ? { state: 'match' } : na === 'no' ? { state: 'fail' } : { state: 'missing', missing: result.missing ?? [r.label] };
  });
}

const yearsOf = (q: FilterParams): 1 | 5 => (q.years === '1Y' ? 1 : 5);

/** the params of a criterion besides `na`, each with the normal and the strict number as its presets */
function paramsOf(c: QualityCriterion): ParamDef[] {
  const out: ParamDef[] = [];
  if (c.border !== null) out.push({ key: 'border', label: t('Border'), hint: t('The number the value is held against; the first preset is the normal one, the second the strict one'), kind: 'number', default: c.border, presets: c.strict === null ? [c.border] : [c.border, c.strict], unit: c.unit, step: c.unit === '%' ? 1 : 0.1 });
  if (c.id === 'revenueStability5Y') out.push(
    { key: 'maxDropPct', label: t('Yearly drop up to, %'), hint: t('The largest fall of one year that is still fine'), kind: 'number', default: REVENUE_MAX_DROP, unit: '%', min: 0, step: 1 },
    { key: 'minCagrPct', label: t('or growth 5Y a year at least, %'), hint: t('A company that grew at least this much a year over 5 years passes with any single year'), kind: 'number', default: REVENUE_MIN_CAGR, unit: '%', step: 1 });
  if (c.id === 'grossMargin') out.push({ key: 'maxMarginDrop', label: t('Below its best of 5Y by up to, points'), hint: t('Also ask that the margin stands at most this many points below its best year of the last 5; off = not asked'), kind: 'optional-number', default: null, onValue: 5, min: 0, step: 1 });
  if (c.id === 'shareCountChange') out.push({ key: 'years', label: t('Window'), hint: t('The change of the share count over 1 or over 5 fiscal years'), kind: 'choice', default: '5Y', choices: ['1Y', '5Y'] });
  return out;
}

const optionsOf = (c: QualityCriterion, q: FilterParams): QualityOptions => ({
  ...(c.border === null ? {} : { border: num(q.border, c.border) }), years: yearsOf(q),
  maxDropPct: num(q.maxDropPct, REVENUE_MAX_DROP), minCagrPct: num(q.minCagrPct, REVENUE_MIN_CAGR), ...(on(q.maxMarginDrop) ? { maxMarginDrop: q.maxMarginDrop } : {}),
});

function criterionRule(c: QualityCriterion): NamedRule {
  const name = (q: FilterParams): string => (c.id === 'shareCountChange' && yearsOf(q) === 1 ? t('Share count change 1Y') : qualityName(c.id));
  return qualityRule({
    id: c.rule, label: qualityName(c.id), hint: `${qualityName(c.id)}: ${qualityWhy(c.id)}`, params: paramsOf(c),
    text: (q) => `${name(q)}${c.border === null ? '' : ` ${borderText(c.test, num(q.border, c.border), c.unit)}`}${on(q.maxMarginDrop) ? t(', at most {n} points below its best', { n: q.maxMarginDrop }) : ''}`,
  }, (f, q) => judge(c, f, optionsOf(c, q)));
}

function killRule(c: QualityCriterion): NamedRule {
  const kill = c.kill!;
  return qualityRule({
    id: kill.rule, label: t('Kill switch: {name}', { name: qualityName(c.id) }),
    hint: t('Kill switch: {name} {border} condemns the company by itself, only a proven value fires it', { name: qualityName(c.id), border: borderText(kill.test, kill.at, c.unit) }),
    params: [{ key: 'at', label: t('Fires at'), hint: t('The value from which the switch fires'), kind: 'number', default: kill.at, unit: c.unit, step: c.unit === '%' ? 1 : 0.5 }],
    text: (q) => `${qualityName(c.id)} ${borderText(kill.test, num(q.at, kill.at), c.unit)}`,
  }, (f, q) => judgeKill(c, f, num(q.at, kill.at)));
}

const flag = (key: string, label: string, hint: string, on: boolean): ParamDef => ({ key, label, hint, kind: 'boolean', default: on });
const minParam = (n: number, hint: string): ParamDef => ({ key: 'min', label: t('At least'), hint, kind: 'number', default: n, presets: [1, 2, 3], min: -3, max: 3, step: 1 });
const least = (v: number | null, min: number): Verdict => (v === null ? 'unknown' : v >= min ? 'pass' : 'fail');

/** a sector rule over switches: the kinds whose switch is on */
const listed = <K extends string>(kinds: readonly K[], q: FilterParams): K[] => kinds.filter((k) => q[k] !== false);
const kindRule = <K extends ExcludedKind | ClearSector>(id: string, label: string, hint: string, kinds: readonly K[], nameOf: (k: K) => string, of: (f: QualityFacts) => K | null | undefined): NamedRule => qualityRule({
  id, label, hint, params: kinds.map((k) => flag(k, nameOf(k), t('Counts {name}', { name: nameOf(k) }), true)),
  text: (q) => { const on = listed(kinds, q); return on.length === kinds.length ? label : `${label} (${on.map(nameOf).join(', ')})`; },
}, (f, q) => { const k = of(f); return k === undefined ? 'unknown' : k !== null && q[k] !== false ? 'pass' : 'fail'; });

export function qualityRules(): NamedRule[] {
  return [
    ...QUALITY_CRITERIA.map(criterionRule),
    ...QUALITY_CRITERIA.filter((c) => c.kill).map(killRule),
    qualityRule({
      id: 'form_1099', label: t('Form 1099 only'), hint: t('Form 1099 only: no partnerships that send a Schedule K-1; the checks also leave out REITs, BDCs and trusts, whose dividends are mostly taxed as ordinary income'),
      params: [flag('noReit', t('No REITs'), t('Also leave out REITs'), false), flag('noBdc', t('No BDCs'), t('Also leave out business development companies'), false), flag('noTrust', t('No trusts'), t('Also leave out companies organised as a trust (by the name)'), false)],
      text: (q) => { const off = [q.noReit === true ? 'REIT' : '', q.noBdc === true ? 'BDC' : '', q.noTrust === true ? t('trusts') : ''].filter(Boolean); return off.length ? t('Form 1099 only, no {list}', { list: off.join(', ') }) : t('Form 1099 only'); },
    }, (f, q) => (f.form === 'k1' || (q.noReit === true && f.isReit) || (q.noBdc === true && f.isBdc) || (q.noTrust === true && f.isTrust) ? 'fail' : 'pass')),
    kindRule('excluded_sectors', t('Risky sectors'), t('Risky sectors: biotech, airlines, metals and mining, crypto mining. Their profit hangs on one drug, a price or a coin, so Quality Core leaves them out with a !'), EXCLUDED_KINDS, excludedName, (f) => f.excludedBy),
    kindRule('clear_sectors', t('Clear sectors'), t('Clear sectors: businesses that are easy to understand and to predict: consumer staples, healthcare without biotech, industrials, utilities'), CLEAR_SECTORS, clearName, (f) => f.clearSector),
    qualityRule({ id: 'dividends_score', label: t('Dividends score'), hint: t('Dividends score: the average of the dividend criteria of Stocks, from -3 to 3, at least 4 of them judged'), params: [minParam(2, t('The lowest dividends score that passes'))], text: (q) => t('Dividends score >= {n}', { n: num(q.min, 2) }) }, (f, q) => least(f.dividendsScore, num(q.min, 2))),
    qualityRule({ id: 'score', label: t('Quality score'), hint: t('Quality score from -3 to 3: below 0 as many kill switches fired, 3 = all 6 core checks pass, 2 = five, 1 = four'), params: [minParam(2, t('The lowest quality score that passes'))], text: (q) => t('Quality score >= {n}', { n: num(q.min, 2) }) }, (f, q) => least(qualityScore(f), num(q.min, 2))),
  ];
}

/**
 * The tree with every quality rule told to keep (`keep`) the rows with no data: a rule that stands under an even number of ! counts
 * no data as a yes, under an odd number as a no, so in both places the row passes. Without `keep` the tree as it is
 */
export function keepNaTree(tree: FilterGroupNode, keep: boolean): FilterGroupNode {
  if (!keep) return tree;
  const walk = (n: FilterNode, turned: boolean): FilterNode => {
    const now = turned !== (n.negated === true);
    if (n.kind === 'group') return { ...n, children: n.children.map((c) => walk(c, now)) };
    return isQualityRule(n.predicateKey) ? { ...n, params: { ...(n.params ?? {}), na: now ? 'no' : 'yes' } } : n;
  };
  return walk(tree, false) as FilterGroupNode;
}

/// <reference lib="esnext" />
// The quality columns of Positions and of the page /quality (keys and values: app/quality-columns.ts): the score with its reasons,
// a cell a criterion, red when its kill switch fired and green at the strict border or better
import type { Position } from '../../shared/model';
import { scoreClass, scoreText } from '../../shared/criteria';
import { qualityScore, type QualityCriterion } from '../../shared/quality';
import { t } from '../app/i18n';
import { QUALITY_KEYS, Q_DIVIDENDS, Q_FORM, Q_SCORE, Q_SHARES_1Y, criterionOfKey, qualityColumn, qualityTone } from '../app/quality-columns';
import { normText, qualityFlag, qualityName, qualityWhy, scoreWhy } from '../app/quality-texts';
import type { Col } from './position-cols';

const NA = ({ why }: { why: string }) => <span className="text-muted" title={why}>{t('n/a')}</span>;
const TONE = { bad: 'loss font-semibold', strong: 'gain', '': '' } as const;

/** the lines of a criterion: why it is asked, the norm, the red flag */
export const criterionHint = (c: QualityCriterion): string => [qualityWhy(c.id), t('Norm: {norm}', { norm: normText(c) }), t('Red flag: {flag}', { flag: qualityFlag(c.id) })].join('\n');

const LABEL = (key: string): [string, string] => {
  if (key === Q_SCORE) return [t('Quality score'), t('Quality score from -3 to 3: below 0 as many kill switches fired (no free cash flow, net debt of 3 EBITDA and more, interest coverage below 4, a payout above 80% of cash, a K-1, a risky sector); 3 = all 6 core checks pass, 2 = five, 1 = four, 0 = fewer. Hover a cell for the reasons')];
  if (key === Q_DIVIDENDS) return [t('Dividends score'), t('Dividends score: the average of the dividend criteria of Stocks, from -3 to 3, at least 4 of them judged')];
  if (key === Q_FORM) return [t('Tax form'), t('Tax form: 1099, or K-1 for a partnership (by its name and a list of proven funds)')];
  const { c } = criterionOfKey(key)!;
  return [key === Q_SHARES_1Y ? t('Share count change 1Y') : qualityName(c.id), criterionHint(c)];
};

/** one cell of a quality column */
export function QualityCell({ k, p }: { k: string; p: Position }) {
  const f = p.quality;
  if (!f) return <NA why={t('no quality data: a fund, or a company the Stocks app does not have')} />;
  const text = qualityColumn(k).text(p);
  if (k === Q_SCORE) { const n = qualityScore(f); return n === null ? <NA why={scoreWhy(f)} /> : <span className={scoreClass(n)} title={scoreWhy(f)} data-quality-score={n}>{scoreText(n)}</span>; }
  if (!text) return <NA why={t('no data')} />;
  if (k === Q_DIVIDENDS) return <span className={scoreClass(f.dividendsScore)}>{scoreText(f.dividendsScore)}</span>;
  if (k === Q_FORM) return <span className={f.form === 'k1' ? TONE.bad : ''}>{text}</span>;
  const { c, o } = criterionOfKey(k)!;
  return <span className={TONE[qualityTone(c.id, f, o)]} data-quality={c.id}>{text}</span>;
}

export const qualityCols = (): Col[] => QUALITY_KEYS.map((key) => {
  const [label, hint] = LABEL(key);
  return { key, merge: 'static' as const, group: t('Our Quality'), ours: true as const, label, hint, cell: (p: Position) => <QualityCell k={key} p={p} /> };
});

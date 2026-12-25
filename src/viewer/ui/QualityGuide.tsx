/// <reference lib="esnext" />
import { QUALITY_CRITERIA, type QualityGroup } from '../../shared/quality';
import { t } from '../app/i18n';
import { QUALITY_PRESETS, QUALITY_SCREENS, presetHint } from '../app/quality-presets';
import { borderText, normText, qualityFlag, qualityGroupName, qualityName, qualityWhy } from '../app/quality-texts';
import type { Screen } from '../app/screens';
import { FormulaLine } from './FormulaLine';
import { pillClass, pillStyle } from './Pills';

const GROUPS: readonly QualityGroup[] = ['cash', 'moat', 'debt'];

// How to use and combine the quality filters (owner 2026-12-25): one line a criterion (why, the norm, the red flag), how AND, OR
// and ! join them, and the ready combinations with their formula, each applied by one press (`onApply`) to the filters of the
// place the guide stands in: the page /quality, the 🔍 panel, Positions. Built from the same table and the same screens as the
// filters, so it never tells other numbers than they use
export function QualityGuide({ onApply, active }: { onApply: (s: Screen) => void; active: readonly string[] }) {
  const presets = QUALITY_SCREENS.filter((s) => QUALITY_PRESETS.indexOf(s.id) >= 0);
  return (
    <div className="flex flex-col gap-4 pb-3 text-sm" data-quality-guide>
      <section className="flex flex-col gap-1.5">
        <h3 className="font-semibold">{t('How to combine')}</h3>
        <ul className="flex flex-col gap-1 text-xs text-slate-600 dark:text-slate-300">
          <li>{t('AND (only): every part must pass. Use it to build a core: cash AND return on capital AND low debt')}</li>
          <li>{t('OR (any): one part is enough. Use it to look for trouble: any kill switch is a reason to check a holding')}</li>
          <li>{t('! (not): turns a part around. !K-1 partnership leaves the partnerships out')}</li>
          <li>{t('N/A: a company with no number for a rule is not listed. Keep N/A on the page, or No data counts as in a rule, lists it too')}</li>
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">{t('Ready combinations')}</h3>
        <ul className="grid gap-2 lg:grid-cols-2">
          {presets.map((s) => {
            const on = active.length === 1 && active[0] === s.id;
            return (
              <li key={s.id} className="flex min-w-0 flex-col gap-1 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/40" data-guide-example={s.id}>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{t(s.name)}</span>
                  <button type="button" className={pillClass(on)} style={pillStyle(on)} aria-pressed={on} onClick={() => onApply(s)} title={t('Put this combination into the filters')} data-guide-apply={s.id}>{on ? t('Applied') : t('Apply')}</button>
                </div>
                <span className="text-xs text-slate-600 dark:text-slate-300">{presetHint(s.id)}</span>
                <FormulaLine tree={s.def.tree} />
              </li>
            );
          })}
        </ul>
      </section>
      <section className="grid gap-4 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <div key={g} className="flex min-w-0 flex-col gap-2">
            <h3 className="font-semibold">{qualityGroupName(g)}</h3>
            <dl className="flex flex-col gap-2 text-xs">
              {QUALITY_CRITERIA.filter((c) => c.group === g).map((c) => (
                <div key={c.id} data-guide-criterion={c.id}>
                  <dt className="font-medium">{qualityName(c.id)} <span className="gain num">{normText(c)}</span></dt>
                  <dd className="text-slate-600 dark:text-slate-300">{qualityWhy(c.id)}. <span className="loss">{c.kill ? t('Kill switch: {border}', { border: borderText(c.kill.test, c.kill.at, c.unit) }) : t('Red flag: {flag}', { flag: qualityFlag(c.id) })}</span></dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </section>
      <p className="text-xs text-muted">{t('The score also counts a K-1 and a risky sector (biotech, airlines, metals and mining, crypto mining) as fired switches. It is a filter for research, not advice to buy or sell')}</p>
    </div>
  );
}

import { t } from '../app/i18n';
import { canJoin } from '../../shared/filter-combine';
import type { SharedScreen } from '../app/screen-share';
import { allScreens, defOf, pillGroups, screenLabel, type OwnScreen, type Screen, type ScreenDef } from '../app/screens';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

// The quick buttons on top of the Screens panel (plan composable-screener, step 2): one pill per screen. A press selects it, a
// second press takes it out again; two or more selected run together (owner 2026-12-16), joined by the AND | OR switch in the panel head (ScreensPanel). A screen too deep to sit under the joined root is off while another one is selected
export function ScreenPills({ screens, shared = null, drafts, picked, onToggle }: { screens: readonly OwnScreen[]; shared?: SharedScreen | null; drafts: Record<string, ScreenDef>; picked: readonly string[]; onToggle: (s: Screen) => void }) {
  return (
    <div className="pb-2" role="group" aria-label={t('Screens')} data-pills-row>
      {pillGroups(allScreens(screens, shared)).map((g) => (
        <div key={g.group} className={`flex flex-wrap items-center ${PILL_GAP} pb-1`} data-pill-group={g.group}>
          {g.group === 'ready' ? null : <span className="mr-1 text-xs text-slate-400 dark:text-slate-500">{t(g.label)}</span>}
          {g.screens.map((s) => {
            const on = picked.indexOf(s.id) >= 0;
            const name = screenLabel(s);
            const off = !on && picked.length > 0 && !canJoin(defOf(s, drafts).tree);
            return (
              <button key={s.id} type="button" aria-pressed={on} aria-disabled={off ? true : undefined} data-pill={s.id}
                title={off ? t('At most 3 levels of groups') : t('{name}: a press selects the screen, a second press takes it out; two or more selected run together', { name })}
                className={`${pillClass(on)}${off ? ' cursor-not-allowed opacity-50' : ''}`} style={pillStyle(on)} onClick={() => { if (!off) onToggle(s); }}>{name}</button>
            );
          })}
        </div>
      ))}
    </div>
  );
}

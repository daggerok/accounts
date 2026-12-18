import { t } from '../app/i18n';
import { canJoin } from '../../shared/filter-combine';
import type { SharedScreen } from '../app/screen-share';
import { allScreens, defOf, screenLabel, type OwnScreen, type Screen, type ScreenDef, type ScreenOp } from '../app/screens';
import { CombinatorSwitch } from './CombinatorSwitch';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

// The quick buttons on top of the Screens panel (plan composable-screener, step 2): one pill per screen. A press selects it, a
// second press takes it out again; two or more selected run together (owner 2026-12-16), joined by the ALL | ANY switch that
// appears right after the pills. A screen too deep to sit under the joined root is off while another one is selected
export function ScreenPills({ screens, shared = null, drafts, picked, op, onToggle, onOp }: { screens: readonly OwnScreen[]; shared?: SharedScreen | null; drafts: Record<string, ScreenDef>; picked: readonly string[]; op: ScreenOp; onToggle: (s: Screen) => void; onOp: (op: ScreenOp) => void }) {
  return (
    <div className={`flex flex-wrap items-center ${PILL_GAP} pb-2`} role="group" aria-label={t('Screens')} data-pills-row>
      {allScreens(screens, shared).map((s) => {
        const on = picked.indexOf(s.id) >= 0;
        const name = screenLabel(s);
        const off = !on && picked.length > 0 && !canJoin(defOf(s, drafts).tree);
        return (
          <button key={s.id} type="button" aria-pressed={on} aria-disabled={off ? true : undefined} data-pill={s.id}
            title={off ? t('At most 3 levels of groups') : t('{name}: a press selects the screen, a second press takes it out; two or more selected run together', { name })}
            className={`${pillClass(on)}${off ? ' cursor-not-allowed opacity-50' : ''}`} style={pillStyle(on)} onClick={() => { if (!off) onToggle(s); }}>{name}</button>
        );
      })}
      <CombinatorSwitch value={op} onChange={onOp} off={picked.length < 2} offHint={t('Select two or more screens to join them')} hint={t('Screens run together: AND keeps what every selected screen shows, OR what at least one shows. Sort: the first selected; columns: all of them, in the order of selection')} />
    </div>
  );
}

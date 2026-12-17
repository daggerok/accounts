import { t } from '../app/i18n';
import type { SharedScreen } from '../app/screen-share';
import { allScreens, screenLabel, type OwnScreen, type Screen } from '../app/screens';
import { PILL_GAP, pillClass, pillStyle } from './Pills';

// The quick buttons on top of the Screens panel (plan composable-screener, step 2): one pill per screen, a press applies it,
// a press on the applied one clears it
export function ScreenPills({ screens, shared = null, appliedId, onApply, onClear }: { screens: readonly OwnScreen[]; shared?: SharedScreen | null; appliedId: string | null; onApply: (s: Screen) => void; onClear: () => void }) {
  return (
    <div className={`flex flex-wrap ${PILL_GAP} pb-2`} role="group" aria-label={t('Screens')} data-pills-row>
      {allScreens(screens, shared).map((s) => {
        const on = s.id === appliedId;
        const name = screenLabel(s);
        return (
          <button key={s.id} type="button" aria-pressed={on} data-pill={s.id} title={t('{name}: one press applies the screen, a second press clears it', { name })}
            className={pillClass(on)} style={pillStyle(on)} onClick={() => (on ? onClear() : onApply(s))}>{name}</button>
        );
      })}
    </div>
  );
}

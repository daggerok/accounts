/// <reference lib="esnext" />
import type { ThemeMode } from '../../shared/theme';
import { GUTTER_SIDES, gutterSides, saveSides, toggleSide, type GutterSide } from '../app/gutter-sides';
import { t } from '../app/i18n';
import { LangButton, ThemeButton, WatchButton } from './IconButtons';
import { PILL_GAP, pillClass, pillStyle } from './Pills';
import { SettingRow } from './SettingRow';
import { useStore } from './useStore';

// The navbar's switches once more in ⚙️ Settings (owner 2026-11-25: "light/dark theme, i18n, eye also must be located
// in settings"): the very buttons of the navbar (ui/IconButtons.tsx), each with a line that says what it does. The
// navbar buttons stay where they are

/**
 * The theme and the language on one line: the theme button says its mode by its icon (the system mode carries an "A"),
 * so it has no words beside it (owner 2026-11-25: the text "Light, dark, or the same as your system" "is not needed");
 * `theme` comes from App's useTheme, the one owner of the theme
 */
export function ThemeLanguageSetting({ theme }: { theme: { mode: ThemeMode; systemDark: boolean; cycle: () => void } }) {
  return <SettingRow control={<><ThemeButton theme={theme} /><LangButton /></>}>{t('The language of the app')}</SettingRow>;
}

export function WatchSetting({ userscript }: { userscript: string | null }) {
  return (
    <SettingRow control={<WatchButton userscript={userscript} />}>
      {userscript ? t('Watch: opens Fidelity on Positions and keeps the numbers here live (read only)') : t('Needs the script: install it under Get started.')}
    </SettingRow>
  );
}

/** the gutters that carry the tables' scrollbars (app/gutter-sides.ts): a chip a side, any number on, none = no bars */
export function ScrollbarsSetting() {
  const sides = useStore(gutterSides);
  const name: Record<GutterSide, string> = { right: t('Right'), bottom: t('Below'), left: t('Left'), top: t('Above') };
  return (
    <SettingRow control={
      <div role="group" aria-label={t('Scrollbars')} className={`flex flex-none items-center ${PILL_GAP}`} data-scrollbar-sides={sides.join(',')}>
        {GUTTER_SIDES.map((s) => {
          const on = sides.indexOf(s) >= 0;
          return <button key={s} type="button" aria-pressed={on} className={pillClass(on)} style={pillStyle(on)} onClick={() => saveSides(toggleSide(sides, s))}>{name[s]}</button>;
        })}
      </div>
    }>{t('Scrollbars of the tables, in the margins around the card; none: scroll with the wheel or a finger')}</SettingRow>
  );
}

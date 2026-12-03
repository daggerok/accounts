/// <reference lib="esnext" />
import type { ThemeMode } from '../../shared/theme';
import { GUTTER_SIDES, gutterSides, saveSides, toggleSide, type GutterSide } from '../app/gutter-sides';
import { t } from '../app/i18n';
import { SHOWN_SECONDS, saveShown, scrollShown } from '../app/scroll-shown';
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

/**
 * The gutters that carry the scrollbars of the page and the tables (app/gutter-sides.ts): a chip a side, any number on,
 * none = no bars; right after them on the same line the seconds they stay after a scroll, one chosen
 * (app/scroll-shown.ts; owner 2026-12-03: "right after a [the sides] in the same line")
 */
export function ScrollbarsSetting() {
  const sides = useStore(gutterSides);
  const seconds = useStore(scrollShown);
  const name: Record<GutterSide, string> = { right: t('Right'), bottom: t('Below'), left: t('Left'), top: t('Above') };
  return (
    <SettingRow control={
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1">
        <div role="group" aria-label={t('Scrollbars')} className={`flex flex-none items-center ${PILL_GAP}`} data-scrollbar-sides={sides.join(',')}>
          {GUTTER_SIDES.map((s) => {
            const on = sides.indexOf(s) >= 0;
            return <button key={s} type="button" aria-pressed={on} className={pillClass(on)} style={pillStyle(on)} onClick={() => saveSides(toggleSide(sides, s))}>{name[s]}</button>;
          })}
        </div>
        <div role="radiogroup" aria-label={t('Seconds the scrollbars stay after a scroll')} className={`flex flex-none items-center ${PILL_GAP}`} data-scrollbar-seconds={seconds}>
          {SHOWN_SECONDS.map((n) => {
            const on = n === seconds;
            return <button key={n} type="button" role="radio" aria-checked={on} className={pillClass(on)} style={pillStyle(on)} onClick={() => saveShown(n)}>{t('{n} s', { n })}</button>;
          })}
        </div>
      </div>
    }>{t('Scrollbars of the page and the tables, in the margins around the cards, and the seconds they stay after a scroll; no side: scroll with the wheel or a finger')}</SettingRow>
  );
}

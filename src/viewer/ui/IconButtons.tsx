/// <reference lib="esnext" />
import { themeIcon, themeTitle, type ThemeMode } from '../../shared/theme';
import { Eyes, Zzz } from './Eyes';
import { awaiting, notifyOn, panelOpen, runState, setNotify, setPanelOpen, setWatch, watching } from '../app/data';
import { LANG_FLAGS, lang, setLang, t } from '../app/i18n';
import { mergeOn, toggleMerge } from '../app/merge';
import { prefs, setPrefs } from '../app/prefs';
import { clockTime } from '../app/format';
import { MergeIcon, SearchIcon } from './icons';
import { usePrefs, useStore } from './useStore';

// The icon switches: one round button whose icon is its state, a click moves to the next one (owner 2026-11-25, about
// the two-sided 🔕 🔔 slider in ⚙️: "I want to have a toggle which changing icon, like light/dark/auto theme"). The
// navbar and ⚙️ Settings draw the same components, so both always show the same state (rules/reusable-components.md).
// The words of each button are its title and its accessible name: an emoji alone says nothing to a reader

/** the theme: light -> dark -> system, the icon of shared/theme themeIcon (system carries an "A") */
export function ThemeButton({ theme }: { theme: { mode: ThemeMode; systemDark: boolean; cycle: () => void } }) {
  const icon = themeIcon(theme.mode, theme.systemDark);
  // shared/theme stays free of the app's words: its English title is the key of the Russian line
  const text = t(themeTitle(theme.mode, theme.systemDark));
  return (
    <button type="button" onClick={theme.cycle} title={text} aria-label={text} data-theme-button={theme.mode} className="tb sun">
      <span className="relative inline-flex">{icon.icon}{icon.auto && <span data-auto className="absolute -right-1.5 -top-1 text-[8px] font-bold leading-none">A</span>}</span>
    </button>
  );
}

/** the language: the flag of the one in use, a click takes the other */
export function LangButton() {
  const language = useStore(lang);
  const text = t('Language: English (click for Russian)');
  return (
    <button type="button" className="tb" aria-label={text} title={text} data-lang-button={language} onClick={() => void setLang(language === 'en' ? 'ru' : 'en')}>
      <span aria-hidden="true" className="text-base leading-none">{LANG_FLAGS[language]}</span>
    </button>
  );
}

/**
 * 👀 watch the data (owner 2026-11-23), instead of a one-off ⬇; watching shows only as the green dot, the button itself
 * looks the same on and off (owner 2026-11-24). It needs the script, which reads Fidelity
 */
export function WatchButton({ userscript }: { userscript: string | null }) {
  const watch = useStore(watching);
  const waiting = useStore(awaiting);
  const run = useStore(runState);
  const language = useStore(lang);
  const text = !userscript ? t('Install the script first (🚀 Get started)') : watch
    ? t('Watching Fidelity: Positions refresh every 10 minutes and the numbers here follow (last read {at}). Click to stop', { at: run?.at ? clockTime(run.at, language) : '—' })
    : t('Watch: opens Fidelity on Positions and keeps the numbers here live (read only)');
  return (
    // watching between reads the eyes sleep under a Zzz (the blue dot before); while the reload's fresh read is on its way
    // they wake, blink and look left and right ("hide blue dot when our eyes are working"); not watching: open, at rest
    <button type="button" className="tb" data-watch={watch ? 'on' : 'off'} data-awaiting={waiting ? 'on' : undefined} aria-busy={waiting || undefined} disabled={!userscript} title={waiting ? `${t('Waiting for the fresh read of the Fidelity tab')}\n${text}` : text} aria-label={text} aria-pressed={watch} onClick={() => setWatch(!watch)}>
      <span className="relative inline-flex"><Eyes mode={waiting ? 'moving' : watch ? 'sleeping' : 'open'} />{watch && !waiting && <Zzz />}</span>
    </button>
  );
}

/** 🔔 notifications of the script: the bell while on, the crossed bell while off, like 🔔 on the Fidelity panel */
/** the script's panel on Fidelity and mykplan: open or minimized to its round icon, one switch for every tab */
export function PanelButton({ userscript }: { userscript: string | null }) {
  const on = useStore(panelOpen);
  const text = !userscript ? t('Install the script first (🚀 Get started)') : on ? t('The script panel on the sites opens. Click to keep it minimized') : t('The script panel on the sites stays minimized. Click to open it');
  return (
    <button type="button" className="tb" data-panel={on ? 'open' : 'min'} disabled={!userscript} title={text} aria-label={text} aria-pressed={on} onClick={() => setPanelOpen(!on)}>
      <span aria-hidden="true">{on ? '🗔' : '🗕'}</span>
    </button>
  );
}

export function NotifyButton({ userscript }: { userscript: string | null }) {
  const on = useStore(notifyOn);
  const text = !userscript ? t('Install the script first (🚀 Get started)') : on ? t('Notifications on. Click to switch them off') : t('Notifications off. Click to switch them on');
  return (
    <button type="button" className="tb" data-notify={on ? 'on' : 'off'} disabled={!userscript} title={text} aria-label={text} aria-pressed={on} onClick={() => setNotify(!on)}>
      <span aria-hidden="true">{on ? '🔔' : '🔕'}</span>
    </button>
  );
}

/**
 * Merge right after the word Positions (owner 2026-11-25: "near [Positions tab] we need to add a logo/ icon for merge";
 * 2026-11-27 before the word, 2026-12-14: "move merge button from before Positions to after Positions", 🔍 Screens took
 * its old place, app/tab-order.ts): the Positions of several accounts as one line per ticker
 * (app/merge.ts). Always there, so the tabs panel never moves; off and dimmed while one account is shown; dimmed on
 * another tab, where a click opens Positions merged
 */
// `here`: Positions is the page drawn (the page of the tree or its reference copy); `open`: opens it where the tabs are
export function MergeButton({ accounts, here, open, className = '', style }: { accounts: number; here: boolean; open: () => void; className?: string; style?: React.CSSProperties }) {
  const pr = usePrefs('merge');
  useStore(lang);
  const several = accounts > 1;
  const on = mergeOn(pr.merge, accounts);
  // it belongs to the Positions tab (owner 2026-11-27): on another tab it looks off, dimmed and never lit, yet a click
  // there opens Positions merged
  const text = !several ? t('Merge positions: choose more than one account first') : !here ? t('Open Positions merged: one line per ticker over the shown accounts') : on
    ? t('Merged: one line per ticker over the shown accounts. Click to show each account apart')
    : t('Merge positions: one line per ticker over the shown accounts');
  return (
    <button type="button" className={`tb ${className} ${on && here ? 'accent' : ''} ${several && !here ? 'opacity-40' : ''}`} style={style} data-merge={on ? 'on' : 'off'} data-merge-here={here ? 'yes' : 'no'} disabled={!several} title={text} aria-label={text} aria-pressed={on && here} onClick={() => { setPrefs({ merge: toggleMerge({ merge: prefs.get().merge, tab: here ? 'positions' : '' }).merge }); if (!here) open(); }}>
      <MergeIcon />
    </button>
  );
}

/**
 * 🔍 Screens (owner 2026-12-14): between Summary and Positions, it slides the Screens panel down and up again
 * (ui/ScreensPanel.tsx), the home of the preconfigured filters and screeners to come
 */
export function ScreensButton({ open, onToggle, className = '', style }: { open: boolean; onToggle: () => void; className?: string; style?: React.CSSProperties }) {
  useStore(lang);
  const text = open ? t('Hide screens') : t('Screens: filters and screeners');
  return (
    <button type="button" className={`tb ${className} ${open ? 'on' : ''}`} style={style} title={text} aria-label={text} aria-expanded={open} aria-controls={SCREENS_PANEL} data-panel-button="screens" onClick={onToggle}>
      <SearchIcon />
    </button>
  );
}

/** the id of the Screens panel, named by its button's aria-controls */
export const SCREENS_PANEL = 'screens-wrap';

/** 📖 the Guide (ui/Guide.tsx): how the app works and the column reference, pattern in-app-guide */
export function GuideButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  useStore(lang);
  const text = t('Guide and column reference');
  return (
    <button type="button" onClick={onOpen} title={text} aria-label={text} aria-haspopup="dialog" aria-expanded={open} className={`tb ${open ? 'on' : ''}`} data-guide-button>
      <span aria-hidden="true">📖</span>
    </button>
  );
}

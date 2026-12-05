import { useEffect, useState } from 'react';
import { t } from '../app/i18n';
import { resetView } from '../app/prefs';
import { fullReset } from '../app/reset';
import { readSections, saveSection, sectionOpen } from '../app/sections';
import type { ThemeMode } from '../../shared/theme';
import { GetStarted } from './GetStarted';
import { ScrollbarsSetting, ThemeLanguageSetting, WatchSetting } from './LookSettings';
import { NoticesMapSetting, NotifySetting, PanelSetting } from './NotifySetting';
import { PalettePicker } from './PalettePicker';
import { Section } from './Section';
import { SettingsTransfer } from './SettingsTransfer';
import { TaxSettings } from './TaxSettings';
import { LoginForm } from './Logins';
import { openFidelity, openMykplan } from '../app/data';
import { loginConfirmed, logins } from '../app/logins';
import { useStore } from './useStore';

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

// ⚙️ Settings (slide down under the navbar): Get started on top, the core setup with Google Sheets and the data in it
// (owner 2026-11-23), its header slides it open and shut; the two resets live in the panel's header (SettingsResets)
// `onNavigate`: a link of the panel opens another page (the site map), the panel closes
export function SettingsPanel({ userscript, done, fresh, expand, theme, onNavigate }: { userscript: string | null; done: boolean; fresh: boolean; expand: number; theme: { mode: ThemeMode; systemDark: boolean; cycle: () => void }; onNavigate?: () => void }) {
  // Get started on top: expanded while something needs setup, squashed once done; its header toggles it (owner 2026-11-23)
  // folded or not is the owner's choice, kept in this browser (app/sections.ts). Untouched, Get started is open only
  // in a browser with nothing set up yet (`fresh`) and folds once all is done; 🚀 opens it for this visit
  const [choices, setChoices] = useState(() => readSections(storage()));
  const [setupOpen, setSetupOpen] = useState(() => sectionOpen(choices, 'get-started', fresh));
  useEffect(() => { if (done && !('get-started' in choices)) setSetupOpen(false); }, [done]);
  useEffect(() => { if (expand) setSetupOpen(true); }, [expand]);
  const [prefsOpen, setPrefsOpen] = useState(() => sectionOpen(choices, 'preferences', true));
  const [fidelityOpen, setFidelityOpen] = useState(() => sectionOpen(choices, 'fidelity', false));
  const [adpOpen, setAdpOpen] = useState(() => sectionOpen(choices, 'adp', false));
  const [taxesOpen, setTaxesOpen] = useState(() => sectionOpen(choices, 'taxes', false));
  const l = useStore(logins);
  // a site with no saved login opens its section (not kept as a choice); each Save that the script confirms folds it and
  // keeps it folded, a Save of the same login again too (owner 2026-11-30: "after clicked save if success - collapse that
  // menu ... and if password hasnt been set expand", then "wasnt collapsed after I entered")
  useEffect(() => {
    if (l.fidelity?.saved === false) setFidelityOpen(true);
    if (l.adp?.saved === false) setAdpOpen(true);
  }, [l]);
  const confirmed = useStore(loginConfirmed);
  useEffect(() => {
    if (confirmed?.site === 'fidelity') fold('fidelity', false, setFidelityOpen);
    if (confirmed?.site === 'adp') fold('adp', false, setAdpOpen);
  }, [confirmed]);
  const loginNote = (saved: boolean | undefined) => (saved === undefined ? undefined : saved ? t('login saved') : t('no saved login'));
  const fold = (id: string, open: boolean, set: (v: boolean) => void) => { set(open); setChoices(saveSection(storage(), id, open)); };

  return (
    <div className="flex flex-col gap-6 text-sm">
    <Section id="get-started" title={`🚀 ${t('Get started')}`} note={done ? t('all set') : t('needs setup')} open={setupOpen} onToggle={() => fold('get-started', !setupOpen, setSetupOpen)}>
      <GetStarted userscript={userscript} all={done} />
    </Section>
    {/* one section for everything a person sets to taste (owner 2026-11-25: "all these must be merged in 1 section called
        User preferences"): the theme and the language, the color palette of the whole app (owner 2026-11-24, like gex's
        Settings -> Color palette), 👀 and 🔔; the switches are the navbar's own buttons (ui/IconButtons.tsx) */}
    <Section id="preferences" title={`🎛️ ${t('User preferences')}`} open={prefsOpen} onToggle={() => fold('preferences', !prefsOpen, setPrefsOpen)}>
      <div className="flex flex-col gap-4">
        <ThemeLanguageSetting theme={theme} />
        <PalettePicker />
        <ScrollbarsSetting />
        <WatchSetting userscript={userscript} />
        <NotifySetting userscript={userscript} />
        <NoticesMapSetting />
        <PanelSetting userscript={userscript} />
      </div>
    </Section>
    {/* one section a source (owner 2026-11-30: "section Fidelity and section ADP"): what belongs to that site, its saved
        login first; everything is set up here, nothing on the sites */}
    <Section id="fidelity" title="Fidelity" note={loginNote(l.fidelity?.saved)} open={fidelityOpen} onToggle={() => fold('fidelity', !fidelityOpen, setFidelityOpen)}>
      <LoginForm site="fidelity" userscript={userscript} open={openFidelity} openLabel={t('Open Fidelity')} />
    </Section>
    <Section id="adp" title={t('ADP 401k')} note={loginNote(l.adp?.saved)} open={adpOpen} onToggle={() => fold('adp', !adpOpen, setAdpOpen)}>
      <LoginForm site="adp" userscript={userscript} open={openMykplan} openLabel={t('Open mykplan')} />
    </Section>
    {/* the household the Fidelity Taxes page counts for (owner 2026-12-03): wages, pre-tax money, dependents, deduction */}
    <Section id="taxes" title={t('Taxes')} note={t('Married filing jointly, New Jersey')} open={taxesOpen} onToggle={() => fold('taxes', !taxesOpen, setTaxesOpen)}>
      <TaxSettings />
    </Section>
    {/* the site map as a row of its own (owner 2026-12-03: "requirement for site map and having previous pages versions
        backup in this sitemap should remain"): every page, and the pages of before the tree kept to compare */}
    <a href="#sitemap" onClick={onNavigate} data-settings-sitemap
      className="flex items-baseline justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/60">
      <span className="font-medium text-slate-700 dark:text-slate-200">🗺️ {t('Site map')}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400">{t('Every page, and the pages as they were before the new navigation')}</span>
    </a>
    </div>
  );
}

// everything in the header of ⚙️ Settings after its title: Export and Import, then the resets
export function SettingsTools() {
  return <><SettingsTransfer /><SettingsResets /></>;
}

// One reset button right after Export and Import in the panel's header (owner 2026-11-27: "single button with word
// checkbox and word inside: Reset (checkbox) Full", "initial border is Orange as Reset text, if checkbox for Full
// selected - use red border"). It is drawn as one button of the header's size; inside, the word Reset does the reset
// and the box with the word Full says how far it goes (a real checkbox cannot live inside a real button, so the frame
// is a group). Not ticked: the view only, the setup stays (resetView). Ticked: everything this app keeps in this
// browser (fullReset), so the full one still takes two clicks
export function SettingsResets() {
  const [full, setFull] = useState(false);
  return (
    <div role="group" aria-label={t('Reset')} data-resets data-reset-kind={full ? 'full' : 'view'}
      className={`flex min-h-[1.875rem] items-stretch overflow-hidden rounded-lg border text-xs font-medium transition-colors ${full ? 'border-rose-400 dark:border-rose-500/70' : 'border-amber-400 dark:border-amber-500/70'}`}>
      <button type="button" data-reset={full ? 'full' : 'view'} onClick={() => (full ? void fullReset() : resetView())}
        className={`pl-2.5 pr-1.5 transition-colors ${full ? 'text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10' : 'text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-400/10'}`}
        title={full
          ? t('Everything this app keeps in this browser: the Google setup, the cached data and the view; the script forgets its data and Google token')
          : t('Selected account, tab, sort, columns, theme, palette and language back to their defaults; the setup stays')}>{t('Reset')}</button>
      <label className="flex cursor-pointer items-center gap-1.5 pl-1.5 pr-2.5 text-rose-700 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-400/10"
        title={t('Ticked: Reset also forgets the Google setup and the cached data')}>
        {/* the box is red as the word (owner: "checkbox with Full can be both in red color"): the real checkbox is kept
            for the keyboard and the reader, the drawn box follows it */}
        <input type="checkbox" className="peer sr-only" checked={full} onChange={(e) => setFull(e.target.checked)} data-full-reset-switch />
        <span aria-hidden="true" className="grid h-3.5 w-3.5 place-items-center rounded-[3px] border border-rose-500 text-[10px] leading-none text-transparent peer-checked:bg-rose-600 peer-checked:text-white peer-keys-focus:outline peer-keys-focus:outline-2 peer-keys-focus:outline-offset-1 peer-keys-focus:outline-rose-400 dark:border-rose-400 dark:peer-checked:bg-rose-500">✓</span>
        {t('Full')}
      </label>
    </div>
  );
}

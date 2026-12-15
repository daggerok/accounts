import { useEffect, useState } from 'react';
import { t } from '../app/i18n';
import { readSections, saveSection, sectionOpen } from '../app/sections';
import type { ThemeMode } from '../../shared/theme';
import { GetStarted } from './GetStarted';
import { ScrollbarsSetting, ThemeLanguageSetting, WatchSetting } from './LookSettings';
import { NoticesMapSetting, NotifySetting, PanelSetting, SweepNoticeSetting, AccountTotalSetting, GrandTotalSetting, TrCheckSetting } from './NotifySetting';
import { PalettePicker } from './PalettePicker';
import { Section } from './Section';
import { SettingsResets } from './SettingsResets';
import { SettingsTransfer } from './SettingsTransfer';
import { TaxSettings } from './TaxSettings';
import { TextSizeSetting } from './TextSizeSetting';
import { LoginForm } from './Logins';
import { openFidelity, openMykplan } from '../app/data';
import { loginConfirmed, logins } from '../app/logins';
import { useStore } from './useStore';
import { ActionAudit } from './ActionAudit';
import type { ScopeNode } from '../app/scope-tree';

const storage = (): Storage | undefined => { try { return globalThis.localStorage; } catch { return undefined; } };

// ⚙️ Settings (slide down under the navbar): Get started on top, the core setup with Google Sheets and the data in it
// (owner 2026-11-23), its header slides it open and shut; the two resets live in the panel's header (SettingsResets)
export function SettingsPanel({ userscript, done, fresh, expand, theme, scope }: { userscript: string | null; done: boolean; fresh: boolean; expand: number; theme: { mode: ThemeMode; systemDark: boolean; cycle: () => void }; scope: { tree: ScopeNode | null; ticked: readonly string[] } }) {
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
  const [auditOpen, setAuditOpen] = useState(() => sectionOpen(choices, 'audit', false));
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
        <TextSizeSetting />
        <ScrollbarsSetting />
        <WatchSetting userscript={userscript} />
        <NotifySetting userscript={userscript} />
        <SweepNoticeSetting />
        <AccountTotalSetting />
        <GrandTotalSetting />
        <TrCheckSetting />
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
    {/* the audit of the script's actions, below everything else (owner 2026-12-07: "in the settings in expanded view below
        everything else so we could do investigation"): what each action did last, for the boxes ticked in the navbar */}
    <Section id="audit" title={`🧾 ${t('Script audit')}`} note={t('the last result of each action')} open={auditOpen} onToggle={() => fold('audit', !auditOpen, setAuditOpen)}>
      <ActionAudit tree={scope.tree} ticked={scope.ticked} open={auditOpen} />
    </Section>
    </div>
  );
}

// everything in the header of ⚙️ Settings after its title: Export and Import, then the resets
export function SettingsTools() {
  return <><SettingsTransfer /><SettingsResets /></>;
}

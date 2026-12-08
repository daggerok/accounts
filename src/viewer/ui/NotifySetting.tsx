/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { CORNER_ARROW, NOTICE_CORNERS } from '../app/notice-corner';
import { openNotices } from '../app/notices-page';
import { prefs, setPrefs } from '../app/prefs';
import { NotifyButton, PanelButton } from './IconButtons';
import { Pills } from './Pills';
import { SettingRow } from './SettingRow';
import { Toggle } from './Toggle';
import { useStore } from './useStore';

// 🔔 Notifications in ⚙️ (owner 2026-11-25: off by default, "user can change"): the same switch as 🔔 on the Fidelity
// panel, kept in the script's storage; needs the script, which sends them. One button whose icon is the state
// (ui/IconButtons.tsx NotifyButton)
// the script's panel on Fidelity and mykplan, open or minimized (owner 2026-11-30: "move this into viewer settings")
export function PanelSetting({ userscript }: { userscript: string | null }) {
  return (
    <SettingRow control={<PanelButton userscript={userscript} />}>
      {userscript ? t('Open the script panel on Fidelity and mykplan (else it stays a round icon)') : t('Needs the script: install it under Get started.')}
    </SettingRow>
  );
}

// and on the same line the corner the popups appear in (owner 2026-12-03: "continue on the same line position option"):
// ↗ top right (the default), ↘ bottom right, ↖ top left, ↙ bottom left (app/notice-corner.ts); the app's own popups
// (Sheets updated, errors) follow it too, so it works without the script
export function NotifySetting({ userscript }: { userscript: string | null }) {
  const at = useStore(prefs).noticesAt;
  const corner = <span title={t('Where the popups appear')}><Pills items={NOTICE_CORNERS} value={at} label={t('Where the popups appear')} labelOf={(c) => CORNER_ARROW[c]} onChange={(c) => setPrefs({ noticesAt: c })} /></span>;
  return (
    <SettingRow control={<><NotifyButton userscript={userscript} />{corner}</>}>
      {userscript ? t('Enable Tampermonkey script notifications') : t('Needs the script: install it under Get started.')}
    </SettingRow>
  );
}

// the notifications map (owner 2026-12-05, ui/NoticesMap.tsx), right under the 🔔 switch: the last notice of each kind,
// kept even while the popups are off; also at the address #notices
export function NoticesMapSetting() {
  return (
    <SettingRow control={<button type="button" className="btn sm" onClick={openNotices} data-open-notices>{t('Notifications map')}</button>}>
      {t('The last notification of each kind, kept even while the popups are off')}
    </SettingRow>
  );
}

// the take profit notice of the Sweeps (owner 2026-12-07, plan swing-low-screener; app/sweep-notice.ts): off by default;
// on, a held position whose last week or month closed back below a swept high, or a month below its all-time high, pops
// up once for that symbol, chip and candle. A notice of the viewer itself: it needs no script
export function SweepNoticeSetting() {
  const on = useStore(prefs).sweepNotices;
  return (
    <SettingRow control={<Toggle value={on ? 'on' : 'off'} label={t('Take profit notifications')} a={{ value: 'off', text: '🔕', title: t('Switch the take profit notifications off') }} b={{ value: 'on', text: '🔔', title: t('Switch the take profit notifications on') }} onChange={(v) => setPrefs({ sweepNotices: v === 'on' })} />}>
      {t('Tell me when a held position closes back below a swept week, month or all-time high')}
    </SettingRow>
  );
}

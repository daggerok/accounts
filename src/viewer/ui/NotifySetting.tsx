/// <reference lib="esnext" />
import { t } from '../app/i18n';
import { CORNER_ARROW, NOTICE_CORNERS } from '../app/notice-corner';
import { openNotices } from '../app/notices-page';
import { setPrefs } from '../app/prefs';
import { NotifyButton, PanelButton } from './IconButtons';
import { Pills } from './Pills';
import { SettingRow } from './SettingRow';
import { Toggle } from './Toggle';
import { usePref } from './useStore';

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
  const at = usePref('noticesAt');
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
  const on = usePref('sweepNotices');
  return (
    <SettingRow control={<Toggle value={on ? 'on' : 'off'} label={t('Take profit notifications')} a={{ value: 'off', text: '🔕', title: t('Switch the take profit notifications off') }} b={{ value: 'on', text: '🔔', title: t('Switch the take profit notifications on') }} onChange={(v) => setPrefs({ sweepNotices: v === 'on' })} />}>
      {t('Tell me when a held position closes back below a swept week, month or all-time high')}
    </SettingRow>
  );
}

// the TR check card of Summary (owner 2026-12-15; app/tr-check.ts showTrCheck): off by default, a developer-style sanity check
export function TrCheckSetting() {
  const on = usePref('trCheck');
  return (
    <SettingRow control={<Toggle value={on ? 'on' : 'off'} label={t('Show TR check')} a={{ value: 'off', text: '🙈', title: t('Hide the TR check card on Summary') }} b={{ value: 'on', text: '🔎', title: t('Show the TR check card on Summary') }} onChange={(v) => setPrefs({ trCheck: v === 'on' })} />}>
      {t('Summary: the TR check card, which compares the dollars of your tickers with the result of each account by Fidelity; off (default): hidden, turn it on to look for numbers that do not add up')}
    </SettingRow>
  );
}

// where Positions shows the total of each account (owner 2026-12-15; app/account-total.ts): off by default, the total sits
// in the account's header row on the right of its name; on, it is the "Account total" row under the account's lines
export function AccountTotalSetting() {
  const on = usePref('totalAtBottom');
  return (
    <SettingRow control={<Toggle value={on ? 'on' : 'off'} label={t('Account total at the bottom of each account')} a={{ value: 'off', text: '⤒', title: t('Account total in the header row of each account') }} b={{ value: 'on', text: '⤓', title: t('Account total at the bottom of each account') }} onChange={(v) => setPrefs({ totalAtBottom: v === 'on' })} />}>
      {t('Positions: the total of each account at the bottom of its lines; off (default): in the account\'s header row, on the right of its name')}
    </SettingRow>
  );
}

// where the grand total over several accounts sits in Positions (app/account-total.ts): the bottom by default, or the top
// under the column header; it shows only with more than one account
export function GrandTotalSetting() {
  const top = usePref('grandTotal') === 'top';
  return (
    <SettingRow control={<Toggle value={top ? 'top' : 'bottom'} label={t('Grand total position')} a={{ value: 'bottom', text: '⤓', title: t('Grand total at the bottom of the table') }} b={{ value: 'top', text: '⤒', title: t('Grand total at the top of the table') }} onChange={(v) => setPrefs({ grandTotal: v })} />}>
      {t('Positions: the grand total over several accounts at the bottom (default) or at the top, under the column header')}
    </SettingRow>
  );
}

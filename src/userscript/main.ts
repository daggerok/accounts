/// <reference lib="esnext" />
// One bundle, one role per page picked by the address (role.ts, the switch at the bottom): the Fidelity portfolio pages
// (portfolio.ts), the sign-in pages of Fidelity and the ADP 401k (login.ts), the viewer (viewer-bridge.ts), mykplan and
// ADP's timed-out and maintenance pages (mykplan.ts), ADP Workforce (workforce.ts); what they share is in common.ts.
// READ ONLY on Fidelity and ADP: the script never clicks or submits anything there except the login form with the
// owner's saved login and Fidelity's own Refresh Positions
import { act } from './audit';
import { COMMAND_KEY, SYNC_AT_KEY } from './command';
import { ACTION_LOG_KEY, ADP_KEY, DATASET_KEY, FEEDLESS_KEY, RUN_KEY, SHEETS_KEY, VIEW_NOTICE_KEY, TAX_KEY, TAX_YEARS_ASKED_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_KEY, TXNS_PARSER_KEY, CLOSES_CHECKED_KEY, CLOSES_KEY, DIVIDEND_HISTORY_KEY, REALIZED_KEY, gmDelete, gmGet, gmMigrate, gmSet, gmWatch } from './gm';
import { EARLIER_NAME, migrateStorage } from '../shared/rename';
import { authPage } from './adp-sync';
import { MYKPLAN_HOME } from './header';
import { roleOf } from './role';
import { MYKPLAN_ROOT_SETTLE_MS, isMykplanRoot } from './entry';
import { NEWEST_KEY, versionStep } from './version-sync';
import { WATCH_KEY } from './watch';
import { READS_KEY } from './here';
import { SENT_KEY, TRIP_KEY } from './trip';
import { NOTICE_KEY, NOTICE_LOG_KEY, NOTIFY_KEY } from '../shared/notice';
import { GOOGLE_KEY, REJECTED_KEY } from './sheets-gm';
import { PIN_KEY } from './pin';
import { VERSION, AUTO_KEY, PRINTS_KEY, ASKED_KEY, RESUME_KEY, FLOW_KEY, PASS_KEY, REFUSED_KEY, LOGIN_CLAIM_KEY, ADP_LOGIN_CLAIM_KEY, MISSES_KEY, ADP_MISSES_KEY, ADP_AUTO_KEY, ADP_RESUME_KEY, ADP_FLOW_KEY, ADP_PASS_KEY, ADP_REFUSED_KEY, ADP_COMMAND_KEY, ADP_OPENED_KEY, ADP_RELOAD_KEY, PANEL_KEY, LANG_KEY, ADP_TAB_KEY, FIDELITY_TAB_KEY, FIDELITY_OPENED_KEY, ADP_REENTER_KEY, ADP_LOGOFF_KEY, SURFACED_KEY, VIEWER_SEEN_KEY, FOCUS_BACK_KEY, ADP_LEAD_KEY, FIDELITY_LEAD_KEY, FIDELITY_ASK_KEY, WORKFORCE_KEY, WORKFORCE_TAB_KEY, WORKFORCE_OPENED_KEY, WORKFORCE_COMMAND_KEY, WORKFORCE_RELOAD_KEY, WORKFORCE_LOGOFF_KEY, WORKFORCE_TROUBLE_KEY, WORKFORCE_BLANK_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, ADP_SORRY_LEFT_KEY, beatTab, CONTRACT_KEY } from './common';
import { onLogin } from './login';
import { onPortfolio } from './portfolio';
import { onViewer } from './viewer-bridge';
import { onMykplan, onAdpTimeout, onSorry } from './mykplan';
import { onWorkforceLogout, onWorkforce, onWorkforceSignin } from './workforce';


// The Tampermonkey keys this script keeps: what stands under the app's earlier name moves to these once, before any
// page code reads it (shared/rename.ts). A new key goes into this list (main-keys.test.ts checks it). The saved login
// is the one key that is NOT moved: the password is never read outside the login form (login-guard.test.ts), so its
// earlier copy is only dropped, unread, and the owner saves the login once more under 🔑
export const STORED_KEYS: readonly string[] = [ADP_KEY, DATASET_KEY, FEEDLESS_KEY, VIEW_NOTICE_KEY, RUN_KEY, TXNS_KEY, CLOSES_KEY, CLOSES_CHECKED_KEY, DIVIDEND_HISTORY_KEY, REALIZED_KEY, TXNS_CHECKED_KEY, TXNS_FIELDS_KEY, TXNS_PARSER_KEY, TAX_KEY, TAX_YEARS_ASKED_KEY, SHEETS_KEY, GOOGLE_KEY, REJECTED_KEY, PIN_KEY, PRINTS_KEY, ASKED_KEY, COMMAND_KEY, SYNC_AT_KEY, RESUME_KEY, WATCH_KEY, NOTIFY_KEY, NOTICE_KEY, NOTICE_LOG_KEY, READS_KEY, TRIP_KEY, SENT_KEY, CONTRACT_KEY, AUTO_KEY, FLOW_KEY, PASS_KEY, REFUSED_KEY, ADP_AUTO_KEY, ADP_RESUME_KEY, ADP_FLOW_KEY, ADP_PASS_KEY, ADP_REFUSED_KEY, ADP_COMMAND_KEY, PANEL_KEY, LANG_KEY, ADP_TAB_KEY, ADP_RELOAD_KEY, ADP_OPENED_KEY, ADP_LEAD_KEY, FIDELITY_LEAD_KEY, FIDELITY_ASK_KEY, ADP_REENTER_KEY, ADP_LOGOFF_KEY, SURFACED_KEY, VIEWER_SEEN_KEY, FOCUS_BACK_KEY, FIDELITY_TAB_KEY, FIDELITY_OPENED_KEY, NEWEST_KEY, WORKFORCE_KEY, WORKFORCE_TAB_KEY, WORKFORCE_OPENED_KEY, WORKFORCE_COMMAND_KEY, WORKFORCE_RELOAD_KEY, WORKFORCE_LOGOFF_KEY, WORKFORCE_TROUBLE_KEY, LOGIN_CLAIM_KEY, ADP_LOGIN_CLAIM_KEY, ADP_DOWN_KEY, ADP_DOWN_NOTICED_KEY, ADP_SORRY_LEFT_KEY, MYKPLAN_SIGNED_KEY, WORKFORCE_SSO_KEY, MISSES_KEY, ADP_MISSES_KEY, ACTION_LOG_KEY, WORKFORCE_BLANK_KEY, ADP_LIFE_KEY, WORKFORCE_LIFE_KEY];
gmMigrate(STORED_KEYS);
gmDelete(`${EARLIER_NAME}.login`);
// the panel's own "minimized" mark in the Fidelity page's localStorage
if (location.hostname === 'digital.fidelity.com') { try { migrateStorage(localStorage); } catch { /* not kept */ } }

// an older copy of the script in an open tab reloads once a newer one runs anywhere (version-sync.ts); a sign-in page
// never reloads (it would lose the login it is typing)
function followNewestScript(): void {
  const signin = ROLE === 'adpSignin' || ROLE === 'workforceSignin' || ROLE === 'fidelityLogin';
  const RELOADED = 'accounts.reloadedForScript';
  const reloadedFor = (): string | null => { try { return sessionStorage.getItem(RELOADED); } catch { return null; } };
  const act = () => {
    const step = versionStep({ mine: VERSION, seen: gmGet<string | null>(NEWEST_KEY, null), reloadable: !signin, reloadedFor: reloadedFor() });
    if (step === 'write') gmSet(NEWEST_KEY, VERSION);
    if (step === 'reload') {
      try { sessionStorage.setItem(RELOADED, gmGet<string>(NEWEST_KEY, '')); } catch { /* no session storage: one reload anyway */ }
      location.reload();
    }
  };
  act();
  gmWatch(NEWEST_KEY, () => act());
}
// the role of this page by its address (role.ts); a page of ADP or Fidelity with no role does nothing, and only the
// viewer gets the viewer's bridge (until 0.1.100 the ADP sign-in of Workforce fell through to it)
const ROLE = roleOf(location.hostname, location.pathname, location.search);
if (ROLE !== 'none') followNewestScript();

if (ROLE === 'adpTimeout') onAdpTimeout();
// the start page that stayed signed in (it did not go on to the sign-in or to a 401k page): on to the 401k home; it is an
// ADP tab meanwhile, so no other one opens
else if (ROLE === 'mykplanRoot') { beatTab(ADP_TAB_KEY); setTimeout(() => { if (isMykplanRoot(location.pathname) && !authPage(location.href, document.documentElement.outerHTML)) location.href = MYKPLAN_HOME; }, MYKPLAN_ROOT_SETTLE_MS); }
else if (ROLE === 'mykplan') onMykplan();
else if (ROLE === 'workforceLogout') onWorkforceLogout();
else if (ROLE === 'workforce') onWorkforce();
else if (ROLE === 'adpSignin') onLogin('adp');
else if (ROLE === 'workforceSignin') onWorkforceSignin();
else if (ROLE === 'sorry') onSorry();
else if (ROLE === 'fidelityLogin') onLogin('fidelity');
else if (ROLE === 'portfolio') onPortfolio();
else if (ROLE === 'viewer') onViewer();

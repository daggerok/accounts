/// <reference lib="esnext" />
// Tampermonkey header of dist/accounts-sync.user.js (scripts/build-userscript.ts puts it in front of the bundle)
export const PAGES_URL = 'https://daggerok.github.io/accounts/';
export const PORTFOLIO_URL = 'https://digital.fidelity.com/ftgw/digital/portfolio/';
export const POSITIONS_URL = 'https://digital.fidelity.com/ftgw/digital/portfolio/positions';
export const SUMMARY_URL = 'https://digital.fidelity.com/ftgw/digital/portfolio/summary';
export const LOGIN_URL = 'https://digital.fidelity.com/prgw/digital/login/';
// Fidelity's newer sign-in address, the same form (seen 2026-11-30: /prgw/digital/signin/retail?AuthRedUrl=...): the
// script did not run there at all, so the saved login was never typed
export const SIGNIN_URL = 'https://digital.fidelity.com/prgw/digital/signin/';
// the ADP 401k (owner 2026-11-30): its history page, read only (shared/adp/mykplan.ts)
export const MYKPLAN_URL = 'https://mykplan.adp.com/ParticipantSecure_Net/';
export const MYKPLAN_HOME = `${MYKPLAN_URL}participant/Home`;
// where mykplan sends an idle tab when its session times out (seen 2026-12-01): outside ParticipantSecure_Net, so the
// script had no match there and the tab sat on "Log Off"
export const MYKPLAN_TIMEOUT = 'https://mykplan.adp.com/ParticipantNonSecure_Net/ISITimeout.html';
// mykplan's other Log Off page (owner 2026-12-05: a reload of the viewer, the expired 401k tab signed in again and
// landed on "You have successfully logged off"): the same handling as the timed-out page
export const MYKPLAN_LOGOFF = 'https://mykplan.adp.com/ParticipantNonSecure_Net/ISIlogout.html';
// the site's start page, where every mykplan tab opens (entry.ts; owner 2026-12-05: "if I would use just
// https://mykplan.adp.com/ url and then after login problem should disappear"): it sends to the sign-in when the
// session is missing or expired; matched by itself, so a start page that stays signed in moves on to the 401k home
export const MYKPLAN_ROOT = 'https://mykplan.adp.com/';
// the ADP sign-in the 401k sends to when its session ended: the saved 🔑 login of the 401k (signin.ts isAdpSignin)
export const ADP_SIGNIN_URL = 'https://online.adp.com/signin/';
// ADP Workforce Now (owner 2026-12-05): the pay statements and the W-2 list, read only (shared/adp/workforce.ts); it
// opens after the mykplan sign-in succeeded and lands signed in (the same ADP sign-in)
export const WORKFORCE_URL = 'https://workforcenow.adp.com/';
// ADP's maintenance page (owner 2026-12-05: mykplan sent its tab there, "Sorry, we're down for maintenance"): the script
// reads the time it names and waits (adp-down.ts, main.ts onSorry); its own Refresh link (mykplan.origin.adp.com) is wrong
export const SORRY_URL = 'https://sorry.adp.com/';
export const DEV_PORT = 1237;
export const DEV_URL = `http://localhost:${DEV_PORT}/`;
export const USERSCRIPT_FILE = 'accounts-sync.user.js';

// dev: the dev-server build also runs on localhost; the published script never does (mykplan-adp review 2026-11-22:
// any local app on that port would receive the data)
export function userscriptHeader(version: string, dev = false): string {
  return [
    '// ==UserScript==',
    // the name and the namespace of the time the app was called fidelity-accounts, kept on purpose: Tampermonkey tells
    // scripts apart by these two, so with them the script from the new address installs over the earlier one and keeps
    // its storage (the saved login, the allowed spreadsheet, the data). Never change them
    '// @name         fidelity-accounts sync',
    '// @namespace    https://github.com/daggerok/fidelity-accounts',
    `// @version      ${version}`,
    '// @description  Reads your own Fidelity positions, ADP 401k history and ADP pay statements in your logged-in browser (read only) and hands them to the accounts viewer and your Google Sheet',
    '// @author       daggerok',
    `// @homepageURL  ${PAGES_URL}`,
    ...(dev ? [] : [`// @updateURL    ${PAGES_URL}${USERSCRIPT_FILE}`, `// @downloadURL  ${PAGES_URL}${USERSCRIPT_FILE}`]),
    `// @match        ${PORTFOLIO_URL}*`,
    `// @match        ${LOGIN_URL}*`,
    `// @match        ${SIGNIN_URL}*`,
    `// @match        ${MYKPLAN_URL}*`,
    `// @match        ${MYKPLAN_TIMEOUT}*`,
    `// @match        ${MYKPLAN_LOGOFF}*`,
    `// @match        ${MYKPLAN_ROOT}`,
    `// @match        ${ADP_SIGNIN_URL}*`,
    `// @match        ${WORKFORCE_URL}*`,
    `// @match        ${SORRY_URL}*`,
    `// @match        ${PAGES_URL}*`,
    ...(dev ? [`// @match        ${DEV_URL}*`] : []),
    '// @run-at       document-end',
    '// @noframes',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_deleteValue',
    '// @grant        GM_addValueChangeListener',
    '// @grant        GM_xmlhttpRequest',
    '// @grant        GM_addElement',
    // 👀 opens the 401k tab beside the Fidelity one (a page may open only one window per click)
    '// @grant        GM_openInTab',
    '// @grant        window.focus',
    // the worker id of ADP Workforce lives in the page's own window (workforce-sync.ts workerIdOf), read only
    '// @grant        unsafeWindow',
    '// @connect      sheets.googleapis.com',
    // the beta of each holding (beta-sync.ts): Fidelity's screeners and price history, reads only
    '// @connect      research2.fidelity.com',
    '// @connect      fastquote.fidelity.com',
    '// ==/UserScript==',
    '',
  ].join('\n');
}

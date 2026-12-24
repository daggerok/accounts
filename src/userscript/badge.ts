/// <reference lib="esnext" />
// Corner panel on Fidelity and mykplan in a shadow root (the site's CSS never touches it), the mykplan-adp panel made
// smaller: one fact per line, 👀, {} JSON, 🔔, whether a login is saved (set up in the viewer), minimized to a round icon when a page opens. The root is closed
// and its reference stays in this module: with an open one any script of the Fidelity page could reach the 🔑 form
// through `host.shadowRoot`, read the password while it is typed or press Save with other values, and press Allow of a
// new spreadsheet (review 2026-11-25). A page script that replaces attachShadow before this script runs could still
// catch it; that is beyond what a userscript panel can prevent
import { sayMessage, type Messages } from '../shared/messages';
import { MESSAGES_RU, PANEL_RU } from '../shared/messages/ru';

// where the panel used to remember being minimized (until 0.1.52); it now always opens minimized and the key is removed
export const MIN_KEY = 'accounts-badge-minimized';

// the saved user name shown on the panel: its first 3 characters and stars; short names show less
export const maskUser = (u: string): string => `${u.slice(0, Math.min(3, Math.max(1, u.length - 2)))}****`;

// no read-now button (owner 2026-11-30: "its better to just have eyes"): new data comes with 👀 or a reload of the viewer
type Action = 'json' | 'watch' | 'notify' | 'sheet-allow' | 'sheet-keep';

// a spreadsheet the viewer handed over that is not the pinned one (pin.ts): only tails of ids, never a whole id
interface SheetAsk { tail: string; current: string; declined: boolean }

export interface Badge {
  status(line: string): void;
  sheets(note: string): void;
  watching(on: boolean): void;
  notifying(on: boolean): void;
  askSheet(ask: SheetAsk | null): void;
  /** follow the shared switch (another tab or the viewer changed it) */
  panelOpen(on: boolean): void;
  host: HTMLElement;
}

// what the panel shows of a saved login: the user name (masked here) and whether it logs in by itself
interface LoginHooks {
  saved: () => string | null;
  auto: () => boolean;
}

/** open or minimized: one switch for every panel, kept in the script's storage, set on a panel or in the viewer's ⚙️ */
export interface PanelHooks {
  open: () => boolean;
  setOpen: (on: boolean) => void;
  /** the viewer's language is Russian, and a call when it changes: the panel says every line again in the new one */
  russian: () => boolean;
  onLanguage: (fn: () => void) => void;
}
const RU: Messages = { ...MESSAGES_RU, ...PANEL_RU };

// `site`: on mykplan (the ADP 401k) the same buttons with their 401k meaning
export function mountBadge(version: string, onAction: (a: Action) => void, login: LoginHooks | null, site: 'fidelity' | 'adp' = 'fidelity', panel?: PanelHooks): Badge {
  const host = document.createElement('div');
  host.id = 'accounts-badge';
  const root = host.attachShadow({ mode: 'closed' });
  // every word of the panel goes through here; the lines themselves stay English for the audit and the notices
  const say = (line: string): string => (panel?.russian() ? sayMessage(line, RU) : line);
  root.innerHTML = `
    <style>
      .b { position: fixed; right: 12px; bottom: 12px; z-index: 2147483647; display: flex; flex-direction: column; gap: 6px;
           font: 12px/1.3 system-ui, sans-serif; color: #e2e8f0; background: #0f172a; border-radius: 10px; padding: 8px 10px;
           box-shadow: 0 4px 14px rgba(0,0,0,.25); width: 380px; box-sizing: border-box; }
      .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: #64748b; transition: background-color .2s; }
      .dot.on { background: #22c55e; }
      .st { color: #94a3b8; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .st > div, .line { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #94a3b8; }
      .st > div.imp { white-space: normal; overflow-wrap: anywhere; color: #fca5a5; }
      /* "~" in front: the site's side (ADP down for maintenance, a sign-in that failed there), orange like the viewer's warnings */
      .st > div.warn { white-space: normal; overflow-wrap: anywhere; color: #fdba74; }
      button { all: unset; cursor: pointer; padding: 3px 7px; border-radius: 6px; background: #1e293b; }
      button:hover { background: #334155; }
      /* all: unset drops the browser's focus ring: a keyboard user sees which button has the focus (sky 8.3:1 on the panel) */
      button:focus-visible { outline: 2px solid #38bdf8; outline-offset: 1px; }
      [hidden] { display: none !important; }
      .min { margin-left: auto; padding: 0 7px; background: transparent; font-size: 14px; line-height: 1; }
      .mini { position: fixed; right: 12px; bottom: 12px; z-index: 2147483647; display: flex; align-items: center; gap: 6px;
              height: 36px; min-width: 36px; padding: 0 10px; border-radius: 18px; background: #0f172a; color: #e2e8f0;
              font: 12px/1 system-ui, sans-serif; box-shadow: 0 4px 14px rgba(0,0,0,.25); cursor: pointer; }
      .hint { color: #94a3b8; }
      .ask { color: #fcd34d; }
      /* icons only, the tooltip says what they do (owner 2026-11-24): an amber {} downloads JSON */
      .ic { font-weight: 700; min-width: 14px; text-align: center; }
      .read { color: #22c55e; }
      .json { color: #f59e0b; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
      /* watching: a slowly blinking blue dot on the top right of 👀, as in the viewer's navbar (owner 2026-11-30), not a
         filled button */
      .eye { position: relative; display: inline-flex; }
      .wd { position: absolute; right: -4px; top: -4px; width: 8px; height: 8px; border-radius: 50%; background: #60a5fa; display: none; animation: wd 2s cubic-bezier(.4, 0, .6, 1) infinite; }
      [data-a="watch"].on .wd { display: block; }
      @keyframes wd { 50% { opacity: .5; } }
      @media (prefers-reduced-motion: reduce) { .wd { animation: none; } }
    </style>
    <button class="mini" data-m="restore" hidden><span class="dot"></span><span class="ml"></span></button>
    <div class="b" role="status">
      <!-- one line (owner 2026-11-30): the name, then the buttons, then minimize at the end -->
      <div class="row"><span class="dot"></span><b>accounts ${version}</b><span class="hint" data-read-only></span>
        <button data-a="watch"><span class="eye">👀<i class="wd"></i></span></button>
        <button data-a="json" class="ic json">{}</button>
        <button data-a="notify">🔕</button>
        <button class="min" data-m="minimize">–</button></div>
      <div class="st"></div>
      <div class="line" data-sheets-line></div>
      <div class="row ask" data-sheet-ask hidden><span class="ask-text"></span>
        <button data-a="sheet-allow"></button>
        <button data-a="sheet-keep" class="keep"></button></div>
      <div class="line" data-login-line></div>
    </div>`;
  root.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => b.addEventListener('click', () => onAction(b.dataset.a as Action)));
  document.body.appendChild(host);
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  const setMin = (on: boolean) => {
    q('.b').hidden = on;
    q('.mini').hidden = !on;
    host.dataset.minimized = on ? 'yes' : 'no';
  };
  // a click on the panel is kept for the next pages and the other tabs (owner 2026-11-30: "only show it if I clicked
  // and save a position for the next time"); the viewer's ⚙️ has the same switch
  q('[data-m="minimize"]').addEventListener('click', () => { setMin(true); panel?.setOpen(false); });
  q('[data-m="restore"]').addEventListener('click', () => { setMin(false); panel?.setOpen(true); });
  // what the panel shows now, kept to be said again when the language changes
  const now: { status: string; sheets: string; watching: boolean | null; notifying: boolean; ask: SheetAsk | null } = { status: '', sheets: '', watching: null, notifying: false, ask: null };
  const title = (selector: string, text: string): void => { q(selector).title = say(text); };
  // the saved login is set up in the viewer (⚙️ Settings, owner 2026-11-30): the panel only says whether there is one
  const showSaved = () => {
    if (!login) return;
    const u = login.saved();
    q('[data-login-line]').textContent = `🔑 ${say(u ? `login saved: ${maskUser(u)} / *****${login.auto() ? ', logs in by itself' : ''} (set in the viewer, ⚙️)` : 'login not saved: you log in yourself (save one in the viewer, ⚙️)')}`;
  };
  const showStatus = () => {
    const box = q('.st');
    box.textContent = '';
    now.status.split('\n').filter(Boolean).forEach((l) => {
      const div = document.createElement('div');
      const imp = l.startsWith('!');
      const warn = l.startsWith('~');
      div.textContent = say(imp || warn ? l.slice(1) : l);
      div.title = div.textContent;
      if (imp) div.className = 'imp';
      if (warn) div.className = 'warn';
      box.appendChild(div);
    });
  };
  const showSheets = () => { const note = say(now.sheets); q('[data-sheets-line]').textContent = note; q('[data-sheets-line]').title = note; };
  const showWatching = () => {
    const on = now.watching;
    // one 👀 like in the viewer's navbar (owner 2026-11-24): a blinking blue dot on it while watching, the title says what a click does
    title('[data-a="watch"]', site === 'adp'
      ? on ? 'Watching: read again every hour while this tab is open. Click to stop' : 'Watch: read the 401k history again every hour while this tab is open (the same 👀 as the viewer)'
      : on ? 'Watching: Positions refresh every 10 minutes. Click to stop' : 'Watch: refresh Positions every 10 minutes and hand the changes to the viewer');
    title('.mini', on === null ? 'accounts: show the panel' : on ? 'accounts: watching · show the panel' : 'accounts: not watching · show the panel');
  };
  const showNotifying = () => title('[data-a="notify"]', now.notifying ? 'Notifications: on, one per finished job or error. Click to stop' : 'Notifications: off. Click to get one when a job is done or fails');
  const showAsk = () => {
    const ask = now.ask;
    if (!ask) return;
    q('.ask-text').textContent = say(ask.declined ? `Spreadsheet ${ask.tail} was declined: nothing is written to it.` : `Write your data to spreadsheet ${ask.tail}?`);
    // a declined one keeps only Allow (changed my mind); the other button names what stays
    const keep = q('[data-a="sheet-keep"]');
    keep.hidden = ask.declined;
    keep.textContent = say(ask.current ? 'Keep the current one' : 'Not now');
    keep.title = say(ask.current ? `Keep writing to spreadsheet ${ask.current}; this one is not asked again` : 'Write nowhere; this spreadsheet is not asked again');
  };
  const showWords = () => {
    q('[data-read-only]').textContent = say('read only');
    q('[data-a="sheet-allow"]').textContent = say('Allow');
    title('[data-a="sheet-allow"]', 'Write the Fidelity data to this spreadsheet from now on');
    title('[data-a="json"]', site === 'adp' ? 'Download the 401k history as JSON' : 'Download the last read as JSON');
    title('[data-m="minimize"]', 'Minimize to a small icon');
    [showSaved, showStatus, showSheets, showWatching, showNotifying, showAsk].forEach((show) => show());
  };
  showWords();
  panel?.onLanguage(showWords);
  if (!login) q('[data-login-line]').hidden = true;
  // minimized unless it was opened (owner 2026-11-30: "open both userscripts on site in minimized view"); nothing opens
  // it by itself, a question waiting shows "!" on the round icon. The key of the earlier per-site memory goes
  try { localStorage.removeItem(MIN_KEY); } catch { /* not kept */ }
  setMin(!(panel?.open() ?? false));
  return {
    host,
    status(line) {
      now.status = line;
      showStatus();
      q('.ml').textContent = /^read:/.test(line) ? '✓' : '';
    },
    sheets(note) { now.sheets = note; showSheets(); },
    panelOpen(on) { setMin(!on); },
    watching(on) {
      now.watching = on;
      showWatching();
      q('[data-a="watch"]').classList.toggle('on', on);
      host.dataset.watching = on ? 'yes' : 'no';
      // the dot is green while 👀 watches, grey when it does not (owner 2026-11-24)
      root.querySelectorAll('.dot').forEach((d) => d.classList.toggle('on', on));
    },
    notifying(on) {
      // 🔔 on, 🔕 off: the same switch as Notifications in the viewer's ⚙️ (shared/notice.ts)
      now.notifying = on;
      showNotifying();
      q('[data-a="notify"]').textContent = on ? '🔔' : '🔕';
      host.dataset.notifying = on ? 'yes' : 'no';
    },
    askSheet(ask) {
      now.ask = ask;
      q('[data-sheet-ask]').hidden = !ask;
      host.dataset.sheetAsk = ask ? (ask.declined ? 'declined' : 'ask') : 'no';
      showAsk();
      // the question waits on the round icon ("!"); the panel opens only on a click (owner 2026-11-30)
      if (ask && !ask.declined) q('.ml').textContent = '!';
    },
  };
}

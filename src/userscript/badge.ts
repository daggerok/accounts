/// <reference lib="esnext" />
// Corner panel on Fidelity and mykplan in a shadow root (the site's CSS never touches it), the mykplan-adp panel made
// smaller: one fact per line, 👀, {} JSON, 🔔, whether a login is saved (set up in the viewer), minimized to a round icon when a page opens. The root is closed
// and its reference stays in this module: with an open one any script of the Fidelity page could reach the 🔑 form
// through `host.shadowRoot`, read the password while it is typed or press Save with other values, and press Allow of a
// new spreadsheet (review 2026-11-25). A page script that replaces attachShadow before this script runs could still
// catch it; that is beyond what a userscript panel can prevent
// where the panel used to remember being minimized (until 0.1.52); it now always opens minimized and the key is removed
export const MIN_KEY = 'accounts-badge-minimized';

// the saved user name shown on the panel: its first 3 characters and stars; short names show less
export const maskUser = (u: string): string => `${u.slice(0, Math.min(3, Math.max(1, u.length - 2)))}****`;

// no read-now button (owner 2026-11-30: "its better to just have eyes"): new data comes with 👀 or a reload of the viewer
export type Action = 'json' | 'watch' | 'notify' | 'sheet-allow' | 'sheet-keep';

// a spreadsheet the viewer handed over that is not the pinned one (pin.ts): only tails of ids, never a whole id
export interface SheetAsk { tail: string; current: string; declined: boolean }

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
export interface LoginHooks {
  saved: () => string | null;
  auto: () => boolean;
}

/** open or minimized: one switch for every panel, kept in the script's storage, set on a panel or in the viewer's ⚙️ */
export interface PanelHooks { open: () => boolean; setOpen: (on: boolean) => void }

// `site`: on mykplan (the ADP 401k) the same buttons with their 401k meaning
export function mountBadge(version: string, onAction: (a: Action) => void, login: LoginHooks | null, site: 'fidelity' | 'adp' = 'fidelity', panel?: PanelHooks): Badge {
  const host = document.createElement('div');
  host.id = 'accounts-badge';
  const root = host.attachShadow({ mode: 'closed' });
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
    <button class="mini" data-m="restore" title="accounts: show the panel" hidden><span class="dot"></span><span class="ml"></span></button>
    <div class="b" role="status">
      <!-- one line (owner 2026-11-30): the name, then the buttons, then minimize at the end -->
      <div class="row"><span class="dot"></span><b>accounts ${version}</b><span class="hint">read only</span>
        <button data-a="watch" title="Watch: refresh Positions every 10 minutes and hand the changes to the viewer"><span class="eye">👀<i class="wd"></i></span></button>
        <button data-a="json" class="ic json" title="Download the last read as JSON">{}</button>
        <button data-a="notify" title="Notifications: off. Click to get one when a job is done or fails">🔕</button>
        <button class="min" data-m="minimize" title="Minimize to a small icon">–</button></div>
      <div class="st"></div>
      <div class="line" data-sheets-line></div>
      <div class="row ask" data-sheet-ask hidden><span class="ask-text"></span>
        <button data-a="sheet-allow" title="Write the Fidelity data to this spreadsheet from now on">Allow</button>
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
  // the saved login is set up in the viewer (⚙️ Settings, owner 2026-11-30): the panel only says whether there is one
  const showSaved = () => {
    if (!login) return;
    const u = login.saved();
    q('[data-login-line]').textContent = u ? `🔑 login saved: ${maskUser(u)} / *****${login.auto() ? ', logs in by itself' : ''} (set in the viewer, ⚙️)` : '🔑 login not saved: you log in yourself (save one in the viewer, ⚙️)';
  };
  showSaved();
  if (!login) q('[data-login-line]').hidden = true;
  if (site === 'adp') {
    q('[data-a="watch"]').title = 'Watch: read the 401k history again every hour while this tab is open (the same 👀 as the viewer)';
    q('[data-a="json"]').title = 'Download the 401k history as JSON';
  }
  // minimized unless it was opened (owner 2026-11-30: "open both userscripts on site in minimized view"); nothing opens
  // it by itself, a question waiting shows "!" on the round icon. The key of the earlier per-site memory goes
  try { localStorage.removeItem(MIN_KEY); } catch { /* not kept */ }
  setMin(!(panel?.open() ?? false));
  return {
    host,
    status(line) {
      const box = q('.st');
      box.textContent = '';
      line.split('\n').filter(Boolean).forEach((l) => {
        const div = document.createElement('div');
        const imp = l.startsWith('!');
        const warn = l.startsWith('~');
        div.textContent = imp || warn ? l.slice(1) : l;
        div.title = div.textContent;
        if (imp) div.className = 'imp';
        if (warn) div.className = 'warn';
        box.appendChild(div);
      });
      q('.ml').textContent = /^read:/.test(line) ? '✓' : '';
    },
    sheets(note) { q('[data-sheets-line]').textContent = note; q('[data-sheets-line]').title = note; },
    panelOpen(on) { setMin(!on); },
    watching(on) {
      const b = q('[data-a="watch"]');
      // one 👀 like in the viewer's navbar (owner 2026-11-24): a blinking blue dot on it while watching, the title says what a click does
      b.title = on ? 'Watching: Positions refresh every 10 minutes. Click to stop' : 'Watch: refresh Positions every 10 minutes and hand the changes to the viewer';
      b.classList.toggle('on', on);
      host.dataset.watching = on ? 'yes' : 'no';
      // the dot is green while 👀 watches, grey when it does not (owner 2026-11-24)
      root.querySelectorAll('.dot').forEach((d) => d.classList.toggle('on', on));
      q('.mini').title = on ? 'accounts: watching · show the panel' : 'accounts: not watching · show the panel';
    },
    notifying(on) {
      // 🔔 on, 🔕 off: the same switch as Notifications in the viewer's ⚙️ (shared/notice.ts)
      const b = q('[data-a="notify"]');
      b.textContent = on ? '🔔' : '🔕';
      b.title = on ? 'Notifications: on, one per finished job or error. Click to stop' : 'Notifications: off. Click to get one when a job is done or fails';
      host.dataset.notifying = on ? 'yes' : 'no';
    },
    askSheet(ask) {
      const row = q('[data-sheet-ask]');
      row.hidden = !ask;
      host.dataset.sheetAsk = ask ? (ask.declined ? 'declined' : 'ask') : 'no';
      if (!ask) return;
      q('.ask-text').textContent = ask.declined
        ? `Spreadsheet ${ask.tail} was declined: nothing is written to it.`
        : `Write your data to spreadsheet ${ask.tail}?`;
      // a declined one keeps only Allow (changed my mind); the other button names what stays
      const keep = q('[data-a="sheet-keep"]');
      keep.hidden = ask.declined;
      keep.textContent = ask.current ? 'Keep the current one' : 'Not now';
      keep.title = ask.current ? `Keep writing to spreadsheet ${ask.current}; this one is not asked again` : 'Write nowhere; this spreadsheet is not asked again';
      // the question waits on the round icon ("!"); the panel opens only on a click (owner 2026-11-30)
      if (!ask.declined) q('.ml').textContent = '!';
    },
  };
}

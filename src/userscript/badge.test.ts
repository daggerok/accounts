/// <reference types="bun" />
/// <reference types="node" />
/// <reference lib="esnext" />
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import { afterAll, beforeAll, expect, test } from 'bun:test';

beforeAll(() => GlobalRegistrator.register({ url: 'https://digital.fidelity.com/ftgw/digital/portfolio/positions' }));
afterAll(() => GlobalRegistrator.unregister());

test('panel: actions, opens minimized, the login only masked, no login form', async () => {
  const { mountBadge, MIN_KEY, maskUser } = await import('./badge');
  localStorage.setItem(MIN_KEY, '0'); // an open panel remembered by an earlier version
  document.body.innerHTML = '';
  const actions: string[] = [];
  const attach = Element.prototype.attachShadow;
  let caught: ShadowRoot | null = null;
  Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) { caught = attach.call(this, init); return caught; };
  const badge = mountBadge('9.9.9', (a) => actions.push(a), { saved: () => 'someone', auto: () => true });
  Element.prototype.attachShadow = attach;
  // the root is closed: the page cannot reach it through the host; the test catches it the only way left, by wrapping
  // attachShadow before the mount (what a hostile page script would have to do before the userscript runs)
  expect(badge.host.shadowRoot).toBeNull();
  const root = caught!;
  expect(root.mode).toBe('closed');
  const q = <T extends HTMLElement = HTMLElement>(s: string) => root.querySelector(s) as T;
  q('[data-a="json"]').click();
  q('[data-a="notify"]').click();
  expect(actions).toEqual(['json', 'notify']);
  // no read-now button: 👀 and a reload of the viewer bring new data
  expect(root.querySelector('[data-a="read"]')).toBeNull();
  // watching: the blinking dot on 👀, no filled button
  badge.watching(true);
  expect(q('[data-a="watch"]').classList.contains('on')).toBe(true);
  expect(q('[data-a="watch"]').style.background).toBe('');
  expect(q('[data-a="watch"] .wd')).not.toBeNull();
  badge.watching(false);
  expect(q('[data-a="watch"]').classList.contains('on')).toBe(false);
  badge.notifying(true);
  expect(q('[data-a="notify"]').textContent).toBe('🔔');
  badge.notifying(false);
  expect(q('[data-a="notify"]').textContent).toBe('🔕');
  // "~": the site's side, an orange line
  badge.status('~mykplan is down for maintenance until 6:00 AM');
  expect(q('.st .warn').textContent).toBe('mykplan is down for maintenance until 6:00 AM');
  expect(q('.st .imp')).toBeNull();
  badge.status('read: 3 accounts, 10 positions\n!sheets: 403');
  expect(q('.st').children.length).toBe(2);
  expect(q('.st .imp').textContent).toBe('sheets: 403');
  // it opened minimized whatever was remembered, and the old key is gone
  expect(q('.b').hidden).toBe(true);
  expect(localStorage.getItem(MIN_KEY)).toBeNull();
  q('[data-m="restore"]').click();
  expect(q('.b').hidden).toBe(false);
  q('[data-m="minimize"]').click();
  expect(q('.ml').textContent).toBe('✓');
  q('[data-m="restore"]').click();
  // the login is set up in the viewer: the panel shows only its masked user name and has no form
  expect(q('[data-login-line]').textContent).toContain(maskUser('someone'));
  expect(q('[data-login-line]').textContent).toContain('set in the viewer');
  expect(root.querySelector('input[type=password]')).toBeNull();
  expect(root.querySelector('[data-m="login"]')).toBeNull();

  // a spreadsheet that is not the pinned one: Allow or keep, only tails of ids; a minimized panel stays minimized and
  // shows "!" on its round icon (nothing opens it but a click)
  expect(q('[data-sheet-ask]').hidden).toBe(true);
  q('[data-m="minimize"]').click();
  badge.askSheet({ tail: '…bbbbbb', current: '…aaaaaa', declined: false });
  expect(q('.b').hidden).toBe(true);
  expect(q('.ml').textContent).toBe('!');
  // the shared switch opens it (the viewer or another tab)
  badge.panelOpen(true);
  expect(q('.b').hidden).toBe(false);
  expect(q('[data-sheet-ask]').hidden).toBe(false);
  expect(q('.ask-text').textContent).toBe('Write your data to spreadsheet …bbbbbb?');
  expect(q('[data-a="sheet-keep"]').textContent).toBe('Keep the current one');
  q('[data-a="sheet-allow"]').click();
  q('[data-a="sheet-keep"]').click();
  expect(actions.slice(-2)).toEqual(['sheet-allow', 'sheet-keep']);
  badge.askSheet({ tail: '…bbbbbb', current: '', declined: false });
  expect(q('[data-a="sheet-keep"]').textContent).toBe('Not now');
  badge.askSheet({ tail: '…bbbbbb', current: '…aaaaaa', declined: true });
  expect(q('[data-a="sheet-keep"]').hidden).toBe(true);
  expect(q('[data-a="sheet-allow"]').hidden).toBe(false);
  badge.askSheet(null);
  expect(q('[data-sheet-ask]').hidden).toBe(true);
});

test('the panel speaks the language of the viewer and says every line again when it changes', async () => {
  const { mountBadge } = await import('./badge');
  const attach = Element.prototype.attachShadow;
  let caught: ShadowRoot | null = null;
  Element.prototype.attachShadow = function (this: Element, init: ShadowRootInit) { caught = attach.call(this, init); return caught; };
  let russian = false;
  let changed = (): void => undefined;
  const badge = mountBadge('9.9.9', () => undefined, { saved: () => null, auto: () => true }, 'fidelity', { open: () => true, setOpen: () => undefined, russian: () => russian, onLanguage: (fn) => { changed = fn; } });
  Element.prototype.attachShadow = attach;
  const root = caught! as ShadowRoot;
  const words = (): string => Array.from(root.querySelectorAll<HTMLElement>('.b, .b [title], .mini')).flatMap((e) => [e.title, e.classList.contains('b') ? e.textContent ?? '' : '']).join(' ');
  badge.watching(true);
  badge.notifying(true);
  badge.status('read: 3 accounts, 10 positions\n!sheets: nothing new');
  badge.sheets('sheets: waiting for ☁️ in the viewer (it hands over the Google sign-in)');
  badge.askSheet({ tail: '…bbbbbb', current: '…aaaaaa', declined: false });
  expect(words()).toContain('read: 3 accounts, 10 positions');
  expect(words()).not.toMatch(/[А-Яа-я]/);
  russian = true;
  changed();
  expect(words()).toContain('прочитано: счетов: 3, позиций: 10');
  // only names are left in English
  expect(words().match(/[A-Za-z]{2,}/g)!.filter((w) => !/^(accounts|JSON|Positions|Google|Fidelity|bbbbbb|aaaaaa)$/.test(w))).toEqual([]);
  russian = false;
  changed();
  expect(words()).toContain('Write your data to spreadsheet …bbbbbb?');
  expect(words()).not.toMatch(/[А-Яа-я]/);
});

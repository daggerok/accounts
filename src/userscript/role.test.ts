/// <reference types="bun" />
/// <reference lib="esnext" />
import { expect, test } from 'bun:test';
import { roleOf, tabSiteOf } from './role';
import { ADP_OPEN_GAP_MS, shouldOpenTab } from './adp-sync';

const FRESH = 150_000;

// the owner's screenshot of 2026-12-05: three "Sign in | WF..." tabs. A Workforce tab the script opened lands on ADP's
// sign-in of Workforce (online.adp.com/signin/v1/?APPID=WFNPortal...); that page must count as the Workforce tab, or every
// signed-in mykplan page that loads 5 minutes later opens one more
test('the ADP sign-in of Workforce counts as the Workforce tab, so no second Workforce tab opens', () => {
  const role = roleOf('online.adp.com', '/signin/v1/', '?APPID=WFNPortal&productId=x&returnURL=https://workforcenow.adp.com/');
  expect(tabSiteOf(role)).toBe('workforce');
  // the tab was opened at t0 and sits on the sign-in, beating every minute; mykplan loads at +6 and +12 minutes
  const t0 = 1_000_000_000;
  const beatAt = (now: number) => (tabSiteOf(role) === 'workforce' ? now - 30_000 : 0);
  [6, 12, 18].forEach((min) => {
    const now = t0 + min * 60_000;
    expect(now - t0).toBeGreaterThan(ADP_OPEN_GAP_MS);
    expect(shouldOpenTab({ seen: beatAt(now), openedAt: t0, now, fresh: FRESH })).toBe(false);
  });
});

test('the viewer role runs only on the viewer, never on a page of ADP or Fidelity', () => {
  expect(roleOf('daggerok.github.io', '/accounts/', '')).toBe('viewer');
  expect(roleOf('localhost', '/', '')).toBe('viewer');
  expect(roleOf('online.adp.com', '/other/', '')).not.toBe('viewer');
  expect(roleOf('online.adp.com', '/signin/v1/', '?APPID=WFNPortal')).not.toBe('viewer');
  expect(roleOf('online.adp.com', '/other/', '')).toBe('none');
  expect(roleOf('mykplan.origin.adp.com', '/', '')).toBe('none'); // the maintenance page's wrong Refresh address
  expect(roleOf('www.fidelity.com', '/', '')).toBe('none');
  expect(roleOf('sorry.adp.com', '/', '')).toBe('sorry'); // ADP's maintenance page has its own role (main.ts onSorry)
  expect(tabSiteOf('sorry')).toBeNull(); // it beats the site its page names, decided there
});

test('each page of a site the script opens beats that site', () => {
  expect(tabSiteOf(roleOf('online.adp.com', '/signin/v1/', '?APPID=401K_E1&productId=x'))).toBe('adp');
  expect(tabSiteOf(roleOf('mykplan.adp.com', '/', ''))).toBe('adp');
  expect(tabSiteOf(roleOf('mykplan.adp.com', '/ParticipantSecure_Net/participant/Home', ''))).toBe('adp');
  expect(tabSiteOf(roleOf('mykplan.adp.com', '/ParticipantNonSecure_Net/ISITimeout.html', ''))).toBe('adp');
  expect(tabSiteOf(roleOf('workforcenow.adp.com', '/theme/index.html', ''))).toBe('workforce');
  expect(tabSiteOf(roleOf('workforcenow.adp.com', '/public/logout_en.htm', ''))).toBe('workforce');
  expect(tabSiteOf(roleOf('digital.fidelity.com', '/prgw/digital/signin/retail', ''))).toBe('fidelity');
  expect(tabSiteOf(roleOf('digital.fidelity.com', '/ftgw/digital/portfolio/positions', ''))).toBe('fidelity');
  expect(tabSiteOf(roleOf('daggerok.github.io', '/accounts/', ''))).toBeNull();
});

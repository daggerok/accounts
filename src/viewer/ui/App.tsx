/// <reference lib="esnext" />
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { Account } from '../../shared/model';
import { moveChip, orderAccounts } from '../app/account-order';
import { localToday } from '../../shared/dates';
import { ADP_SOURCES } from '../app/adp-sources';
import { FIDELITY_LEAF, LEAF_401K, ROOT, buildTree, leafNodes, scopeOf, scopeTitle, scopeWord, shownLeaves, tickedOf, toggleFolded, treeWords } from '../app/scope-tree';
import { withRegular } from '../app/payout-type';
import { adpHistory, autoWatch, dataset, dividendHistory, handLang, loginSaved, realized, sheetPin, transactions, watchChosen, watching, workforce } from '../app/data';
import { config, connectGoogle, sheets } from '../app/google';
import { lang, t } from '../app/i18n';
import { fundWindow, held, heldBySymbol, reopenFundamentals } from '../app/fund-window';
import { prefs, setPrefs } from '../app/prefs';
import { REFERENCE_PAGES, oldestRead, openPage, pageFacts, pageName, referenceName, referenceSource, referenceTabs, shownPages, type Page, type Read, type RefTab } from '../app/pages';
import { userscriptVersion } from '../app/status';
import { rovingIndex } from '../app/focus';
import { mergeOrder, screensOrder, tabOrder } from '../app/tab-order';
import { taxYears } from '../app/taxes-page';
import { closedAccounts } from '../app/closed-page';
import { hasPay } from '../app/pay-taxes';
import { APP_VERSION } from '../app/version';
import { AsOf } from './AsOf';
import { ScriptUpdateBubble } from './ScriptUpdateBubble';
import { AdpSummary } from './AdpSummary';
import { GuideButton, LangButton, MergeButton, ScreensButton, ThemeButton, WatchButton } from './IconButtons';
import { Banner } from './Banner';
import { ErrorBoundary } from './ErrorBoundary';
import { laterThisSession, saidLater, setupDone, setupNow, setupStarted, setupState } from './GetStarted';
import { Logo } from './Logo';
import { MenuToggle, Slot, Traveler } from './MobileMenu';
import { Notices } from './Notices';
import { Positions } from './Positions';
import { TabText } from './TabText';
import { appliedScreens, pickAlias, sharedPatch } from '../app/screens';
import { ScopeStrip } from './ScopeStrip';
import { EdgeScrollRow, tabsRevealKey } from './EdgeScrollRow';
import { SHARED_AT_LOAD } from '../app/screen-share';
import { ScreensPanel } from './ScreensPanel';
import { SlidePanel } from './SlidePanel';
import { TabLine } from './TabLine';
import { animate } from './animate';
import { readTime } from '../app/format';
import { CHECK_SETS, behindAccounts, checkedOf, isLate } from '../app/read-age';
import { GutterScrollbars } from './GutterScrollbars';
import { PageSwitch } from './PageSwitch';
import { useScopeModel } from './useScopeModel';
import { usePhoneFold } from './usePhoneFold';
import { SummaryViewSwitch } from './SummaryViewSwitch';
import { useUserscriptVersion } from './useUserscriptVersion';
import { ReferenceNote, SiteMap } from './SiteMap';
import { goPage, goReference, useRoute } from './useRoute';
import { summarySwitchSlot } from '../app/page-chain';
import { useFooterFade } from './useFooterFade';
import { LOGOS_CREDITS_URL } from '../app/ticker-logos';
import { useChainScroll } from './useChainScroll';
import { usePrefs, useStore, useStoreField, useStorePick } from './useStore';
import { closeGuide, guideState, openGuide } from '../app/guide';
import { useTheme } from './useTheme';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useSweepNotice } from './useSweepNotice';
import { Z } from './layers';
import { FrameLoading } from './FrameLoading';
import { useSectors } from './useSectors';
import { firstReadWaits } from '../app/frame-loading';
import { Activity, AdpActivity, FundamentalsHost, Guide, NoticesMap, PayTaxes, Reports, SettingsPanel, SettingsTools, Taxes } from './lazyPages';

/** 📖: the Guide as it was left */
const openGuideAsLeft = (): void => openGuide();

const TAB_PANEL = 'main-tabpanel';

// open or closed panels are remembered per browser (twitter: `${PREFIX}-panel-setup`)
const PANEL_KEY = 'accounts-panel-settings';
const panelOpen = (): boolean => { try { return localStorage.getItem(PANEL_KEY) === 'open'; } catch { return false; } };

export function App() {
  const theme = useTheme();
  const language = useStore(lang);
  useEffect(() => handLang(language), [language]);
  const pr = usePrefs('accountOrder', 'adpHidden', 'collapsed', 'groupOrder', 'scope', 'tab', 'search', 'filters', 'sort', 'hidden', 'screensOwn', 'screenShared', 'screenDrafts', 'screenTree', 'screenPick', 'screenOp');
  const shown = appliedScreens(pr.screensOwn, pr.screenDrafts, pr, pr.screenShared, pr.screenPick, pr.screenOp);
  const { ds: rawDs, error } = useStore(dataset);
  const txns = useStore(transactions);
  const adp = useStore(adpHistory);
  // the ADP Workforce pay statements and W-2s (PR 458): the Work leaf of the tree while they have a year or a W-2
  const wf = useStore(workforce);
  const pay = hasPay(wf);
  // Fidelity Taxes only once Fidelity's tax summary has a year (owner 2026-12-03: "if there are no data then we have
  // nothing to show and we should not")
  const taxYearsRead = taxYears(rawDs?.taxSummary).length > 0;
  // the owner's own order of accounts applies everywhere: the bar, Positions, the Accounts card
  const ordered = useMemo(() => (rawDs ? orderAccounts(rawDs, pr.accountOrder, pr.groupOrder) : null), [rawDs, pr.accountOrder, pr.groupOrder]);
  const sectored = useSectors(ordered);
  // a special dividend is not the one that repeats: yields and DRIP take the regular one (app/payout-type.ts)
  const history = useStore(dividendHistory)?.symbols;
  const ds = useMemo(() => withRegular(sectored, history), [sectored, history]);
  // the take profit notice of the Sweeps over every held position, on any page (app/sweep-notice.ts)
  useSweepNotice(rawDs);
  // a browser with only the 401k (or only the Workforce pay) read shows it too (the scope tree plan: "a 401k-only browser works")
  const have = !!ds || !!adp || pay;
  // the Fidelity accounts with a closed position in the realized store: the Closed page is shown for them (app/closed-page.ts)
  const realizedStore = useStore(realized);
  const closedBy = useMemo(() => closedAccounts(realizedStore), [realizedStore]);
  const { words, k401, tree, ticked, auditScope, leaves, facts, accounts, fidTree, fidTicked, refAccounts, adpTree, adpTicked } = useScopeModel(ds, adp, pay, pr, language, closedBy);
  const tabs = useMemo(() => shownPages(facts, { taxYears: taxYearsRead }), [facts, taxYearsRead]);
  // the page in the address (app/route.ts): a hash wins on load, a page click writes it, so Back works; a reference copy of
  // a page of before the tree and the site map are drawn by their address only, never saved
  const view = useRoute(pr.tab, scopeWord(tree, pr.scope), (s) => {
    setPrefs(sharedPatch(prefs.get().screenDrafts, s));
    if (showSettings) closeSettings();
    setShowScreens(true);
  });
  const refTabs = useMemo(() => referenceTabs({ fidelity: !!ds?.accounts.length, adp: k401, taxYears: taxYearsRead }), [ds, k401, taxYearsRead]);
  const reference: RefTab | null = view.kind === 'reference' ? view.tab : null;
  const page: Page | null = view.kind === 'page' ? openPage(pr.tab, tabs) : null;
  // what the tabs and the phone's line of pages show: the reference copies on a reference copy, else the pages of the tree
  const open: string | null = reference ?? page;
  const adpRef = !!reference && referenceSource(reference) === 'adp';
  const g = useStorePick(sheets, ['connected', 'busy', 'error', 'checked']);
  const login = useStore(loginSaved);
  const cfg = useStore(config);
  const watch = useStore(watching);
  const chosen = useStore(watchChosen);
  const pin = useStore(sheetPin);
  useEffect(() => { document.documentElement.lang = language; }, [language]);

  const userscript = useUserscriptVersion();

  // ⚙️ Settings hold Get started on top (owner 2026-11-23). They slide down by themselves while a required step is missing
  // (not after ✕ in this session) and slide up by themselves once all is done, or on Enter in a setup field; the script
  // mark may arrive a moment after load, so the first look waits 1.5 s
  // the phone navbar: its icon buttons are folded until ☰ (ui/MobileMenu.tsx); the theme button travels between two slots
  const phone = useMedia(PHONE_QUERY);
  const [menuOpen, setMenuOpen] = useState(false);
  const themeHome = useRef<HTMLSpanElement>(null);
  const themeAway = useRef<HTMLSpanElement>(null);
  const [showSettings, setShowSettings] = useState(panelOpen);
  // 🔍 Screens: one slide-down panel at a time, so opening it closes ⚙️ Settings and the other way round
  const [showScreens, setShowScreens] = useState(false);
  // 📖 the Guide: a modal window over everything (ui/Guide.tsx), not a slide-down panel; session UI, closed after a reload
  // its state is app/guide.ts guideState: 📖 opens it as it was left, a column's ⓘ (ui/ColumnHelp.tsx) at its entry
  const guideOpen = useStoreField(guideState, 'open');
  // the Guide's chunk loads the first time it is asked for, and the window stays mounted after, for its closing motion
  const [guideAsked, setGuideAsked] = useState(false);
  useEffect(() => { if (guideOpen) setGuideAsked(true); }, [guideOpen]);
  // the one Fundamentals window over whatever page is shown (app/fund-window.ts): the held securities tell every ticker on any
  // page what it is, and a window saved open before a reload opens again once they are known
  const fundamentals = useStore(fundWindow);
  const positions = rawDs?.positions;
  useEffect(() => { held.set(heldBySymbol(positions ?? [])); reopenFundamentals(held.get()); }, [positions]);
  const { flat, navFlat, low, lined, flow, past, clip, pageBox, tabsBox, setHeld, onAsk } = usePhoneFold(phone, open, view.kind, showSettings, showScreens, have);
  const scrollBox = useRef<HTMLDivElement>(null);
  // Summary and Categories are one page: the tab follows the part on screen, a click scrolls to it (app/page-chain.ts); not while a panel, the Guide or a map is over the page
  useChainScroll(scrollBox, tabsBox, flow, page, tabs, view.kind !== 'page' || showSettings || showScreens || guideOpen);
  // the box that scrolls is the whole page on a phone's flowing pages, else the box of the cards
  const footer = useFooterFade(flow ? pageBox : scrollBox, `${flow}|${have}|${open}|${view.kind}`, flow ? null : tabsBox);
  const autoOpened = useRef(false);
  const [expandSetup, setExpandSetup] = useState(0); // 🚀: open settings with Get started expanded
  const rememberPanel = (open: boolean) => { try { localStorage.setItem(PANEL_KEY, open ? 'open' : 'closed'); } catch { /* private window */ } };
  const state = setupState(userscript, cfg, g, { ds: rawDs }, login);
  const done = setupDone(state);
  // Google connected, the sheet read and still no data, the script installed: start watching by itself, so the first
  // data comes with no other click (owner 2026-11-23); once per page, and never after the owner switched 👀 on or off
  // (owner 2026-11-24: "do not want if it was disabled previously"). No click here: a blocked window changes nothing
  // and a popup asks for 👀 (autoWatch)
  const autoWatched = useRef(false);
  useEffect(() => {
    if (!g.connected || g.busy || ds || !userscript || watch || chosen || autoWatched.current) return;
    autoWatched.current = true;
    autoWatch();
  }, [g.connected, g.busy, ds, userscript, watch, chosen]);
  // ☁️ and 🚀 wait for the same 1.5 s (owner 2026-11-24: on a reload 🚀 flashed and went away): the script mark, the saved
  // data and the saved Google sign-in come a moment after the first paint
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(true);
      // by themselves the settings slide down only where nothing is set up yet: a phone that shows the sheet has no script
      // and is never "done" (owner 2026-11-27: "we should not do expand if we have some settings at all")
      if (!SHARED_AT_LOAD && !setupStarted(setupNow(userscriptVersion(document.documentElement))) && !saidLater()) { autoOpened.current = true; setShowSettings(true); }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  // a screen the page was opened with (a shared link): kept as the first one of the list and the panel shows it
  useEffect(() => { if (SHARED_AT_LOAD) { setPrefs(sharedPatch(prefs.get().screenDrafts, SHARED_AT_LOAD)); setShowScreens(true); } }, []);
  useEffect(() => { if (done && autoOpened.current) { autoOpened.current = false; setShowSettings(false); } }, [done]);
  const closeSettings = () => { if (autoOpened.current && !done) laterThisSession(); autoOpened.current = false; rememberPanel(false); setShowSettings(false); };
  const toggleSettings = () => (showSettings ? closeSettings() : (rememberPanel(true), setShowScreens(false), setShowSettings(true)));
  // opening the screens on another page opens Positions with them (owner 2026-12-14: the 🔍 is part of Positions, like merge); on Top dividend stocks the 🔍 holds the Thresholds of that page (owner 2026-12-21)
  const toggleScreens = () => { if (!showScreens && showSettings) closeSettings(); if (!showScreens && open !== 'positions' && open !== 'rating' && tabList.indexOf('positions') >= 0) pick('positions'); setShowScreens(!showScreens); };
  const openSetup = () => { setShowSettings(true); setExpandSetup((n) => n + 1); };
  // Enter in a setup field (owner 2026-11-23): the panel slides up and the app shows
  const onSettingsKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLElement).closest('[data-get-started]')) closeSettings();
  };

  // the notifications map opened from ⚙️ Settings (or the phone menu) is seen at once: the panel and the menu make way
  useEffect(() => { if (view.kind === 'notices') { if (showSettings) closeSettings(); setMenuOpen(false); } }, [view.kind]);
  // nothing ticked shows the same as everything ticked (owner 2026-11-24): the boxes stay clear, the numbers are all.
  // Kept from draw to draw: App still draws again on a status message of the script or a change of the saved choices it
  // reads (since review RE2 it no longer follows every Sheets log line or pill click), and a new list made Summary and
  // Positions work every number out again
  const shownAccounts = reference ? refAccounts : accounts;
  const one = shownAccounts.length === 1 ? shownAccounts[0] : null;
  // the name of what is shown titles the Balance card (owner 2026-11-24), the right of the tabs keeps only the time
  const count = (n: number) => t('{n} accounts', { n });
  const title = scopeTitle(tree, ticked, count);
  const fidelityTitle = scopeTitle(tree, new Set(accounts.map((a) => `${FIDELITY_LEAF}${a.number}`)), count);
  const refTitle = scopeTitle(fidTree, fidTicked, count);
  // As of: the oldest read among the sources shown, each one's own in the tooltip (the scope tree plan, 2026-12-03)
  const reads: Read[] = [];
  const fidelityShown = reference ? !adpRef : view.kind === 'sitemap' || facts.fidelity;
  const adpShown = reference ? adpRef : view.kind === 'sitemap' || facts.k401;
  if (fidelityShown && ds) reads.push({ name: 'Fidelity', at: ds.builtAt, checked: checkedOf(g.checked, CHECK_SETS.fidelity) });
  if (adpShown && adp) reads.push({ name: t('ADP 401k'), at: adp.at, checked: checkedOf(g.checked, CHECK_SETS.adp) });
  if (!reference && (view.kind === 'sitemap' || facts.pay) && wf && pay) reads.push({ name: t('ADP Workforce'), at: wf.at, checked: checkedOf(g.checked, CHECK_SETS.workforce) });
  const asOf = oldestRead(reads);
  // "As of X" (review FT3): amber when the script's last look (written or found unchanged) is more than a day old, so a
  // stopped script never passes for a quiet weekend; the look itself is not shown (owner 2026-12-21)
  const lateCheck = !!asOf?.checked && isLate(asOf.checked, Date.now());
  const readLine = (r: Read): string => `${r.name}: ${readTime(r.at, language)}`;
  const asOfTitle = (reads.length > 1 ? reads.map(readLine) : []).concat(lateCheck ? [t('The script has not looked at the data for more than a day: is it running?')] : []).join('\n') || undefined;
  // accounts whose positions were read more than a day before the newest read (review FT4): marked on their chips
  const behind = useMemo(() => {
    const out = new Map<string, string>();
    if (ds) behindAccounts(ds).forEach((at, number) => out.set(number, readTime(at, language)));
    return out;
  }, [ds, language]);
  const year = new Date().getFullYear();
  const googleTitle = cfg.clientId ? t('Connect Google Sheets') : t('Google Sheets: set the Client ID first (🚀 Get started)');
  const switchSlot = summarySwitchSlot(page, tabs);
  // the tabs: the pages of the tree, or the reference copies while one of them is drawn (with their names of today)
  const tabList: readonly string[] = reference ? refTabs : tabs;
  const tabName = (tab: string): string => (reference ? referenceName(tab as RefTab) : pageName(tab as Page));
  const pick = (tab: string): void => (reference ? goReference(tab as RefTab) : goPage(tab as Page));
  const onTabKey = (e: React.KeyboardEvent) => {
    const to = rovingIndex(tabList.length, Math.max(0, tabList.indexOf(open ?? '')), e.key);
    if (to === null) return;
    e.preventDefault();
    const tab = tabList[to]!;
    pick(tab);
    document.getElementById(`tab-${tab}`)?.focus();
  };
  const onFold = (id: string) => setPrefs({ collapsed: toggleFolded(prefs.get().collapsed, id) });
  const folded = (id: string) => pr.collapsed.indexOf(id) >= 0;
  const onMove = (moved: string, target: string) => { const order = ds && moveChip(ds, moved, target); if (order) animate(() => setPrefs(order)); };
  const stripClass = 'order-last w-full max-sm:mt-2 lg:order-none lg:w-auto lg:flex-1 lg:basis-0';
  const refPage = reference ? REFERENCE_PAGES.find((r) => r.tab === reference)! : null;
  // the owner's own day (local), what the pages count up to; the sites' reads use New York days (shared/dates.ts)
  const today = localToday();
  const hintOf = (a: Account | null | undefined): string | undefined => (a ? [a.type, a.number].filter(Boolean).join(': ') : undefined);

  return (
    // the page is exactly one screen tall (owner 2026-11-23: the footer must always be visible): the navbar on top, the
    // footer in the bottom gutter, and only the part between them scrolls
    <div ref={pageBox} className={`flex h-dvh flex-col font-sans ${flow ? 'overflow-y-auto' : ''}`} data-page={flow ? 'flow' : 'fixed'} data-low={low || undefined}>
      {/* the line of the pages over the scrolled Summary of a phone: it takes no room, so its coming moves nothing */}
      {flow && (
        <div className={`sticky top-0 ${Z.over} h-0`} data-line-over={past ? 'shown' : 'hidden'}>
          <div data-under={past || undefined} className={`tabs-fade absolute inset-x-0 top-0 bg-slate-100 px-4 pt-2 transition-opacity duration-200 dark:bg-slate-950 ${past ? 'opacity-100' : 'pointer-events-none opacity-0'}`} inert={!past}>
            <TabLine tabs={tabList} open={open} name={tabName} onPick={(tab) => (tab === open ? pageBox.current?.scrollTo({ top: 0, behavior: 'smooth' }) : pick(tab))} />
          </div>
        </div>
      )}
      <div className={`nav-squash shrink-0 px-4 pt-4 lg:px-6 lg:pt-6 ${navFlat ? 'flat' : ''} ${clip ? 'clip' : ''}`} inert={navFlat} data-navbar={navFlat ? 'folded' : 'open'}><div>
          {/* mobile first: on a phone the logo takes its own row, centered, and the buttons spread over the full width
              below it (the mykplan-adp rule: wrapped rows are spread and centered, never hugging the left) */}
          {/* the navbar, the tabs panel and the cards share one inset (--panel-pad-x, the card padding) and one corner (1rem), so the logo,
              the tabs and the card titles start on one line and the buttons, As of and ⤢ end on one (owner 2026-11-25) */}
          <div className="relative">
          {/* a phone: ☰, the logo and the theme button must share one row at 375 px, so the side padding (the phone inset) and
              the gap are smaller there; its rows bring their own gap above (a folded row would still take the navbar's row gap) */}
          <header className="flex flex-wrap items-center gap-x-1 gap-y-0 rounded-2xl border border-slate-200 bg-white px-[var(--panel-pad-x)] py-2 dark:border-slate-700 dark:bg-slate-900 sm:gap-x-5 sm:gap-y-2">
            {/* a phone (owner 2026-11-27): ☰, the logo, the theme button; the icon buttons wait folded under them */}
            {/* ✕ of the phone menu closes the open panel too (owner 2026-12-04: Settings opened from the menu had no other way to close on a phone) */}
            <MenuToggle open={menuOpen} onToggle={() => { if (menuOpen && showSettings) closeSettings(); setMenuOpen(!menuOpen); }} label={menuOpen ? t('Hide the buttons') : t('Show the buttons')} />
            <h1 className="m-0 flex flex-1 justify-center leading-none sm:flex-none">
              <button type="button" className="block rounded-lg py-1" title={t('Back to the summary of all accounts')} onClick={() => goPage('summary', [ROOT])} data-home><Logo /></button>
            </h1>
            {phone && <Slot slot={themeHome} />}
            {/* the accounts strip lives in the navbar between the logo and the buttons (owner 2026-11-24); below lg it takes
                its own full row under them */}
            {/* the whole tree: All -> Fidelity -> its groups -> accounts, All -> ADP -> 401k with its money sources (the scope
                tree plan, 2026-12-03); a reference copy keeps its strip of today: the Fidelity accounts, or the money sources */}
            {have && !reference && <ScopeStrip root={tree} shown={ticked} folded={folded} className={stripClass} onFold={onFold} onMove={onMove} behind={behind}
              onShown={(next) => animate(() => setPrefs({ scope: Array.from(next) }))}
              parts={{ hidden: pr.adpHidden, onChange: (c) => animate(() => setPrefs({ scope: Array.from(c.ticked), adpHidden: c.hidden })) }} />}
            {ds && reference && !adpRef && <ScopeStrip root={fidTree} shown={fidTicked} folded={folded} className={stripClass} onFold={onFold} onMove={onMove} behind={behind}
              onShown={(next) => animate(() => setPrefs({ scope: Array.from(next).concat(Array.from(ticked).filter((x) => !x.startsWith(FIDELITY_LEAF))) }))} />}
            {adp && adpRef && <ScopeStrip root={adpTree} shown={adpTicked} folded={folded} className={stripClass} onFold={onFold} onMove={onMove}
              onShown={(next) => animate(() => setPrefs({ adpHidden: next.has(LEAF_401K) ? [] : ADP_SOURCES.slice() }))}
              parts={{ hidden: pr.adpHidden, onChange: (c) => animate(() => setPrefs({ adpHidden: c.ticked.has(LEAF_401K) ? c.hidden : ADP_SOURCES.slice() })) }} />}
            <div className={`hidden flex-1 sm:block ${have ? 'lg:hidden' : ''}`} />
            {/* one gap everywhere (owner 2026-11-24: consistent): 20 px of air between the logo, the accounts strip and each
                icon. A .tb box is 36 px around an 18 px icon (9 px each side), so icons sit 2 px apart and the group, which
                always starts with an icon (a newer script is told under 👀, ScriptUpdateBubble), starts 9 px early */}
            <div id="nav-buttons" className={`slide-wrap nav-fold ${menuOpen ? 'open' : ''}`} inert={phone && !menuOpen}><div className="slide-inner">
            <div className="flex w-full items-center justify-evenly gap-0.5 sm:-ml-[9px] sm:w-auto sm:justify-end">
              {/* 👀, the language and the theme are the icon switches of ui/IconButtons.tsx, drawn in ⚙️ Settings too */}
              <WatchButton userscript={userscript} />
              {/* ☁️ only until Google is connected, like 🚀; disconnecting lives in ⚙️ Settings (owner 2026-11-23) */}
              {settled && !g.connected && <button type="button" className="tb" data-google disabled={g.busy || !cfg.clientId}
                title={googleTitle} aria-label={googleTitle}
                onClick={() => void connectGoogle()}>{g.busy ? '⏳' : '☁️'}</button>}
              {/* 🚀 only while something needs setup; afterwards Get started lives in ⚙️ Settings (owner 2026-11-23) */}
              {settled && !done && <button type="button" className="tb" title={t('Get started: the setup steps')} aria-label={t('Get started: the setup steps')} onClick={openSetup} data-get-started-button>🚀</button>}
              {/* order (owner 2026-12-05: "switch on navbar settings and guide icons"): the Guide (pattern in-app-guide), settings, language, then the theme last on the right */}
              <GuideButton open={guideOpen} onOpen={openGuideAsLeft} />
              <button type="button" className={`tb ${showSettings ? 'on' : ''}`} title={t('Settings')} aria-label={t('Settings')} aria-expanded={showSettings} aria-controls="settings-wrap" data-panel-button="settings" onClick={toggleSettings}>⚙️</button>
              <LangButton />
              {phone ? <Slot slot={themeAway} /> : <ThemeButton theme={theme} />}
            </div>
            </div></div>
          </header>
          {phone && <Traveler away={menuOpen} home={themeHome} target={themeAway}><ThemeButton theme={theme} /></Traveler>}
          {/* a newer script: a message under 👀 that stays until it is installed (ui/ScriptUpdateBubble.tsx) */}
          <ScriptUpdateBubble installed={userscript} served={APP_VERSION} />
          {/* the 🔔 popups lie over the right end of the navbar (ui/Notices.tsx) */}
          <Notices />
          </div>
      </div></div>
      {/* ⚙️ Settings slide down OVER the page under the navbar (owner 2026-12-03: "do not move whole page content when we
          open settings"): the tabs and the cards stay put (ui/SlidePanel.tsx) */}
      {fundamentals.p && <Suspense fallback={null}><FundamentalsHost /></Suspense>}
      {(guideOpen || guideAsked) && <Suspense fallback={null}><Guide open={guideOpen} onClose={closeGuide} /></Suspense>}
      <SlidePanel id="settings-wrap" open={showSettings} title={`⚙️ ${t('Settings')}`} onClose={closeSettings} tools={<Suspense fallback={null}><SettingsTools /></Suspense>}>
        <div onKeyDown={onSettingsKey}>
          <ErrorBoundary resetKey="settings">
            <Suspense fallback={null}><SettingsPanel userscript={userscript} done={done} fresh={!setupStarted(state)} expand={expandSetup} theme={theme} scope={auditScope} /></Suspense>
          </ErrorBoundary>
        </div>
      </SlidePanel>
      {/* the page scrolls in this box; its own scrollbar is hidden and ours runs in the middle of the gutter right of the
          cards (and left of them if chosen), like the bars of the tables, for the seconds chosen in ⚙️ Settings (owner
          2026-12-03: "vertical scroll is hiding too fast and its not in a mid of here", "our configuration should be
          applied to the whole site and all its pages"); the browser's own bar stood at the window's edge and a Mac hid it
          after a second. The cards end on the navbar's line, the frame of the bars is the tabs panel.
          `relative`: an absolute child (an sr-only word) with no positioned parent is placed against the document, not
          clipped by this box, and the whole window then scrolls past the footer into a blank screen (owner 2026-12-21) */}
      <div ref={scrollBox} className={`relative ${flow ? 'flex-none px-4' : 'scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-4 lg:px-6'}`} data-scroll>
          {/* the page tabs get a panel of their own under the navbar, in its look (owner 2026-11-24: "lets add same panel as
              our navbar, but it will contains only tabs"): the tabs on the left, our read time on the right ("As of": Fidelity's
              own keeps the page load time after Refresh Positions); the gap above is the gutter, like between the cards, and it is
              as tall as the navbar (owner 2026-11-25): the tabs are as tall as the navbar buttons (.tb, 2.25rem) */}
          {/* it lives in the scrolling part and sticks to its top with the gutter above it, so the tabs never scroll away; the
              open ⚙️ Settings lie over it (owner 2026-11-27: "settings menu should appeared above tabs panel, not below") */}
          {have && (
            <div ref={tabsBox} className={`tabs-fade ${Z.tabs} bg-slate-100 dark:bg-slate-950 ${flow ? 'relative' : 'sticky top-0'} ${low && lined ? 'pt-1' : `lg:pt-6 ${lined ? 'pt-2' : 'pt-4'}`}`} data-tabs-wrap>
            {/* squashed above the scrolled Positions rows: the line of the pages in place of the panel; on a phone held sideways it
                stays over the open panel too, to fold it again */}
            {lined && <TabLine tabs={tabList} open={open} name={tabName} onPick={(tab) => (tab === open ? setHeld(flat) : pick(tab))} />}
            <div className={`flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-2xl border border-slate-200 bg-white px-[var(--panel-pad-x)] py-2 dark:border-slate-700 dark:bg-slate-900 ${flat ? 'hidden' : 'flex'}`} data-tabs-panel>
              {/* 🔍 Screens stands after Summary and the merge switch after the word Positions (owner 2026-12-14; merge stood
                  before it since 2026-11-27), both outside the tablist in the code: a tablist holds only tabs and its arrow keys
                  move between them (the tablist leaves no box, so all lie in one row and `order` places them, app/tab-order.ts);
                  merge is always drawn (dimmed with one account or on another tab), so the panel never moves */}
              {/* the pages carry their source's name since 2026-11-29 and more sources come: on a narrow screen the row
                  scrolls sideways in the strip the accounts use (fading side, ‹ ›) and keeps the open page in view */}
              <EdgeScrollRow label={t('Pages')} items="[data-main-tab]" prevLabel={t('Previous pages')} nextLabel={t('Next pages')} reveal="[aria-selected=true]" revealKey={tabsRevealKey(open, tabList.map(tabName), flat)} className="-my-0.5 flex-auto">
              <div className="flex flex-none items-center gap-x-4 whitespace-nowrap lg:gap-x-6">
                {/* WAI-ARIA tabs: only the chosen tab is in the Tab order, Left and Right (Home, End) choose the next one */}
                <div className="contents text-sm leading-none lg:text-base" role="tablist" aria-label={t('Pages')} onKeyDown={onTabKey}>
                  {/* the tabs keep the table's order (app/pages.ts); 🔍 follows the first tab, merge follows Positions */}
                  {tabList.map((tab, i) => (
                    <button key={tab} id={`tab-${tab}`} type="button" role="tab" aria-selected={open === tab} aria-controls={TAB_PANEL} tabIndex={open === tab || (open === null && i === 0) ? 0 : -1}
                      className={`main-tab flex h-9 items-center ${open === tab ? 'on' : ''}`} style={{ order: tabOrder(i) }} onClick={() => pick(tab)} data-main-tab={tab}>
                      {tab === 'positions' && shown && !reference ? <TabText name={tabName(tab)} shown={pickAlias(shown.screens, shown.op, t)} /> : tabName(tab)}
                    </button>
                  ))}
                </div>
                {/* 🔍 right before the word Positions, as far from it as merge is after it (owner 2026-12-14: "its related to
                    positions", "its not something separate"): -mr-4 (-mr-6 on lg) cancels the gap to Positions, so the 18 px
                    icon in its 26 px box sits 4 px from the word, the mirror of merge; -ml-1 keeps the gutter from Summary */}
                <ScreensButton open={showScreens} onToggle={toggleScreens} className="!w-[26px] -ml-1 -mr-4 lg:-mr-6" style={{ order: screensOrder(tabList.indexOf('positions')) }} />
                {/* right after the word Positions (owner 2026-12-14): the icon sits 4 px after the word it belongs to, and the
                    diamond, which touches its box only with its tip, 3 px closer to the next tab than the gutter, to look as far
                    as the other tabs (owner 2026-12-06: "inconsistent spacing") */}
                {tabList.indexOf('positions') >= 0 && <MergeButton accounts={shownAccounts.length} here={open === 'positions'} open={() => pick('positions')} className="!w-[26px] -ml-4 -mr-[7px] lg:-ml-6" style={{ order: mergeOrder(tabList.indexOf('positions')) }} />}
              </div>
              </EdgeScrollRow>
              {/* on a phone "As of" and C | S stand on one line of their own under the pages, in the middle (owner 2026-11-29) */}
              <div className="ml-auto flex items-center gap-x-6 max-sm:basis-full max-sm:justify-center" data-as-of-line>
                <AsOf text={asOf ? t('As of {at}', { at: readTime(asOf.at, language) }) : ''} tip={asOfTitle} late={lateCheck} />
                {/* Combined | Separate of the Summary with both sources, right after As of (owner 2026-12-06) */}
                {switchSlot !== 'none' && (
                  <div className={`contents ${switchSlot === 'held' ? 'invisible' : ''}`} inert={switchSlot === 'held'}>
                    <SummaryViewSwitch have={{ fidelity: !!ds && accounts.length > 0, k401: facts.k401 && !!adp }} />
                  </div>
                )}
              </div>
            </div>
            {/* 🔍 Screens slide down under the tabs panel and over the cards, so 🔍 stays in sight to close them again; the
                negative margins undo the page gutter, the panel brings its own */}
            <div className="-mx-4 lg:-mx-6"><ScreensPanel open={showScreens && !flat} rating={open === 'rating'} onClose={() => setShowScreens(false)} /></div>
            </div>
          )}

        {/* what is wrong with the data and with Google (a lost sign-in says "press ☁️", and ☁️ is back in the navbar) */}
        {[error, g.error].filter((m): m is string => !!m).map((m, i) => <Banner key={i}>{m}</Banner>)}
        {/* the spreadsheet handed over waits for Allow on the Fidelity panel (userscript/pin.ts): says where to confirm, until it is done */}
        {pin && <Banner>{pin.waiting === 'ask'
          ? t('The script writes nothing to spreadsheet {tail} until you press Allow on its panel in a Fidelity tab (bottom right).', { tail: pin.tail })
          : t('Spreadsheet {tail} was declined on the script panel in a Fidelity tab: nothing is written to it. Press Allow there, or put your sheet back in ⚙️ Settings.', { tail: pin.tail })}</Banner>}

        {/* no data: nothing here (owner 2026-11-23: a "no data yet" card is useless), 🚀 in the navbar leads to the setup;
            the notifications map shows with or without data (a first setup has notices too) */}
        {have || view.kind === 'notices' ? (
          // clip: the padding under the last card's slot hangs below the page's end (PAGE_END in ui/CardRow.tsx) and the box would
          // still scroll over it, so the last card stopped two gutters above the window's bottom, not one (owner 2026-12-21). Not
          // where the whole page scrolls: the footer after it takes that room, and inside a clip Chrome counts a part kept in its
          // place while the parts above grow as a jump
          <div className={`flex flex-col ${flow ? '' : 'overflow-y-clip'}`}>
            {/* the cards start one gutter below the tabs panel */}
            <main id={TAB_PANEL} role="tabpanel" aria-labelledby={open ? `tab-${open}` : undefined} aria-label={open ? undefined : view.kind === 'notices' ? t('Notifications map') : t('Site map')} className={`flex flex-col ${low && lined ? 'pt-1' : 'pt-4 lg:pt-6'}`} data-tab={open ?? view.kind} data-view={view.kind}>
              <ErrorBoundary resetKey={`${ds?.builtAt ?? ''}|${adp?.at ?? ''}|${view.kind}|${open ?? ''}`}>
              <PageSwitch kind={view.kind} page={page} reference={reference} ds={ds} adp={adp} txns={txns} tree={tree} accounts={accounts} refAccounts={refAccounts} facts={facts}
                taxYearsRead={taxYearsRead} closedBy={closedBy} adpHidden={pr.adpHidden} title={title} fidelityTitle={fidelityTitle} refTitle={refTitle} one={one} today={today} tabs={tabs} flat={flat} onAsk={onAsk} />
              </ErrorBoundary>
            </main>
          </div>
        ) : firstReadWaits(g.busy, have, view.kind) ? (
          // the first read of the sheet runs and nothing is stored yet: the approved loading look, not a blank page
          <div className="relative mt-4 min-h-48 flex-1 lg:mt-6" data-first-read><FrameLoading state="loading" text={t('Reading your spreadsheet…')} /></div>
        ) : null}
      </div>
      {/* always in sight (owner 2026-11-23), also where the whole page scrolls: there it sticks to the bottom */}
      <footer ref={footer} className={`footer-fade flex min-h-4 shrink-0 items-center justify-center px-4 text-center text-[0.625rem] leading-tight text-slate-600 dark:text-slate-400 lg:min-h-6 lg:px-6 ${flow ? 'sticky bottom-0 z-10 bg-slate-100 dark:bg-slate-950' : 'relative'}`}>
        <a href="https://github.com/daggerok/accounts" target="_blank" rel="noreferrer" className="shrink-0 whitespace-nowrap underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200">daggerok &copy; {year}</a>
        {/* the site map next to the copyright, and only here (owner 2026-12-03; 2026-12-05: "site map should be only in
            footer"): every page, the notifications map, and the pages of before the tree kept to compare */}
        <span aria-hidden className="mx-1.5">·</span>
        <a href="#sitemap" className="shrink-0 whitespace-nowrap underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200" data-sitemap-link>{t('Site map')}</a>
        {/* the licences of the company logos ask for their authors to be named: one page of the Stocks feed */}
        <span aria-hidden className="mx-1.5">·</span>
        <a href={LOGOS_CREDITS_URL} target="_blank" rel="noreferrer" className="shrink-0 whitespace-nowrap underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200" data-logo-credits>{t('Logo credits')}</a>
        {/* on a reference copy: what it is and its new page (ui/SiteMap.tsx), on the same line */}
        {refPage && <><span aria-hidden className="mx-1.5">·</span><ReferenceNote name={referenceName(refPage.tab)} page={refPage.page} scope={refPage.source} /></>}
      </footer>
      {/* the page's own scrollbar in the gutters (see the scrolling box above); on a phone the whole page scrolls instead */}
      {!flow && <GutterScrollbars box={scrollBox} frame={tabsBox} />}
    </div>
  );
}

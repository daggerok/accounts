/// <reference lib="esnext" />
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Account } from '../../shared/model';
import { localToday, moveChip, orderAccounts } from '../app/derive';
import { ADP_SOURCES } from '../app/adp-sources';
import { FIDELITY_LEAF, LEAF_401K, ROOT, buildTree, leafNodes, scopeOf, scopeTitle, scopeWord, shownLeaves, tickedOf, toggleFolded, treeWords } from '../app/scope-tree';
import { adpHistory, autoWatch, dataset, loginSaved, sheetPin, transactions, watchChosen, watching, workforce } from '../app/data';
import { connectGoogle, sheets } from '../app/google';
import { lang, t } from '../app/i18n';
import { prefs, setPrefs } from '../app/prefs';
import { REFERENCE_PAGES, oldestRead, openPage, pageFacts, pageName, referenceName, referenceSource, referenceTabs, shownPages, type Page, type Read, type RefTab } from '../app/pages';
import { userscriptVersion } from '../app/status';
import { rovingIndex } from '../app/focus';
import { pageFlows, squashed } from '../app/squash';
import { taxYears } from '../app/taxes-page';
import { hasPay } from '../app/pay-taxes';
import { APP_VERSION } from '../app/version';
import { ScriptUpdateBubble } from './ScriptUpdateBubble';
import { loadConfig } from '../../shared/sheets/gis';
import { AdpSummary } from './AdpSummary';
import { GuideButton, LangButton, MergeButton, ThemeButton, WatchButton } from './IconButtons';
import { Banner } from './Banner';
import { ErrorBoundary } from './ErrorBoundary';
import { laterThisSession, saidLater, setupDone, setupStarted, setupState } from './GetStarted';
import { Logo } from './Logo';
import { MenuToggle, Slot, Traveler } from './MobileMenu';
import { Notices } from './Notices';
import { Positions } from './Positions';
import { ScopeStrip } from './ScopeStrip';
import { EdgeScrollRow } from './EdgeScrollRow';
import { SlidePanel } from './SlidePanel';
import { TabLine } from './TabLine';
import { Summary } from './Summary';
import { animate } from './animate';
import { readTime } from '../app/format';
import { CHECK_SETS, behindAccounts, checkedOf, isLate } from '../app/read-age';
import { GutterScrollbars } from './GutterScrollbars';
import { ScopeSummary } from './ScopeSummary';
import { SummaryViewSwitch } from './SummaryViewSwitch';
import { useUserscriptVersion } from './useUserscriptVersion';
import { ReferenceNote, SiteMap } from './SiteMap';
import { goPage, goReference, useRoute } from './useRoute';
import { usePrefs, useStore, useStorePick } from './useStore';
import { useTheme } from './useTheme';
import { PHONE_QUERY, useMedia } from './useMedia';
import { useSweepNotice } from './useSweepNotice';
import { Z } from './layers';
import { lazyPage } from './lazyPage';

// Summary and Positions come with the app; the other pages, the Guide and ⚙️ Settings are chunks of their own, loaded the
// first time they are shown (review PERF1, 2026-12-08: one 975 KB file was parsed before the first paint)
const Activity = lazyPage(() => import('./Activity').then((m) => m.Activity));
const AdpActivity = lazyPage(() => import('./AdpActivity').then((m) => m.AdpActivity));
const Reports = lazyPage(() => import('./Reports').then((m) => m.Reports));
const Taxes = lazyPage(() => import('./Taxes').then((m) => m.Taxes));
const PayTaxes = lazyPage(() => import('./PayTaxes').then((m) => m.PayTaxes));
const NoticesMap = lazyPage(() => import('./NoticesMap').then((m) => m.NoticesMap));
const Guide = lazyPage(() => import('./Guide').then((m) => m.Guide));
const SettingsPanel = lazyPage(() => import('./SettingsPanel').then((m) => m.SettingsPanel));
const SettingsTools = lazyPage(() => import('./SettingsPanel').then((m) => m.SettingsTools));

const TAB_PANEL = 'main-tabpanel';

// open or closed panels are remembered per browser (twitter: `${PREFIX}-panel-setup`)
const PANEL_KEY = 'accounts-panel-settings';
const panelOpen = (): boolean => { try { return localStorage.getItem(PANEL_KEY) === 'open'; } catch { return false; } };
// one empty list for no data, so the screens below see the same accounts from draw to draw
const NO_ACCOUNTS: Account[] = [];
/** the Fidelity accounts among some leaves, in the owner's order (no leaf of Fidelity: none) */
const accountsOf = (accounts: Account[], leaves: ReadonlySet<string>): Account[] => accounts.filter((a) => leaves.has(`${FIDELITY_LEAF}${a.number}`));

export function App() {
  const theme = useTheme();
  const language = useStore(lang);
  const pr = usePrefs('accountOrder', 'adpHidden', 'collapsed', 'groupOrder', 'scope', 'tab');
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
  const ds = useMemo(() => (rawDs ? orderAccounts(rawDs, pr.accountOrder, pr.groupOrder) : null), [rawDs, pr.accountOrder, pr.groupOrder]);
  // the take profit notice of the Sweeps over every held position, on any page (app/sweep-notice.ts)
  useSweepNotice(rawDs);
  // a browser with only the 401k (or only the Workforce pay) read shows it too (the scope tree plan: "a 401k-only browser works")
  const have = !!ds || !!adp || pay;
  // the scope tree of what is read (owner 2026-12-03: "All group ... two other sub groups: Fidelity and ADP"), the strip's
  // words in the chosen language; the kept scope as ticked leaves (app/scope-tree.ts)
  const words = useMemo(() => treeWords(), [language]);
  const k401 = !!adp;
  // All -> ADP -> 401k, Work once the Workforce pay is read (the plan: "with Workforce pay it becomes ADP -> 401k, Pay")
  const tree = useMemo(() => buildTree({ fidelity: ds?.accounts ?? NO_ACCOUNTS, k401, pay }, words), [ds, k401, pay, words]);
  const ticked = useMemo(() => tickedOf(tree, pr.scope), [tree, pr.scope]);
  // the audit in ⚙️ Settings follows the same boxes (ui/ActionAudit.tsx)
  const auditScope = useMemo(() => ({ tree, ticked: Array.from(ticked) }), [tree, ticked]);
  const leaves = useMemo(() => shownLeaves(tree, ticked), [tree, ticked]);
  const leafKey = leaves.join(',');
  // the pages with data under the scope, in the table's order (app/pages.ts; owner 2026-12-03: "we will show only
  // available pages for certain acc"); the saved page is the wanted one, drawn while it has data, else the first one
  const facts = useMemo(() => pageFacts(leafNodes(tree, leaves)), [tree, leafKey]);
  const tabs = useMemo(() => shownPages(facts, { taxYears: taxYearsRead }), [facts, taxYearsRead]);
  // the page in the address (app/route.ts): a hash wins on load, a page click writes it, so Back works; a reference copy of
  // a page of before the tree and the site map are drawn by their address only, never saved
  const view = useRoute(pr.tab, scopeWord(tree, pr.scope));
  const refTabs = useMemo(() => referenceTabs({ fidelity: !!ds?.accounts.length, adp: k401, taxYears: taxYearsRead }), [ds, k401, taxYearsRead]);
  const reference: RefTab | null = view.kind === 'reference' ? view.tab : null;
  const page: Page | null = view.kind === 'page' ? openPage(pr.tab, tabs) : null;
  // what the tabs and the phone's line of pages show: the reference copies on a reference copy, else the pages of the tree
  const open: string | null = reference ?? page;
  const adpRef = !!reference && referenceSource(reference) === 'adp';
  const g = useStorePick(sheets, ['connected', 'busy', 'error', 'checked']);
  useStore(loginSaved);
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
  // 📖 the Guide: a modal window over everything (ui/Guide.tsx), not a slide-down panel; session UI, closed after a reload
  const [guideOpen, setGuideOpen] = useState(false);
  // the Guide's chunk loads the first time it is asked for, and the window stays mounted after, for its closing motion
  const [guideAsked, setGuideAsked] = useState(false);
  useEffect(() => { if (guideOpen) setGuideAsked(true); }, [guideOpen]);
  const closeGuide = useCallback(() => setGuideOpen(false), []);
  // a phone on Positions (owner 2026-11-27, after Fidelity's own app): once the rows are scrolled the navbar folds away
  // and the tabs panel is squashed into one line cut in pieces (ui/TabLine.tsx), so the table has the screen; the lit
  // piece is the open page. A tap on the other piece opens Summary, a tap on the lit one (or the rows back at their
  // top) brings everything back. Summary has no fold: its whole page scrolls (`flow` below)
  const [asked, setAsked] = useState(false);
  const [held, setHeld] = useState(false);
  const onAsk = useCallback((ask: 'squash' | 'open') => { setAsked(ask === 'squash'); if (ask === 'squash') setHeld(false); }, []);
  const autoOpened = useRef(false);
  const [expandSetup, setExpandSetup] = useState(0); // 🚀: open settings with Get started expanded
  const rememberPanel = (open: boolean) => { try { localStorage.setItem(PANEL_KEY, open ? 'open' : 'closed'); } catch { /* private window */ } };
  const done = setupDone(setupState(userscript));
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
      if (!setupStarted(setupState(userscriptVersion(document.documentElement))) && !saidLater()) { autoOpened.current = true; setShowSettings(true); }
    }, 1500);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => { if (done && autoOpened.current) { autoOpened.current = false; setShowSettings(false); } }, [done]);
  const closeSettings = () => { if (autoOpened.current && !done) laterThisSession(); autoOpened.current = false; rememberPanel(false); setShowSettings(false); };
  const toggleSettings = () => (showSettings ? closeSettings() : (rememberPanel(true), setShowSettings(true)));
  const openSetup = () => { setShowSettings(true); setExpandSetup((n) => n + 1); };
  // Enter in a setup field (owner 2026-11-23): the panel slides up and the app shows
  const onSettingsKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLElement).closest('[data-get-started]')) closeSettings();
  };

  // another page starts open
  useEffect(() => { setAsked(false); setHeld(false); }, [open, view.kind]);
  // the notifications map opened from ⚙️ Settings (or the phone menu) is seen at once: the panel and the menu make way
  useEffect(() => { if (view.kind === 'notices') { if (showSettings) closeSettings(); setMenuOpen(false); } }, [view.kind]);
  const flat = squashed({ phone, settings: showSettings, asked, held });
  // The phone's Summary (owner 2026-11-27: "content is clashing ... should push it upper as I scroll", "squash should
  // happen smoothly and ... next panel below must be absolutely visible in full"): the whole page scrolls there, so the
  // navbar and the tabs panel go up with the cards, pushed by them, and nothing slides under anything. The line of the
  // pages lies over the top of the page once the tabs panel has gone under it: at that moment the first card stands one
  // gutter below the line, whole. Positions and the Activity tables scroll in their own box instead, so their head stays
  // on top (app/squash.ts pageFlows)
  const flow = pageFlows(phone, open, have);
  const pageBox = useRef<HTMLDivElement>(null);
  const scrollBox = useRef<HTMLDivElement>(null);
  const tabsBox = useRef<HTMLDivElement>(null);
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = tabsBox.current;
    if (!flow || !el || typeof IntersectionObserver === 'undefined') { setPast(false); return undefined; }
    // the line's strip is 30 px tall: the tabs panel is "gone" when its bottom is above the strip's bottom
    const io = new IntersectionObserver((seen) => setPast(!seen[seen.length - 1]!.isIntersecting), { root: pageBox.current, rootMargin: '-30px 0px 0px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [flow]);
  // the navbar is clipped while it is folded and while it grows back (350 ms), never when it is open: its popups hang out
  const [clip, setClip] = useState(false);
  useEffect(() => {
    if (flat) { setClip(true); return undefined; }
    const timer = setTimeout(() => setClip(false), 380);
    return () => clearTimeout(timer);
  }, [flat]);
  // nothing ticked shows the same as everything ticked (owner 2026-11-24): the boxes stay clear, the numbers are all.
  // Kept from draw to draw: App still draws again on a status message of the script or a change of the saved choices it
  // reads (since review RE2 it no longer follows every Sheets log line or pill click), and a new list made Summary and
  // Positions work every number out again
  const shownSet = useMemo(() => new Set(leaves), [leafKey]);
  const accounts = useMemo(() => (ds ? accountsOf(ds.accounts, shownSet) : NO_ACCOUNTS), [ds, shownSet]);
  // a reference copy of a Fidelity page has its own strip of today: the Fidelity accounts only, the Fidelity part of the
  // same scope (the rest of the scope stays as it is)
  const fidTree = useMemo(() => buildTree({ fidelity: ds?.accounts ?? NO_ACCOUNTS }, { ...words, allShort: undefined }), [ds, words]);
  const fidTicked = useMemo(() => new Set(scopeOf(fidTree, ticked)), [fidTree, ticked]);
  const refAccounts = useMemo(() => (ds ? (fidTicked.size ? accountsOf(ds.accounts, fidTicked) : ds.accounts) : NO_ACCOUNTS), [ds, fidTicked]);
  // the reference copies of the ADP pages keep their strip of today: All sources and the money sources of the 401k
  const adpTree = useMemo(() => buildTree({ fidelity: NO_ACCOUNTS, k401: true }, { ...words, all: t('All sources'), allShort: undefined }), [words]);
  const adpTicked = useMemo(() => new Set(pr.adpHidden.length < ADP_SOURCES.length ? [LEAF_401K] : []), [pr.adpHidden]);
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
  // "As of X - checked Y" (review FT3): checked = the script's last look, written or found unchanged; amber when that
  // look is more than a day old, so a stopped script never passes for a quiet weekend
  const checkedLater = !!asOf?.checked && asOf.checked > asOf.at;
  const lateCheck = !!asOf?.checked && isLate(asOf.checked, Date.now());
  const readLine = (r: Read): string => (r.checked && r.checked > r.at ? t('{name}: {at}, checked {checked}', { name: r.name, at: readTime(r.at, language), checked: readTime(r.checked, language) }) : `${r.name}: ${readTime(r.at, language)}`);
  const asOfTitle = (reads.length > 1 ? reads.map(readLine) : []).concat(lateCheck ? [t('The script has not looked at the data for more than a day: is it running?')] : []).join('\n') || undefined;
  // accounts whose positions were read more than a day before the newest read (review FT4): marked on their chips
  const behind = useMemo(() => {
    const out = new Map<string, string>();
    if (ds) behindAccounts(ds).forEach((at, number) => out.set(number, readTime(at, language)));
    return out;
  }, [ds, language]);
  const year = new Date().getFullYear();
  const googleTitle = loadConfig().clientId ? t('Connect Google Sheets') : t('Google Sheets: set the Client ID first (🚀 Get started)');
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
  const today = localToday();
  const hintOf = (a: Account | null | undefined): string | undefined => (a ? [a.type, a.number].filter(Boolean).join(': ') : undefined);

  return (
    // the page is exactly one screen tall (owner 2026-11-23: the footer must always be visible): the navbar on top, the
    // footer in the bottom gutter, and only the part between them scrolls
    <div ref={pageBox} className={`flex h-dvh flex-col font-sans ${flow ? 'overflow-y-auto' : ''}`} data-page={flow ? 'flow' : 'fixed'}>
      {/* the line of the pages over the scrolled Summary of a phone: it takes no room, so its coming moves nothing */}
      {flow && (
        <div className={`sticky top-0 ${Z.over} h-0`} data-line-over={past ? 'shown' : 'hidden'}>
          <div className={`absolute inset-x-0 top-0 bg-slate-100 px-4 pt-2 transition-opacity duration-200 dark:bg-slate-950 ${past ? 'opacity-100' : 'pointer-events-none opacity-0'}`} inert={!past}>
            <TabLine tabs={tabList} open={open} name={tabName} onPick={(tab) => (tab === open ? pageBox.current?.scrollTo({ top: 0, behavior: 'smooth' }) : pick(tab))} />
          </div>
        </div>
      )}
      <div className={`nav-squash shrink-0 px-4 pt-4 lg:px-6 lg:pt-6 ${flat ? 'flat' : ''} ${clip ? 'clip' : ''}`} inert={flat} data-navbar={flat ? 'folded' : 'open'}><div>
          {/* mobile first: on a phone the logo takes its own row, centered, and the buttons spread over the full width
              below it (the mykplan-adp rule: wrapped rows are spread and centered, never hugging the left) */}
          {/* the navbar, the tabs panel and the cards share one inset (24 px, the card padding) and one corner (1rem), so the logo,
              the tabs and the card titles start on one line and the buttons, As of and ⤢ end on one (owner 2026-11-25) */}
          <div className="relative">
          {/* a phone: ☰, the logo and the theme button must share one row at 375 px, so the side padding and the gap are
              smaller there; its rows bring their own gap above (a folded row would still take the navbar's row gap) */}
          <header className="flex flex-wrap items-center gap-x-1 gap-y-0 rounded-2xl border border-slate-200 bg-white px-4 py-2 dark:border-slate-700 dark:bg-slate-900 sm:gap-x-5 sm:gap-y-2 sm:px-6">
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
              {settled && !g.connected && <button type="button" className="tb" data-google disabled={g.busy || !loadConfig().clientId}
                title={googleTitle} aria-label={googleTitle}
                onClick={() => void connectGoogle()}>{g.busy ? '⏳' : '☁️'}</button>}
              {/* 🚀 only while something needs setup; afterwards Get started lives in ⚙️ Settings (owner 2026-11-23) */}
              {settled && !done && <button type="button" className="tb" title={t('Get started: the setup steps')} aria-label={t('Get started: the setup steps')} onClick={openSetup} data-get-started-button>🚀</button>}
              {/* order (owner 2026-12-05: "switch on navbar settings and guide icons"): the Guide (pattern in-app-guide), settings, language, then the theme last on the right */}
              <GuideButton open={guideOpen} onOpen={() => setGuideOpen(true)} />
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
      {(guideOpen || guideAsked) && <Suspense fallback={null}><Guide open={guideOpen} onClose={closeGuide} /></Suspense>}
      <SlidePanel id="settings-wrap" open={showSettings} title={`⚙️ ${t('Settings')}`} onClose={closeSettings} tools={<Suspense fallback={null}><SettingsTools /></Suspense>}>
        <div onKeyDown={onSettingsKey}>
          <ErrorBoundary resetKey="settings">
            <Suspense fallback={null}><SettingsPanel userscript={userscript} done={done} fresh={!setupStarted(setupState(userscript))} expand={expandSetup} theme={theme} scope={auditScope} /></Suspense>
          </ErrorBoundary>
        </div>
      </SlidePanel>
      {/* the page scrolls in this box; its own scrollbar is hidden and ours runs in the middle of the gutter right of the
          cards (and left of them if chosen), like the bars of the tables, for the seconds chosen in ⚙️ Settings (owner
          2026-12-03: "vertical scroll is hiding too fast and its not in a mid of here", "our configuration should be
          applied to the whole site and all its pages"); the browser's own bar stood at the window's edge and a Mac hid it
          after a second. The cards end on the navbar's line, the frame of the bars is the tabs panel */}
      <div ref={scrollBox} className={flow ? 'flex-none px-4' : 'scrollbar-hidden min-h-0 flex-1 overflow-y-auto px-4 lg:px-6'} data-scroll>
          {/* the page tabs get a panel of their own under the navbar, in its look (owner 2026-11-24: "lets add same panel as
              our navbar, but it will contains only tabs"): the tabs on the left, our read time on the right ("As of": Fidelity's
              own keeps the page load time after Refresh Positions); the gap above is the gutter, like between the cards, and it is
              as tall as the navbar (owner 2026-11-25): the tabs are as tall as the navbar buttons (.tb, 2.25rem) */}
          {/* it lives in the scrolling part and sticks to its top with the gutter above it, so the tabs never scroll away; the
              open ⚙️ Settings lie over it (owner 2026-11-27: "settings menu should appeared above tabs panel, not below") */}
          {have && (
            <div ref={tabsBox} className={`${Z.tabs} bg-slate-100 dark:bg-slate-950 lg:pt-6 ${flow ? 'relative' : 'sticky top-0'} ${flat ? 'pt-2' : 'pt-4'}`} data-tabs-wrap>
            {/* squashed above the scrolled Positions rows: the line of the pages in place of the panel */}
            {flat && <TabLine tabs={tabList} open={open} name={tabName} onPick={(tab) => (tab === open ? setHeld(true) : pick(tab))} />}
            <div className={`flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-2xl border border-slate-200 bg-white px-6 py-2 dark:border-slate-700 dark:bg-slate-900 ${flat ? 'hidden' : 'flex'}`} data-tabs-panel>
              {/* the merge switch stands before the word Positions (owner 2026-11-27; it followed the tab since 2026-11-25),
                  outside the tablist in the code: a tablist holds only tabs and its arrow keys move between them (the tablist
                  leaves no box, so the three lie in one row and `order` places them); it is always drawn (dimmed with one
                  account or on another tab), so the panel never moves */}
              {/* the pages carry their source's name since 2026-11-29 and more sources come: on a narrow screen the row
                  scrolls sideways in the strip the accounts use (fading side, ‹ ›) and keeps the open page in view */}
              <EdgeScrollRow label={t('Pages')} items="[data-main-tab]" prevLabel={t('Previous pages')} nextLabel={t('Next pages')} reveal="[aria-selected=true]" revealKey={open ?? ''} className="-my-0.5 flex-auto">
              <div className="flex flex-none items-center gap-x-4 whitespace-nowrap lg:gap-x-6">
                {/* WAI-ARIA tabs: only the chosen tab is in the Tab order, Left and Right (Home, End) choose the next one */}
                <div className="contents text-sm leading-none lg:text-base" role="tablist" aria-label={t('Pages')} onKeyDown={onTabKey}>
                  {/* the tabs keep the table's order (app/pages.ts); the merge switch takes place 2, right after Summary */}
                  {tabList.map((tab, i) => (
                    <button key={tab} id={`tab-${tab}`} type="button" role="tab" aria-selected={open === tab} aria-controls={TAB_PANEL} tabIndex={open === tab || (open === null && i === 0) ? 0 : -1}
                      className={`main-tab flex h-9 items-center ${open === tab ? 'on' : ''}`} style={{ order: i === 0 ? 1 : i + 2 }} onClick={() => pick(tab)} data-main-tab={tab}>{tabName(tab)}</button>
                  ))}
                </div>
                {/* drawn between Summary and Positions (owner 2026-11-27): the gap from Summary to the icon is the page
                    gutter (16 px, 24 px from lg), as between the tabs; the icon sits 4 px before the word it belongs to.
                    Its box is slim (26 px around the 18 px icon), so the margins place the icon itself; the diamond touches its box only
                    with its tip, so it sits 3 px closer to Summary than the gap to look as far as the other tabs (owner
                    2026-12-06: "inconsistent spacing") */}
                {tabList.indexOf('positions') >= 0 && <MergeButton accounts={shownAccounts.length} here={open === 'positions'} open={() => pick('positions')} className="order-2 !w-[26px] -ml-[7px] -mr-4 lg:-mr-6" />}
              </div>
              </EdgeScrollRow>
              {/* on a phone it stands on its own line under the pages, in the middle (owner 2026-11-29) */}
              <span className={`text-xs leading-none max-sm:basis-full max-sm:text-center ${lateCheck ? 'text-[var(--warn)]' : 'text-slate-500 dark:text-slate-400'}`} data-scope-title data-late={lateCheck || undefined}
                title={asOfTitle}>{asOf ? (checkedLater ? t('As of {at} - checked {checked}', { at: readTime(asOf.at, language), checked: readTime(asOf.checked!, language) }) : t('As of {at}', { at: readTime(asOf.at, language) })) : ''}</span>
              {/* Combined | Separate of the Summary with both sources, right after As of (owner 2026-12-06: As of, the pills, then the words) */}
              {page === 'summary' && <SummaryViewSwitch have={{ fidelity: !!ds && accounts.length > 0, k401: facts.k401 && !!adp }} />}
            </div>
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
          <div className="flex flex-col">
            {/* the cards start one gutter below the tabs panel */}
            <main id={TAB_PANEL} role="tabpanel" aria-labelledby={open ? `tab-${open}` : undefined} aria-label={open ? undefined : view.kind === 'notices' ? t('Notifications map') : t('Site map')} className="flex flex-col pt-4 lg:pt-6" data-tab={open ?? view.kind} data-view={view.kind}>
              <ErrorBoundary resetKey={`${ds?.builtAt ?? ''}|${adp?.at ?? ''}|${view.kind}|${open ?? ''}`}>
                {/* a page whose chunk is still coming shows nothing for that moment (the tabs and the footer stay) */}
                <Suspense fallback={null}>
                {view.kind === 'notices' ? <NoticesMap />
                  : view.kind === 'sitemap' ? <SiteMap root={tree} have={{ fidelity: !!ds?.accounts.length, adp: k401, taxYears: taxYearsRead }} />
                  : reference ? (
                    // a reference copy: the page exactly as it was before the tree, on the same data and settings
                    reference === 'adpSummary' ? (adp ? <AdpSummary store={adp} hidden={pr.adpHidden} today={today} /> : null)
                      : reference === 'adpActivity' ? (adp ? <AdpActivity store={adp} hidden={pr.adpHidden} today={today} /> : null)
                        : !ds || !refAccounts.length ? null
                          : reference === 'summary' ? <Summary ds={ds} accounts={refAccounts} title={refTitle} titleHint={hintOf(one)} today={today} />
                            : reference === 'activity' ? <Activity ds={ds} accounts={refAccounts} store={txns} today={today} />
                              : reference === 'reports' ? <Reports ds={ds} accounts={refAccounts} title={refTitle} today={today} />
                                : reference === 'taxes' ? <Taxes ds={ds} accounts={refAccounts} />
                                  : <Positions ds={ds} accounts={refAccounts} onAsk={onAsk} layout={flat} />
                  )
                  : page === 'summary' ? <ScopeSummary ds={ds} accounts={accounts} adp={facts.k401 ? adp : null} hidden={pr.adpHidden} title={title} fidelityTitle={fidelityTitle} titleHint={hintOf(one)} today={today} />
                    : page === 'activity' ? (
                      // under a mix the two tables one under the other, Fidelity first (the merged table is a later step)
                      <div className="flex flex-col gap-4 lg:gap-6" data-activity-stack>
                        {ds && accounts.length > 0 && <Activity ds={ds} accounts={accounts} store={txns} today={today} />}
                        {facts.k401 && adp && <AdpActivity store={adp} hidden={pr.adpHidden} today={today} />}
                      </div>
                    )
                      // Taxes: the Fidelity Taxes cards for the taxable accounts shown (with the pay as a fourth card under
                      // the Work leaf), or only the pay when the Work leaf is shown without them (app/pages.ts shownPages)
                      : page === 'taxes' ? (ds && accounts.length && facts.taxable && taxYearsRead ? <Taxes ds={ds} accounts={accounts} pay={facts.pay} /> : facts.pay ? <PayTaxes ds={ds} accounts={accounts} /> : null)
                        : !ds || !accounts.length ? null
                          : page === 'reports' ? <Reports ds={ds} accounts={accounts} title={fidelityTitle} today={today} />
                            : page === 'positions' ? <Positions ds={ds} accounts={accounts} onAsk={onAsk} layout={flat} /> : null}
                </Suspense>
              </ErrorBoundary>
            </main>
          </div>
        ) : null}
      </div>
      {/* always in sight (owner 2026-11-23), also where the whole page scrolls: there it sticks to the bottom */}
      <footer className={`flex min-h-4 shrink-0 items-center justify-center px-4 text-center text-[0.625rem] leading-tight text-slate-600 dark:text-slate-400 lg:min-h-6 lg:px-6 ${flow ? 'sticky bottom-0 z-10 bg-slate-100 dark:bg-slate-950' : ''}`}>
        <a href="https://github.com/daggerok/accounts" target="_blank" rel="noreferrer" className="shrink-0 whitespace-nowrap underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200">daggerok &copy; {year}</a>
        {/* the site map next to the copyright, and only here (owner 2026-12-03; 2026-12-05: "site map should be only in
            footer"): every page, the notifications map, and the pages of before the tree kept to compare */}
        <span aria-hidden className="mx-1.5">·</span>
        <a href="#sitemap" className="shrink-0 whitespace-nowrap underline decoration-dotted hover:text-slate-900 dark:hover:text-slate-200" data-sitemap-link>{t('Site map')}</a>
        {/* on a reference copy: what it is and its new page (ui/SiteMap.tsx), on the same line */}
        {refPage && <><span aria-hidden className="mx-1.5">·</span><ReferenceNote name={referenceName(refPage.tab)} page={refPage.page} scope={refPage.source} /></>}
      </footer>
      {/* the page's own scrollbar in the gutters (see the scrolling box above); on a phone the whole page scrolls instead */}
      {!flow && <GutterScrollbars box={scrollBox} frame={tabsBox} />}
    </div>
  );
}

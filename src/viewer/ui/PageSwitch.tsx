/// <reference lib="esnext" />
import { Suspense, useEffect, useRef, type ReactNode } from 'react';
import type { Account, Dataset } from '../../shared/model';
import type { AdpStore } from '../../shared/adp/mykplan';
import type { TxnStore } from '../../shared/transactions';
import { chainOf, RESERVE_VH } from '../app/page-chain';
import { pageName, playsPageFade } from '../app/page-motion';
import type { Page, RefTab } from '../app/pages';
import type { Prefs } from '../app/prefs';
import type { ScopeNode } from '../app/scope-tree';
import { AdpSummary } from './AdpSummary';
import { Positions } from './Positions';
import { ScopeSummary } from './ScopeSummary';
import { SiteMap } from './SiteMap';
import { Summary } from './Summary';
import { Activity, AdpActivity, Categories, Closed, DivAnalytics, DividendCalendar, DividendRating, FindTheDip, GrowthAnalytics, LookThrough, Metrics, NoticesMap, PayTaxes, preloadChain, QualityScreener, Reports, Taxes } from './lazyPages';

export interface PageSwitchProps {
  kind: 'page' | 'reference' | 'sitemap' | 'notices';
  page: Page | null;
  reference: RefTab | null;
  ds: Dataset | null;
  adp: AdpStore | null;
  txns: TxnStore | null;
  tree: ScopeNode;
  accounts: Account[];
  refAccounts: Account[];
  facts: { fidelity: boolean; taxable: boolean; roth: boolean; k401: boolean; pay: boolean };
  taxYearsRead: boolean;
  /** the numbers of the Fidelity accounts with closed positions (app/closed-page.ts) */
  closedBy: ReadonlySet<string>;
  adpHidden: Prefs['adpHidden'];
  title: string;
  fidelityTitle: string;
  refTitle: string;
  /** the one account shown, if any (its hint titles the Summary) */
  one: Account | null;
  today: string;
  /** the pages with data: Summary and Categories among them are drawn as one page */
  tabs: readonly Page[];
  flat: boolean;
  onAsk: (ask: 'squash' | 'open') => void;
}

const hintOf = (a: Account | null | undefined): string | undefined => (a ? [a.type, a.number].filter(Boolean).join(': ') : undefined);

/** the page that is open: the notifications map, the site map, a reference copy or a page of the tree (was a seven-level ternary in App; review RE5) */
export function PageSwitch(p: PageSwitchProps) {
  const { kind, page, reference, ds, adp, txns, accounts, refAccounts, facts, adpHidden, today } = p;
  // another page fades in with a light lift (index.css .page-in, still under reduced motion); it does not wait for data
  const parts = kind === 'page' && !reference && page ? chainOf(p.tabs) : [];
  const chained = page !== null && parts.indexOf(page) >= 0;
  // Summary and Categories are one page: the same name whichever tab is lit, so nothing fades, remounts or moves
  const name = chained ? 'page:chain' : pageName(kind, page, reference);
  const haveParts = parts.length > 1 && !!ds && accounts.length > 0;
  useEffect(() => { if (haveParts) preloadChain(); }, [haveParts]);
  const before = useRef<string | null>(null);
  const play = playsPageFade(before.current, name);
  useEffect(() => { before.current = name; }, [name]);
  // a page whose chunk is still coming shows nothing for that moment (the tabs and the footer stay)
  if (chained) {
    // each part is a section of the one page, drawn at once (each keeps the height of a screen while its chunk
    // comes, an empty room that is not drawn, so nothing below it jumps); a tab only scrolls here (ui/useChainScroll.ts)
    return (
      <div key={name} className={play ? 'flex flex-col page-in' : 'flex flex-col'} data-chain-page>
        {parts.map((id, i) => (
          <section key={id} data-chain={id} className={`flex flex-col has-[>[data-coming]]:invisible ${i > 0 ? 'mt-4 lg:mt-6' : ''}`}>
            <Suspense fallback={<div aria-hidden data-coming style={{ minHeight: `${RESERVE_VH}dvh` }} />}>{body(id)}</Suspense>
          </section>
        ))}
      </div>
    );
  }
  return <div key={name} className={play ? 'flex flex-col page-in' : 'flex flex-col'}><Suspense fallback={null}>{body(page)}</Suspense></div>;

  function body(page: Page | null): ReactNode {
    if (kind === 'notices') return <NoticesMap />;
    if (kind === 'sitemap') return <SiteMap root={p.tree} have={{ fidelity: !!ds?.accounts.length, adp: !!adp, taxYears: p.taxYearsRead, closed: p.closedBy }} />;
    if (reference) {
      // a reference copy: the page exactly as it was before the tree, on the same data and settings
      if (reference === 'adpSummary') return adp ? <AdpSummary store={adp} hidden={adpHidden} today={today} /> : null;
      if (reference === 'adpActivity') return adp ? <AdpActivity store={adp} hidden={adpHidden} today={today} /> : null;
      if (!ds || !refAccounts.length) return null;
      if (reference === 'summary') return <Summary ds={ds} accounts={refAccounts} title={p.refTitle} titleHint={hintOf(p.one)} today={today} />;
      if (reference === 'activity') return <Activity ds={ds} accounts={refAccounts} store={txns} today={today} />;
      if (reference === 'reports') return <Reports ds={ds} accounts={refAccounts} title={p.refTitle} today={today} />;
      if (reference === 'taxes') return <Taxes ds={ds} accounts={refAccounts} today={today} />;
      return <Positions ds={ds} accounts={refAccounts} onAsk={p.onAsk} folded={p.flat} />;
    }
    if (page === 'summary') return <ScopeSummary ds={ds} accounts={accounts} adp={facts.k401 ? adp : null} hidden={adpHidden} title={p.title} fidelityTitle={p.fidelityTitle} titleHint={hintOf(p.one)} today={today} />;
    if (page === 'dividends') return ds && accounts.length > 0 ? <DivAnalytics ds={ds} accounts={accounts} store={txns} today={today} /> : null;
    if (page === 'calendar') return ds && accounts.length > 0 ? <DividendCalendar ds={ds} accounts={accounts} store={txns} today={today} /> : null;
    if (page === 'dip') return ds && accounts.length > 0 ? <FindTheDip ds={ds} accounts={accounts} store={txns} /> : null;
    if (page === 'defunds') return ds && accounts.length > 0 ? <LookThrough ds={ds} accounts={accounts} /> : null;
    if (page === 'quality') return <QualityScreener />;
    if (page === 'rating') return <DividendRating />;
    if (page === 'metrics') return ds && accounts.length > 0 ? <Metrics ds={ds} accounts={accounts} store={txns} /> : null;
    if (page === 'growth') return ds && accounts.length > 0 ? <GrowthAnalytics ds={ds} accounts={accounts} store={txns} /> : null;
    if (page === 'activity') {
      // under a mix the two tables one under the other, Fidelity first (the merged table is a later step)
      return (
        <div className="flex flex-col gap-4 lg:gap-6" data-activity-stack>
          {ds && accounts.length > 0 && <Activity ds={ds} accounts={accounts} store={txns} today={today} />}
          {facts.k401 && adp && <AdpActivity store={adp} hidden={adpHidden} today={today} />}
        </div>
      );
    }
    // Taxes: the Fidelity Taxes cards for the taxable accounts shown (with the pay as a fourth card under the Work leaf),
    // or only the pay when the Work leaf is shown without them (app/pages.ts shownPages)
    if (page === 'taxes') return ds && accounts.length && facts.taxable && p.taxYearsRead ? <Taxes ds={ds} accounts={accounts} pay={facts.pay} today={today} /> : facts.pay ? <PayTaxes ds={ds} accounts={accounts} today={today} /> : null;
    if (!ds || !accounts.length) return null;
    if (page === 'reports') return <Reports ds={ds} accounts={accounts} title={p.fidelityTitle} today={today} />;
    if (page === 'categories') return <Categories ds={ds} accounts={accounts} today={today} />;
    if (page === 'closed') return <Closed accounts={accounts} positions={ds.positions} today={today} />;
    if (page === 'positions') return <Positions ds={ds} accounts={accounts} onAsk={p.onAsk} folded={p.flat} />;
    return null;
  }
}

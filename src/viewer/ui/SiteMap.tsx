/// <reference lib="esnext" />
import { useMemo } from 'react';
import { pageName, referenceName, type Page } from '../app/pages';
import { hashOf } from '../app/route';
import { mapPages, mapReferences } from '../app/sitemap';
import type { ScopeNode, ScopeWord } from '../app/scope-tree';
import { t } from '../app/i18n';
import { Card } from './Card';

// The site map at #sitemap (owner 2026-12-03: "requirement for site map and having previous pages versions backup in this
// sitemap should remain, just in case we will want to check and compare your new calculations with our newly created
// pages"): the pages of the tree with the scopes they have data under, and the reference copies of the seven pages of
// before the tree, each with the new page to compare it with; the notifications map (#notices) has its own line under the
// pages. Plain links: the address opens the page (ui/useRoute.ts)
const LINK = 'underline decoration-dotted underline-offset-2 hover:decoration-solid';
const SUB = 'text-xs text-muted';

const scopeName = (w: ScopeWord): string => ({ all: t('All'), fidelity: t('Fidelity'), adp: t('ADP') })[w];
const shownWhen = (p: Page): string => ({
  summary: t('Shown for any account: the balance, the accounts and the cards of what is ticked'),
  positions: t('Shown for Fidelity accounts: the positions held'),
  categories: t('Shown for Fidelity accounts: the holdings grouped by sector or security type, with the gain and the share of each'),
  closed: t('Shown for Fidelity accounts with closed positions: what you sold, with its lots'),
  activity: t('Shown for Fidelity transactions or the 401k history'),
  dividends: t('Shown for Fidelity accounts: the yield, the dividends received and the payments to come, worked out from the positions and the transactions history'),
  calendar: t('Shown for Fidelity accounts: a year of dividends by month, declared, estimated and received, and a month as a calendar or a list, worked out from the positions and the transactions history'),
  rating: t('Shown for Fidelity accounts: every dividend-paying stock of the Stocks app judged by the criteria of your screens as a rating from 0 to 100, with the breakdown by criterion and editable thresholds'),
  metrics: t('Shown for Fidelity accounts: the portfolio\'s time-weighted return, P/E, beta, Sharpe and Sortino ratios, worked out from the balance history, the positions and the betas the app already has'),
  quality: t('Shown for Fidelity accounts: every company of the Stocks app judged by the quality criteria of Buffett and Munger, with ready filters, a breakdown and a guide'),
  dip: t('Shown for Fidelity accounts: the held securities against the 10, 50, 100 and 200 day averages of their daily close, the lowest first, worked out from the closes the app already stores'),
  defunds: t('Shown for Fidelity accounts: your funds expanded into their companies from the published holdings of the 29 ETF brands, with the share of each company, the overlap of the funds and the sectors'),
  growth: t('Shown for Fidelity accounts: the balance against the money put in, the growth, the return of each year and the map of the holdings, worked out from the balance history and the positions'),
  reports: t('Shown for Fidelity accounts: Watchlist, Investments, Dividends, DRIPs'),
  taxes: t('Shown for a taxable Fidelity account once its tax summary is read, and for the ADP Workforce pay'),
  salary: t('Shown for ADP Workforce, once it is read'),
})[p];

export function SiteMap({ root, have }: { root: ScopeNode; have: { fidelity: boolean; adp: boolean; taxYears: boolean; closed?: ReadonlySet<string> } }) {
  const pages = useMemo(() => mapPages(root, have), [root, have.taxYears, have.closed]);
  const refs = useMemo(() => mapReferences(have), [have.fidelity, have.adp, have.taxYears]);
  return (
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6" data-sitemap>
      <Card id="sitemap-pages" titleHint={t('Every page of the app, under which accounts it has data and when it is shown. Click to open')} title={t('Pages')}>
        <ul className="flex flex-col gap-3 text-sm">
          {pages.map(({ page, scopes }) => (
            <li key={page} data-map-page={page}>
              <a className={`font-medium ${LINK}`} href={hashOf({ kind: 'page', page, scope: null })}>{pageName(page)}</a>
              <span className={`${SUB} ml-3`}>{scopes.map((w, i) => <span key={w}>{i > 0 && ' · '}<a className={LINK} href={hashOf({ kind: 'page', page, scope: w })} title={hashOf({ kind: 'page', page, scope: w })}>{scopeName(w)}</a></span>)}</span>
              <div className={SUB}>{shownWhen(page)}</div>
            </li>
          ))}
          {/* the notifications map (owner 2026-12-05): not a page of the tree, so no scopes; also in ⚙️ Settings under 🔔 */}
          <li className="border-t border-slate-100 pt-3 dark:border-slate-800" data-map-notices>
            <a className={`font-medium ${LINK}`} href={hashOf({ kind: 'notices' })}>{t('Notifications map')}</a>
            <div className={SUB}>{t('The last notification of each kind, kept even while the popups are off')}</div>
          </li>
        </ul>
      </Card>
      <Card id="sitemap-reference" titleHint={t('The pages as they were before the new navigation, to compare the numbers of the new pages with')} title={t('Reference copies')}>
        <p className={SUB}>{t('The pages as they were before the new navigation, kept to compare the numbers of the new pages with them')}</p>
        <ul className="flex flex-col gap-3 text-sm">
          {refs.map((r) => (
            <li key={r.tab} data-map-reference={r.tab}>
              {r.has
                ? <a className={`font-medium ${LINK}`} href={hashOf({ kind: 'reference', tab: r.tab })}>{referenceName(r.tab)}</a>
                : <span className="font-medium text-slate-400 dark:text-slate-500">{referenceName(r.tab)}</span>}
              <span className={`${SUB} ml-3`}>{r.has
                ? <>{t('compare with')} <a className={LINK} href={hashOf({ kind: 'page', page: r.page, scope: r.scope })}>{pageName(r.page)} · {scopeName(r.scope)}</a></>
                : t('no data read yet')}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/**
 * What a reference copy is, in the footer after the site map link (owner 2026-12-05 after PR 448: a line of its own under
 * the tabs moved the cards down (the owner saw broken spacing) and its "Open the new page" puzzled; "site map should be only
 * in footer"): "Reference copy" and the page of the tree it is compared with, a plain link in the same tab. One line that
 * cuts its end on a narrow screen, so the footer keeps its height and the cards stand as on the page it copies
 */
export function ReferenceNote({ name, page, scope }: { name: string; page: Page; scope: ScopeWord }) {
  const target = `${pageName(page)} · ${scopeName(scope)}`;
  return (
    <span className="min-w-0 truncate" title={t('Reference copy of {page}: the page as it was before the new navigation', { page: name })} data-reference-note>
      {t('Reference copy')} · <a className={LINK} href={hashOf({ kind: 'page', page, scope })} title={t('The new page: {page}', { page: target })} data-reference-new>{target}</a>
    </span>
  );
}

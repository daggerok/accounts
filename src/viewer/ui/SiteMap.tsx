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
const SUB = 'text-xs text-slate-500 dark:text-slate-400';

const scopeName = (w: ScopeWord): string => ({ all: t('All'), fidelity: t('Fidelity'), adp: t('ADP') })[w];
const shownWhen = (p: Page): string => ({
  summary: t('Shown for any account: the balance, the accounts and the cards of what is ticked'),
  positions: t('Shown for Fidelity accounts: the positions held'),
  activity: t('Shown for Fidelity transactions or the 401k history'),
  reports: t('Shown for Fidelity accounts: Watchlist, Investments, Dividends, DRIPs'),
  taxes: t('Shown for a taxable Fidelity account once its tax summary is read, and for the ADP Workforce pay'),
  salary: t('Shown for ADP Workforce, once it is read'),
})[p];

export function SiteMap({ root, have }: { root: ScopeNode; have: { fidelity: boolean; adp: boolean; taxYears: boolean } }) {
  const pages = useMemo(() => mapPages(root, have), [root, have.taxYears]);
  const refs = useMemo(() => mapReferences(have), [have.fidelity, have.adp, have.taxYears]);
  return (
    <div className="-mb-4 gap-4 md:columns-2 lg:-mb-6 lg:gap-6" data-sitemap>
      <Card id="sitemap-pages" title={t('Pages')}>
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
      <Card id="sitemap-reference" title={t('Reference copies')}>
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

/** the line under the tabs of a reference copy: what it is, and the ways back */
export function ReferenceNote({ name, page, scope }: { name: string; page: Page; scope: ScopeWord }) {
  return (
    <div className={`flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-6 pt-2 ${SUB}`} role="note" data-reference-note>
      <span>{t('Reference copy of {page}: the page as it was before the new navigation', { page: name })}</span>
      <span><a className={LINK} href={hashOf({ kind: 'page', page, scope })}>{t('Open the new page')}</a> · <a className={LINK} href={hashOf({ kind: 'sitemap' })}>{t('Site map')}</a></span>
    </div>
  );
}

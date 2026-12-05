/// <reference lib="esnext" />
// The topics of the Guide's "How it works" (owner 2026-12-04: "similarly to Stocks or investments we must add a guide for
// fundamentals ... and we will be doing the same everywhere"; pattern in-app-guide), in the order a newcomer meets the
// app. Every text is a literal in t(), so i18n.test.ts checks each has a Russian line. Describe only what the app does
import { t } from '../app/i18n';

export type GuideTopic = { id: string; title: string; body: string[] };

export function guideTopics(): GuideTopic[] {
  return [
    {
      id: 'about',
      title: t('What this app is'),
      body: [
        t('Your own viewer of your accounts: Fidelity and the ADP 401k. A Tampermonkey script reads the pages of the sites in your logged-in browser, read only, writes what it read to your own Google Sheet, and this page reads the sheet. No server, no Fidelity or ADP API, nothing is sent anywhere else'),
        t('On another computer or a phone it is enough to connect Google: the numbers load from the sheet, no script needed'),
      ],
    },
    {
      id: 'setup',
      title: t('Get started'),
      body: [
        t('⚙️ Settings slide down by themselves while something needs setup, with Get started on top and only the steps still open: the Google Client ID, Connect Google, the spreadsheet (create one or paste the link of your own), the script in Tampermonkey. 🚀 in the navbar opens them until every step is done; ☁️ shows while Google is not connected'),
        t('The script writes only to the spreadsheet you allowed on its panel in a Fidelity tab: a new one asks there once, and a red line here says so until you answer'),
        t('Optional: save the Fidelity and ADP logins in ⚙️ Settings. They stay only in the storage of the script, which signs in by itself when a site asks; a one-time code you type yourself'),
      ],
    },
    {
      id: 'fresh',
      title: t('Fresh numbers: 👀 and a reload'),
      body: [
        t('👀 opens Fidelity on Positions and keeps the numbers here live: the Fidelity tab reads Positions every 10 minutes and this page follows; press it again to stop. A reload of this page asks the open Fidelity and mykplan tabs for a fresh read'),
        t('The daily balances, the transactions and the tax info are read in the background every few hours, the betas once a day. As of, on the right of the pages, is the time of the last read'),
      ],
    },
    {
      id: 'strip',
      title: t('Accounts in the navbar'),
      body: [
        t('The strip between the logo and the buttons chooses what is shown: All accounts, the groups (outlined chips) and the accounts (solid chips). A click on an account shows only it, the checkboxes choose any set, a click on All accounts or a group folds or unfolds it. Drag a chip, or press Alt and an arrow key, to change the order'),
        t('On the ADP pages the strip shows the money sources of the 401k instead: Roth, pre-tax and the employer'),
      ],
    },
    {
      id: 'pages',
      title: t('Pages'),
      body: [
        t('The panel under the navbar holds the pages: Fidelity Summary, Positions, Activity, Reports and Taxes, then ADP Summary and ADP Activity. Fidelity Taxes shows once Fidelity has a tax summary of a year, the ADP pages once the 401k history is in the sheet'),
        t('The address keeps the page, so Back works; the logo goes back to the summary of all accounts. On a phone the buttons of the navbar fold under ☰'),
      ],
    },
    {
      id: 'summary',
      title: t('Fidelity Summary and the big view'),
      body: [
        t('Cards for the accounts shown: the balance with its chart (periods from 1D to 3Y; the change includes deposits, it is not a return), your top and bottom movers, the accounts with their beta (a click on it opens the breakdown), the upcoming dividends, the sector and security type allocation, the income received against the plan, the tickers near a 52-week high or low'),
        t('⤢ on a card or a chart opens it big; ✕, a click outside or Esc puts it back. The ticker of a stock opens its page of the Stocks app in a window'),
      ],
    },
    {
      id: 'positions',
      title: t('Fidelity Positions'),
      body: [
        t('One block per account with its cash and its total, and a grand total over several accounts. Our columns come first (F: ↗ opens the page of a stock in the Stocks app; the DRIP columns), then the columns of Fidelity. Every column is in the reference below'),
        t('The sliders icon in the Symbol header opens the columns window: turn columns on and off by group, move them by ≡, Default brings the default set back. The merge icon before the word Positions shows one line per ticker over the shown accounts'),
      ],
    },
    {
      id: 'tables',
      title: t('Sort and filter any table'),
      body: [
        t('A click on a column name sorts by it, a second click the other way; empty cells stay last. The small badge of a column tells its type (text, number, %, $, date, frequency): a click sets the next type, Shift+click brings back the detected one'),
        t('The filter under each name: a space is AND, a comma is OR, ! is NOT, ? is empty. Text: energy, !tech. Numbers: >10 <50, 10..50, >1B. Dates: >2026-12-01, 2026-12, today.., -30d.. ✕ or Esc clears one filter, Clear next to Symbol clears them all'),
      ],
    },
    {
      id: 'activity',
      title: t('Fidelity Activity'),
      body: [
        t('The dividends and the interest of the shown accounts, one line a payment, with what it bought by DRIP beside it. Periods 1M, 3M, YTD, 1Y, All; the totals follow the filters. The Qualified column says how each payment is taxed'),
      ],
    },
    {
      id: 'reports',
      title: t('Fidelity Reports'),
      body: [
        t('The report is picked in the menu before ⬇ Export. Watchlist: every ticker of the shown accounts once, for a watchlist or a TradingView list. Investments: how much more to put in so a position costs $2, $3 and up to $100. Dividends: how much more so one payment buys 0.001 share, 2x, 3x and more. DRIPs: the positions whose next dividend does not buy 0.001 share yet'),
        t('ETFs and Stocks chips and Qualified and Ordinary chips filter each report, and each report keeps its own'),
      ],
    },
    {
      id: 'taxes',
      title: t('Fidelity Taxes'),
      body: [
        t('For the year chosen and the taxable accounts shown: the tax the investments add to the household, the room left before the next rate and the income as the Tax Info of Fidelity lists it. The household is set in ⚙️ Settings, Taxes; the wages can come from the ADP pay statements. An estimate from the preliminary numbers of Fidelity'),
      ],
    },
    {
      id: 'adp',
      title: t('ADP 401k'),
      body: [
        t('ADP Summary: the balance with its chart, the gain or loss against all contributions, the contributions by source, the dividends and earnings with period chips, the fund held, the tax and fund allocation. ADP Activity: every row since the plan began, sorted and filtered like the other tables, with the totals of the rows found'),
      ],
    },
    {
      id: 'settings',
      title: t('Settings, language, theme'),
      body: [
        t('⚙️ Settings hold Get started, User preferences (👀, 🔔 notifications, the panel of the script on the sites, the colour palette, the notifications map), the Fidelity and ADP logins and Taxes. ⬇ Export and ⬆ Import carry the setup to another browser, encrypted with your password; Reset puts the view back, with Full ticked also the Google setup and the cached data'),
        t('The flag switches English and Russian, the last button the theme (light, dark, as the system). Every choice stays in this browser'),
      ],
    },
    {
      id: 'advice',
      title: t('Not investment advice'),
      body: [
        t('The numbers are the ones Fidelity and ADP show you, read as they are, plus the calculations of the app (DRIP, beta, likely qualified, the tax estimate). Not investment or tax advice; not affiliated with Fidelity or ADP'),
      ],
    },
  ];
}

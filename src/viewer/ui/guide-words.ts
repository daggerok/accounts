/// <reference lib="esnext" />
// The topics of the Guide's "How it works" (owner 2026-12-04: "similarly to Stocks or investments we must add a guide for
// fundamentals ... and we will be doing the same everywhere"; pattern in-app-guide), in the order a newcomer meets the
// app. Every text is a literal in t(), so i18n.test.ts checks each has a Russian line. Describe only what the app does
import { t } from '../app/i18n';

type GuideTopic = { id: string; title: string; body: string[] };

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
        t('The strip between the logo and the buttons is the tree of what is read: All, then Fidelity with its groups (outlined chips) and accounts (solid chips), then ADP with the 401k and Work (the ADP Workforce pay). A click on an account shows only it, the checkboxes choose any set, also across Fidelity and ADP; a click on All or a group folds or unfolds it. Drag a chip, or press Alt and an arrow key, to change the order'),
        t('Under the 401k chip its money sources Roth, Pre-tax, Employer and Earnings and other (▶ unfolds them) filter the 401k rows; the balance is never split'),
      ],
    },
    {
      id: 'pages',
      title: t('Pages'),
      body: [
        t('The panel under the navbar holds the pages Summary, Categories, Growth analytics, Dividends analytics, Dividend calendar, Taxes, Positions, Closed, Income, Find the Dip, Defunds and Watchlists (the first six are one page you scroll, the tabs are anchors into it), only those with data under what the strip shows: Categories, Growth analytics, Dividends analytics, Dividend calendar, Positions, Find the Dip, Defunds and Watchlists for Fidelity, Closed for Fidelity accounts with closed positions, Income for Fidelity or the 401k, Taxes for a taxable Fidelity account once Fidelity has a tax summary of a year, and for the ADP Workforce pay'),
        t('The address keeps the page and the scope (#summary/all, #activity/adp) and follows the part of the one page you scroll to, so Back works; the logo goes back to the Summary of All. On a phone the buttons of the navbar fold under ☰'),
        t('Click a ticker, on any page, to open its charts in a window over the page; Esc or ✕ closes it and you stay where you were. A stock also has its Stocks ticker page under the charts. Cash is plain text'),
        t('The site map, next to the copyright at the bottom, lists every page, the notifications map and the reference copies of the pages of before (Fidelity Summary, Fidelity Positions, Fidelity Activity, Fidelity Watchlists, Fidelity Taxes, ADP Summary, ADP Activity), kept as they were to compare the numbers of the new pages with them'),
      ],
    },
    {
      id: 'summary',
      title: t('Summary and the big view'),
      body: [
        t('With Fidelity accounts shown: the balance with its chart (periods from 1D to 3Y; the change includes deposits, it is not a return), your top and bottom movers, the accounts with their beta (a click on it opens the breakdown), the upcoming dividends, the sector and security type allocation (in the sector cut, ETFs and mutual funds with no sector are Funds and cash is its own slice), the income received against the plan, the tickers near a 52-week high or low. Point at a card title, or tap it, to read what the card shows. On a phone the period and the sort of the Upcoming card fold into chips that open sideways. With the 401k shown its cards follow (see ADP 401k)'),
        t('Invested on Summary: your own money in the shown accounts, all you put in minus all you took out, first among the facts of the balance card, with how far the balance is above or below it in brackets. The Invested card shows it per account by period (MTD, QTD, YTD, 1Y, All) and checks it against the deposits and withdrawals of Fidelity; ⤢ lists every move, the newest first. A move of shares has no dollars, so it is counted at the closing price of the day the shares moved (without one, by the balance change of that day, marked ≈); a row of a kind the app does not know is listed as Not counted and is not in the sum'),
        t('Without the transactions of every shown account the balance cards show no profit they would have to work out themselves (a deposit would look like one): Not enough data instead. The periods Fidelity\'s own investment results cover keep their numbers'),
        t('With both Fidelity and the 401k shown, C | S (Combined | Separate) on top: Combined (first, remembered) is one set of numbers for everything ticked, each card with how it is computed and a ✓ check of its own sums, then what cannot be combined; Separate shows the Fidelity cards, then the 401k cards'),
        t('⤢ on a card or a chart opens it big; ✕, a click outside or Esc puts it back. The ticker of a stock opens its page of the Stocks app in a window'),
        t('Line | Candles above every balance chart, in the card and in ⤢: Line is the default. Candles show W, M, Q or Y: a candle opens at the close of the one before, its high and low are the highest and lowest of the closes inside it (the tooltip says of how many), not intraday. % (Return, the default) is a unit price from 100 with the money put in and taken out set aside, so a deposit is not a rally; $ shows the balance itself. D stays the line: a day has one value. An interval is offered only when every source has at least two values in most of its recent buckets (the 401k has month ends, so Q and Y until its daily table fills); each page keeps its own choice'),
        t('Zoom and pan on every balance chart, Line and Candles, in the card and in ⤢: Ctrl or Cmd + wheel or a trackpad pinch zooms around the pointer (in ⤢ a plain wheel does too; on the card a plain wheel scrolls the page), a drag or a sideways wheel pans, a double click or ↺ goes back to the chosen period. On a phone one finger pans, a tap shows the values, a long press then a drag moves that line, two fingers pinch. A period pill sets where the chart starts and brings it back; zooming out shows more, up to All. A candle never gets thinner than 4 px: the zoom out stops there, then pan or pick a longer interval, the chart says which'),
        t('Keys on a chart in ⤢ (never on a card): + or ↑ zooms in, - or ↓ zooms out (around the pointer, else the middle), ← goes to the past, → to the nearest day, Shift makes the step big, End goes to the latest day, 0 or Home goes back to the chosen period. Ignored while a field has focus or Ctrl, Cmd or Alt is held'),
        t("TR check, after Accounts (hidden by default: turn it on with Show TR check in Settings, User preferences): for each account and for All, YTD, 1Y, 1Q and 1M, the dollars of every ticker (held or closed, from your transactions and daily closes) plus the cash interest and fees, against the account's own result by Fidelity's daily balances and deposits. ✓ when they add up within $1 or 0.01% of the balance; a number in a cell is the difference, -- when the daily balances do not cover the period, N missing when some tickers have no number yet. ⤢ shows each account's parts, its closed holdings, the cost basis check and the bridge from Total G/L to Total return"),
        t('An account whose All does not add up marks its TR numbers on Positions with ≈, and their tooltip says by how much'),
      ],
    },
    {
      id: 'positions',
      title: t('Positions'),
      body: [
        t('One block per account with its cash and its total, and a grand total over several accounts. Our columns come first (the DRIP columns), then the columns of Fidelity. Every column is in the reference below'),
        t('The card on top has Funds and Stocks on its right: they choose which securities the table lists, with any filter or screen, and Positions keeps this choice for itself. With one of them off the cash lines and the account totals wait, as under a filter, and the table ends with the total of what it lists. Both on or both off: every security'),
        t('The total of an account is in its header row, on the right of the account name, in the columns of the table; the setting \'Account total at the bottom of each account\' in Settings (off by default) puts it back as a row under the account\'s lines. The grand total over several accounts is at the bottom, or at the top under the column header with the setting \'Grand total position\''),
        t('The sliders icon in the Symbol header opens the columns window: turn columns on and off by group, move them by ≡, Default brings the default set back. The merge icon before the word Positions shows one line per ticker over the shown accounts'),
        t('XIRR and TWR columns (search xirr or twr in the columns window; off until you turn them on), for 1Y, 2Y, 3Y, 5Y, 10Y and All: XIRR % is the yearly rate your own money earned in the ticker, TWR % is how the ticker did while you held it, whatever the size of your buys, over the whole period. Under a year of holding XIRR shows the return of those days and names them (+4.10% / 120d). A cell stays -- when the shares and the transactions do not add up, a price is missing or a merger is in the way; its tooltip says why, and ≈ marks an account that does not add up'),
        t('Dividend columns the app works out (off until you turn them on): Adjusted CB is the Cost basis less the dividends received since the first buy of the shares held now. FD Yield is the latest regular payment times the payments a year over the Last price, YoC (yield on cost) the same payment over your Average cost. AVG DGR 5Y and Min DGR 5Y are the average and the lowest yearly growth of the dividend per share over the last 5 full years; stocks only, with 7 full years of dividends. Search avg cost to find Average cost'),
        t('Two groups of the columns window come from the public data repo compounders-scores: Our Compounder criteria, the integer level of each criterion (green good, red bad, the tooltip says why), and Our Compounder measures, the values behind them with the formula in the hint. All hidden until turned on; read only while one is shown, sorted by or filtered, or the columns window is open. The app asks the small index of the dataset on every page open, then 12 times an hour and when you come back to the tab, and reads the data again only when a newer version is published; ↻ Compounder data in the columns window reads it at once. A ticker with no row there shows --; while the dataset does not answer, the groups are not listed'),
        t('Our Compounder score has four columns: Compounder score (the sum), Compounder average, Compounder median and Compounder available. Each of the nine criteria gets 0 to 3 (below 0 is 0, 0 is 1, +1 is 2, +2 and up is 3), so the sum is at most 27'),
        t('How to read them: an average near 3 means strong on the criteria that are known; available near 9 means more criteria were counted, so trust the numbers more; the sum mixes quality with how complete the data is; the median is not moved by one odd criterion'),
        t('The N/A switch under the filter of these columns: on counts only the known criteria, off counts all nine and an empty one is 0. It works only while the filter has text; with an empty filter the mode is always all nine'),
        t('To pick strong and well covered stocks, type 2.5+ under Compounder average and 7..9 under Compounder available'),
        t('The search in the columns window takes several words in any order, each a part of a word: comp aver finds Compounder average'),
      ],
    },
    {
      id: 'tables',
      title: t('Sort and filter any table'),
      body: [
        t('A click on a column name sorts by it, a second click the other way; empty cells stay last. The small badge of a column tells its type (text, number, %, $, date, frequency): a click sets the next type, Shift+click brings back the detected one'),
        t('The filter under each name: a space or and or && is AND, a comma or or or || is OR, ! is NOT, ? is empty. Text: energy, !tech. Numbers: 10..50 (10 and 50 included), >10..50 or 10..<50 (that end left out), ..<0, 10+ or 50- (10 and above or 50 and below), >1B. Dates: >2026-12-01, 2026-12, today.., -30d.. ✕ or Esc clears one filter, Clear next to Symbol clears them all'),
        t('Every list of rows has this head: Positions, Income, Closed, the reports, Categories and the securities of one, the list views of Holdings performance and Dividend calendar, Find the Dip, Defunds, Top dividend stocks and the criteria under a stock. The tables of the pages remember their sort, filters and types, each its own; a table in a big window starts anew. Summaries with totals (the pay and tax lines, the 401k contributions, TR check) keep their fixed order'),
      ],
    },
    {
      id: 'screens',
      title: t('Screens: 🔍 Screeners & Filters'),
      body: [
        t('🔍 after Summary opens the screens: ready ones (DRIPs, Dividends Trap, No Dividends Trap) and your own. A click on a screen applies it to Positions: it sets the filters, the sort and the columns it needs, and the tab shows its short name. Clear Filters next to Symbol puts everything back'),
        t('A screen is a formula of rules joined by AND and OR, and ! turns a rule around: No Dividends Trap is a dividend AND NOT a Dividends Trap. The open row of a screen shows its formula and Matches: how many securities it lists of all it looked at'),
        t('no data: N next to Matches counts the securities a rule could not check, for example a fund in a rule about revenue. Such a security is listed neither by the rule nor by its !; hover the number to see which data is missing'),
        t('Funds and Stocks in the card on top of Positions narrow every screen too: with Funds off no fund is listed, whatever the formula says, and Matches counts only what is left. They are no part of a screen: Clear Filters leaves them as they are'),
        t('Type in the field to find a screen by its name, group or a keyword, click it to turn it on, click again to turn it off: the list stays open. Several selected run together: AND lists what every selected screen lists, OR what at least one lists; the switch is on top of the panel. The line under the field shows what is selected, ✕ takes one out, ↺ all. The sort is the first selected screen\'s, the columns are all of theirs. An edit of a selected screen shows on Positions at once. The arrow in the field folds the list to see Positions'),
        t('Build your own: open a screen with ˅, press + Rule and pick a ready rule or a column, type its filter. AND or OR says how the rules of a group join; + Sub-group adds a group inside, up to 3 levels. ! before a rule or a group turns it around'),
        t('Too strict and nothing is listed? Remove a rule or a whole group with the remove button on its line: every ready screen can be changed. Your change is kept in this browser as a draft; Save as makes it your own screen, Reset brings the ready one back'),
        t('Ready rules have their numbers right in the line: Dividend growth with 10y, 25y, 50y or your number, Dividends Trap with its two thresholds, Uptrend, Downtrend and Steady consolidation with the timeframe. A greyed choice says what data it waits for'),
        t('K-1 partnership marks partnerships (MLPs, names ending in LP) and commodity pool funds: their holders get a Schedule K-1 in place of a Form 1099. DRIPs and No Dividends Trap leave them out; the screen K-1 in portfolio lists the ones you hold'),
        t('Fundamentals rules read 15 fiscal years of each held stock from the public data repo compounders-scores, only while such a rule is used: Revenue growth, Stable revenue, FCF growth, Stable FCF and Fundamental dividend trap. Funds have no such numbers and count as no data there, except Fundamental dividend trap: a fund is not a fundamental trap'),
        t('Hamlin dividend growth rules, each on its own so any of them can be joined in a screen: Dividend yield vs SPY, Dividend growth 5Y, Chowder number, FCF covers dividend, Low debt, ROE average, Market cap at least. ROE average and the capital part of Low debt read the annual numbers like the Fundamentals rules'),
        t('Dividends Trap lists what your two thresholds catch or what the fundamental trap catches. A fund is not a fundamental trap, so it never lands in the fundamental part and stays in No Dividends Trap'),
        t('Share a screen: Copy share URL in its open row copies a link; whoever opens it sees the screen first in the list as Shared and keeps it with Save as. Export saves it as JSON to the clipboard or a file, Import on top of the panel reads it back. A link or a file holds only the rules, never your positions'),
      ],
    },
    {
      id: 'screens-howto',
      title: t('Screeners: from zero to your own rule'),
      body: [
        t('1. Open it: press 🔍 next to Summary in the tab strip. ✕ or Esc closes the panel'),
        t('2. Try a ready screen: click DRIPs in the list. Positions now lists only what fits, and the line under the field says Matches: n / total. Click it again to turn it off'),
        t('3. Look inside: press the chevron ˅ next to a screen\'s name. You see its formula line and Matches'),
        t('4. Add a rule: press the round + in the AND/OR row. A search box opens: click into it, type a part of a name or of a group (chow finds Chowder number, spy finds Dividend yield vs SPY, fund lists the group Fundamentals), then press Enter or click the rule. Arrows move the highlight, Esc closes'),
        t('5. Set its numbers in the rule\'s own line. Every ready rule starts with a default: Dividend yield vs SPY at least 2x the SPY yield and at most 5%, Dividend growth 5Y from 3%, Chowder number from 10, FCF covers dividend from 1.5x, Low debt net debt/EBITDA below 2 or net debt/capital below 50%, ROE average 5y from 12%, Market cap at least $5B'),
        t('6. Join rules: ALL (AND) wants every rule to fit, ANY (OR) wants one. + Sub-group adds a group inside, ! turns a rule around, the remove button deletes it. Example, dividend payers with a Chowder number from 10 and low debt: open a screen with ˅, press + and pick Dividend yield vs SPY (or any dividend rule), press + and pick Chowder number (keep 10), press + and pick Low debt, keep ALL (AND), read Matches'),
        t('7. Sort and columns: the round + next to the sort arrows adds a sort, the round + next to the column chips adds a column, ✕ on a sort or a chip removes it'),
        t('8. Save: a change is only a draft in this browser. Save as gives it your own name, Reset brings the ready screen back, Delete removes your own screens'),
        t('9. Share: Copy share URL puts a link on the clipboard, Export saves the screen as JSON, Import loads one. Only the rules travel, never your numbers'),
        t('10. Read the result: no data: N means the rule could not check N securities (hover it to see the symbols). Funds and Stocks above the Positions table narrow every result further'),
        t('11. Recipes: type hamlin or bahnsen to list its conditions. Hamlin: click the 7 screens Dividend yield vs SPY, Dividend growth 5Y, Chowder number, FCF covers dividend, Low debt, ROE average and Market cap at least, with the switch on ALL. Bahnsen base: click Meaningful yield, Dividend streak, Dividend growth rate, FCF covers dividend, Safe payout, Conservative leverage, High ROIC, Forward P/E, True net buyback, Shareholder yield and 1099 only, with ALL. Switch to ANY to list what fits at least one selected screen. A security a screen cannot check counts as no data, never as a match'),
      ],
    },
    {
      id: 'categories',
      title: t('Categories'),
      body: [
        t("Categories: the shown accounts' positions grouped by Sector or Security type. On the left the Allocation donut, on the right a table: Name, Value over what you invested, Gain (green for profit, red for loss), the Allocation share with a bar in the donut's colour, Annual dividends (Fidelity's estimate, the number of the Yield card) and Income share (the part of the annual dividends of all the shown accounts); both show -- when there is no estimate. The pills Sector and Security type change the cut and are remembered; the Export icon saves the table as a CSV file. Cash is its own category, ETFs and mutual funds with no sector are Funds, other securities with no sector are Other, and a category with no cost basis shows no gain. A click on a category opens its securities: a donut over the securities and a table, both cards titled with its name and both with a Back arrow, and a row each with the ticker, shares, Value over Invested, Gain, the share inside the category, Annual dividends and Income share (of the dividends of all the shown accounts, not only the category); the Export icon saves that table. An opened category has its own address, such as #categories/all/information-technology or #categories/funds, so it can be bookmarked and Back returns to the list"),
        t('X-ray, a switch on the Allocation cards of Summary and Categories, one choice for all of them: every fund is replaced by the securities it holds, at the weights the 29 ETF brand apps publish, so a stock counts what you hold directly plus your part of each fund, the same share as on Defunds. Funds that cannot be expanded, the unidentified rest of expanded ones and cash stay lines of their own, so the sum is always 100%; bonds inside funds are Bonds. Cost, gain and dividends are known for a whole fund only: the X-ray tables show Direct and Through funds instead, and Holdings performance and Passive income diversification have no X-ray'),
      ],
    },
    {
      id: 'closed',
      title: t('Closed'),
      body: [
        t('The positions you closed in the period, one line each with its account, the dates and its lots when you open it (the arrow before the ticker): acquired, sold, quantity, cost, proceeds, gain and short or long term. The numbers are Fidelity\'s closed positions as they are, never recomputed. Period Today, Month or Year, and the year when more than one is read; sort and filter every column, the totals under the head follow the filters. A position without lots is not in the totals, a line under them says how many. Shown for Fidelity accounts with closed positions, a Roth too'),
      ],
    },
    {
      id: 'activity',
      title: t('Income'),
      body: [
        t("The dividends and the interest of the shown Fidelity accounts, one line a payment, with what it bought by DRIP beside it. Periods 1M, 3M, YTD, 1Y, then 2Y, 3Y, 5Y and 10Y once the history read covers them in full, and All; the totals follow the filters and show only the parts that are not zero. The Qualified column says how each payment is taxed; a payment Fidelity's tax info does not list yet is Likely qualified or Likely ordinary as the last earlier marked payment of the ticker in the same account, until its own mark is read. With the 401k shown its own table follows (see ADP 401k)"),
      ],
    },
    {
      id: 'dividends',
      title: t('Dividends analytics'),
      body: [
        t('Dividends analytics: the dividends of the shown Fidelity accounts in up to eight cards, worked out from the positions, the transactions history and the published stock files the app already reads. Dividend quality: AVG DGR 5Y, the payout ratio and the years of dividend growth of your stocks, each weighted by annual dividend income; the yearly dividends and the Stocks criteria file are the sources. ETFs and other funds have no such data and are not counted; every number says which part of your annual dividend income it covers, -- and Not enough data when no stock has it. The expand button shows the stocks one by one. Yield: the estimated annual income over the value, the yield on cost (over what you invested) and the annual income. Dividends: this year and this month so far against the same span a year or a month earlier, with the change in percent (-- while the history does not reach back that far). Yield by holding: bars per ticker, the pills pick Yield, Yield on cost or Annual income. Passive income diversification: the donut with its legend, the share each ticker has in the annual income, the Funds and Stocks pills pick which. Cards that show nothing yet, like Average annual growth without two whole years of history, are not drawn. Average annual growth: the yearly growth of the dividends received from each ticker over whole calendar years of the history; it includes shares bought. Future payments: the next 12 months by month, each pay date stepped by its frequency, an estimate. Dividends received: the pills pick YTD, 1Y or All and Monthly or By holding. There is no dividend rating: the app has no data for one'),
      ],
    },
    {
      id: 'calendar',
      title: t('Dividend calendar'),
      body: [
        t("Dividend calendar: a year of dividends of the shown Fidelity accounts and a month as a calendar, worked out from the positions and the transactions history the app already has. Left: the annual income (Fidelity's estimate) as a month and as a day, the yield, and what the period still has to receive. The period arrows move the twelve months up to a year ahead and back as far as the first dividend of the history (One year ahead is this month on); the month arrows cross the edge of the twelve months and past months show what was received; the bars are the dollars of each month split by status: Declared is the payment on the pay date Fidelity gives with its dividend per share, Estimated the later payments (that pay date stepped by the frequency, or an amount worked out from the annual income), Received the dividends of the history; the Status pills filter the bars and the calendar. Under them a month with its arrows and total: Calendar shows each day's sum and a tile for each payment (ticker, name, amount and the yield), List shows the same payments as rows. A day also shows a dashed Ex-date tile for each ex-dividend date Fidelity gives (the same as the Upcoming card, never stepped to later payments); it adds nothing to any sum, the Status pills leave it, and List has it in the Ex-date column of the payment, with the ex-dates no payment carries under the table. A click on a ticker opens its charts. The Type pills keep only Regular dividends (the usual ones that repeat) or Special ones (one-time extras), the Frequency pills only the payers of one frequency; both act on the bars, the month, the list and the sums, and a line under them says what is filtered. The type comes from Fidelity's dividend history, matched by ticker and pay date; a payment it does not list is Unknown. An estimated payment is Regular because it repeats the regular dividend; a special one is never repeated."),
      ],
    },
    {
      id: 'growth',
      title: t('Growth analytics'),
      body: [
        t('Growth analytics: the growth of the shown Fidelity accounts in four cards, worked out from the daily balance history, the money put in and out, the positions, the stored daily closes and the closed positions the app already has. Value: the balance against the money you put in (deposits minus withdrawals), the gap is the market result; Value and Performance have the period pills of Holdings performance, Today to All, a year pill only when the balance history covers that year; Dates opens a small panel over the card with From and To for any first and last day of the balance history, Done draws them. Performance: the time-weighted growth over the period, so a deposit is never counted as a result, beside the S&P 500: the dashed line is the price change of SPY by its daily closes from the same first day, without dividends (your own growth includes yours, so the comparison is a little in your favour), and it is drawn only when a close of SPY is stored for every day shown. Returns dynamics: the return of each calendar year, the first year and the year not over are marked partial. Holdings performance: a map, or a list, of the holdings, sectors, security types or currencies (the currency Fidelity prices the security in, not the currencies inside a fund), the size of a tile its value and its colour the result, green for a profit and red for a loss on a scale of -15% to +15%, with the name and the result written wherever they fit; the periods stand on the line of the title and scroll sideways: Today is the change of the day, 2D to All your own total return over the period, the same as the TR columns of Positions. 2D and 3D count trading days, today among them, weeks, months and years go by the calendar (1W is 5D, 1M about 4W, 3M is 1Q, 6M is 2Q, 9M is 3Q), All starts at the first buy of the shares you hold: dividends counted, a holding bought later counted from its first buy, a holding with no close of the first day or with transactions that do not add up grey, with the reason in its tooltip. Display sold at the right end of the next line lists under the map the securities you sold in full within the period, with the gain of the sold lots from the buy to the sale, for the tax years whose closed positions are read; they have no value now, so no tile, and no sector or currency. The first three cards need the transactions of every shown account'),
      ],
    },
    {
      id: 'quality',
      title: t('Quality'),
      body: [
        t('Quality: every company of the Stocks app judged by the quality criteria of Buffett and Munger. Two tabs open the two main filters; the field under them finds ready combinations and single rules by a word: a click on one turns it on, a second click off, the list stays open, several are joined by AND or OR; the formula says what is asked, and a click on a row shows each criterion with its value, norm and result. The quality score goes from -3 to 3: below 0 as many kill switches fired, 3 = all six core checks pass. The same rules, screens and columns work on Positions; How to use & combine filters explains each criterion and applies the examples by one press'),
      ],
    },
    {
      id: 'dip',
      title: t('Find the Dip'),
      body: [
        t('Find the Dip: the held securities against their moving average of the daily close, to spot the ones that dropped. Current vs SMA: a bar for each security, in percent, red below its average and green above, the lowest first (the 20 lowest); the pills pick the window, 10, 50, 100 or 200 days, and hover a bar for the name, the current price, the average price and the gap. Hide no allocation leaves out the securities with no value in the shown accounts. Price against the averages: a table of the same, with the current price and the gap to the 10D, 50D, 100D and 200D average of every security; sort it, or filter it by a ticker or a name in the head. The averages come from the daily closes the app already stores for the tickers of your transactions (the script reads them from Fidelity once a day); a security with no stored closes, or with fewer than the window needs, shows -- and no bar, never a shorter or a made-up average'),
      ],
    },
    {
      id: 'defunds',
      title: t('Defunds'),
      body: [
        t('Defunds: the funds of the shown Fidelity accounts expanded into the companies they hold, from the holdings the 29 ETF brand apps publish, matched the way the Watchlist of the ETFs hub matches them. Funds looked through lists each fund with its value, the date of its holdings, the weight identified as securities and its status; a fund outside the 29 brands, or one whose holdings are not published or could not be read in full, is not expanded and is listed so. Companies is what you hold directly plus your part of each fund (the fund value times the published weight) and its share of the portfolio; a click on a row shows the funds it comes through. Fund overlap: for each pair of funds the common companies and the sum of the smaller of the two weights. Sectors are the Stocks app\'s sector of each company, in Fidelity\'s names. The funds list over Companies narrows the table to the companies the chosen funds hold and adds Held by, which of them hold each one. The holdings are read only while this page is open or X-ray is on, at most every 6 hours'),
        t('Nothing is rescaled or estimated: the unidentified part of a fund, the funds not expanded and the cash are their own amounts, and while some fund money is not expanded every share is a lower bound and its head says at least. Rows are one company by their identifier; a row of a brand that publishes none, or one the others do not use, is joined only when both its ticker and its name match, and the row says so. Share classes of one issuer are one company; cash, derivatives and rows that cannot be identified are never companies. Funds inside funds are expanded one level only; a foreign share and its US receipt are not merged'),
      ],
    },
    {
      id: 'rating',
      title: t('Top dividend stocks'),
      body: [
        t('Top dividend stocks: every dividend-paying stock of the Stocks app judged by the criteria of your screens, as a rating from 0 to 100. A stock that pays no dividend now (a yield of 0 or none) is not on the page at all. The table lists company, sector, the rating with "checked N of M" (the criteria that have data of the counted ones), the dividend yield, the 5 year dividend growth and the growth streak; sort it by any head, search by ticker or name, narrow it by sector (a missing one is a dash); the line over it says how many stocks were found and how many rows are drawn, 100 at a time. Click a row to see each criterion with its value, its border and one of four colours: red does not meet, yellow almost meets, light green meets, dark green beats. Only light and dark green count as passed, so a stock with no data for a criterion loses that point. A criterion no stock has data for is left out of the count. Ten of the criteria (EPS growth TTM and last year, net, gross and free cash flow margins, CAPEX / Sales TTM, return on capital, ROE and ROIC over 5 years) are worked out from the stock files by the data repo compounders-scores; every border is editable in Thresholds'),
        t('Our variant, not from your screens: a border without a number on your screens is the median of all listed payers that have data (the better half passes), yellow is within 20 percent of the border on the failing side, dark green is the better quarter of all listed payers. Every border, the yellow width, the dark-green share and the three cuts of the rating badge colour are numbers you can change in Thresholds, in the card (the filter button next to the title slides it down) and in the 🔍 panel on this page; the ratings change as you type, an empty box is the default, Reset brings the defaults back. Not read yet: the criteria that need the yearly or quarterly files of each stock, the S&P 500 return, the analyst estimate and Beta of stocks you do not hold'),
      ],
    },
    {
      id: 'metrics',
      title: t('Metrics'),
      body: [
        t('Metrics: six measures of the portfolio of the shown accounts, each a card with the number, a word and a scale with the portfolio\'s mark. TWR: the time-weighted return over the period (pills from Today to All, a year pill only when the balance history covers that year), the money put in or taken out is not counted as a result; the S&P 500 and the difference stand beside it only when the app stores the closes of SPY for the whole period (the price change, no dividends), otherwise the card says there is no series. The XIRR card beside it has the same period pills: the XIRR of the same period: the money-weighted return, the one rate that fits the balance at the start, each deposit and withdrawal on its day and the balance now; from a year on it is a yearly rate, under a year the return of the period, and the label says which. Beside it the XIRR of the same money put into SPY on the same days. TWR, XIRR, Sharpe and Sortino need the transactions of every shown account. P/E: the P/E of your stocks averaged by their value on a scale from 0x to 70x, with "N of M positions" for the stocks that have a positive P/E; a stock with none is left out. Volatility: the beta of the portfolio on a scale from 0 to 2 with the Market at 1, the same number as the Total line of the Accounts card on Summary'),
        t('Sharpe and Sortino: the last year of daily returns of the balance, the money moved left out, annualised with the square root of 252. Sharpe = (mean daily excess return x 252) / (std of the daily returns x sqrt 252); Sortino divides by the downside deviation instead (the root of the mean of the squared negative excess returns, target 0). The excess is the return less the risk-free rate, the SEC yield of the first SPAXX position (0 without one). With fewer than 200 daily returns in the year the cards say there is not enough data. The words Poor, Fair, Good, Very good and Excellent are our bands at 0, 1, 2 and 3, not a standard'),
      ],
    },
    {
      id: 'reports',
      title: t('Watchlists'),
      body: [
        t('The report is picked in the menu before ⬇ Export. Watchlist: every ticker of the shown accounts once, for a watchlist or a TradingView list. Investments: how much more to put in so a position costs $2, $3 and up to $100. Dividends: how much more so one payment buys 0.001 share, 2x, 3x and more. DRIPs: the positions whose next regular dividend does not buy 0.001 share yet'),
        t('Funds and Stocks chips and Qualified and Ordinary chips filter each report, and each report keeps its own'),
      ],
    },
    {
      id: 'taxes',
      title: t('Taxes'),
      body: [
        t('For the year chosen and the taxable accounts shown: the tax the investments add to the household, the room left before the next tax bracket and the income as the Tax Info of Fidelity lists it. A tax is counted for a whole tax year, so these cards have the tax year as their only period: the years of Fidelity and of ADP. A past year is counted with the federal and New Jersey rules of that year (2023 to 2026) and nothing of it is carried on; when its wages or its tax summary are missing, the card says so instead of a number. The household is set in ⚙️ Settings, Taxes; the wages can come from the ADP pay statements. An estimate from the preliminary numbers of Fidelity'),
        t('With Work shown, the Total Tax Summary comes first: the household\'s federal and New Jersey income tax of the year on the wages and the investments shown, minus the ADP and Fidelity withholding and the child tax credit, as owed or refund at filing, for the year so far and for the full year (the pay and its withholding carried on to December 31 by the pay dates read, the investments as they are); a year that is over has the full year only'),
        t('With Work shown, the ADP Workforce pay of the year so far: the gross wages, the federal and New Jersey wages, each tax withheld (federal and New Jersey income tax, Social Security, Medicare, the New Jersey payroll taxes), Retirement (the pre-tax and Roth 401(k)), Benefits (medical, dental, vision and every other deduction by the name ADP gives it) with totals and shares, and the W-2s'),
        t('Realized gains, Income and ADP Workforce pay each have a period of their own: 1W, 2W, 3W, MTD, 4W/1M, 2M, QTD, 3M/1Q, 6M/2Q, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y and All, the shortest first on the day. YTD shows the yearly numbers of Fidelity and ADP; another period sums the lots by the day sold, the transactions by the day paid and the paychecks by pay date. A year period the data does not cover yet is dimmed, its tooltip says from which day the data is read'),
        t('Realized gains: what you sold in the period, short-term and long-term per taxable account; Roth and other sheltered accounts show one number that is not taxed. ⤢ opens every closed position with its lots'),
      ],
    },
    {
      id: 'adp',
      title: t('ADP 401k'),
      body: [
        t('With the 401k shown, Summary has its cards: the balance with its chart, the gain or loss against all contributions, the contributions by source, the dividends and earnings with period chips, the fund held, the tax and fund allocation. Activity has its table: every row since the plan began, sorted and filtered like the other tables, with the totals of the rows found'),
      ],
    },
    {
      id: 'settings',
      title: t('Settings, language, theme'),
      body: [
        t('⚙️ Settings hold Get started, User preferences (👀, 🔔 notifications, the panel of the script on the sites, the colour palette, the notifications map), the Fidelity and ADP logins and Taxes. ⬇ Export and ⬆ Import carry the setup to another browser, encrypted with your password; Reset puts the view back, with Full ticked also the Google setup and the cached data'),
        t('The flag switches English and Russian, the last button the theme (light, dark, as the system). Every choice stays in this browser'),
        t('The theme button shows the theme in use. A click moves Light, then Dark, then Auto. An A on the icon means Auto: the page follows the theme of your system (macOS, Windows, phone) and changes with it at once, without a reload. The choice is kept for this app only'),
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

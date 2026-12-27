# accounts

Your own viewer of your accounts and your own Google Sheet in English and Russian: Fidelity pages (Summary, Metrics, Categories, Growth analytics, Top dividend stocks, Dividends analytics, Dividend calendar, Taxes, Positions, Closed, Income, Quality, Find the Dip, Defunds, Watchlists) and the ADP 401k with pay statements. A Tampermonkey script reads the sites read only in your logged-in browser, the viewer on GitHub Pages shows the data. No server, no API keys, $0. Not affiliated with Fidelity or ADP. Live at https://daggerok.github.io/accounts/

<a id="toc"></a>

- [Contents](#english)
  - [How to use](#how-to-use)
  - [Screeners: from zero to your own rule](#screeners)
  - [Features](#features)
  - [Troubleshooting](#troubleshooting)
  - [Getting started](#getting-started)
  - [Disclaimer](#disclaimer)
- [Оглавление](#russian)
  - [Как пользоваться](#kak-polzovatsya)
  - [Скринеры: с нуля до своего правила](#skrinery)
  - [Возможности](#vozmozhnosti)
  - [Если что-то не работает](#ne-rabotaet)
  - [Запуск для разработки](#zapusk)
  - [Отказ от ответственности](#otkaz)

---

<a id="english"></a>

<a id="how-to-use"></a>
## How to use

1. Open https://daggerok.github.io/accounts/ - ⚙️ Settings show the Get started steps by themselves while something is not set up:
   - Google Client ID: in Google Cloud Console enable the Google Sheets API, set the consent screen to External with your email under Test users, create an OAuth client ID of type Web application with the authorized origin `https://daggerok.github.io`
   - Connect Google: pick your account once; if Google says the app is not verified, Advanced -> Go to -> allow access to Sheets
   - Sheet: Create a spreadsheet, or paste the link of your own; the script writes only to the spreadsheet allowed on its panel
   - Install Tampermonkey, turn on Allow User Scripts in Chrome, allow the sites `digital.fidelity.com` and `daggerok.github.io` (for ADP also `mykplan.adp.com`, `online.adp.com`, `workforcenow.adp.com`, `sorry.adp.com`), install the script from the Get started step
   - Optional: saved Fidelity and ADP logins in Settings; you type the one-time code yourself
2. Press 👀 - Fidelity opens, the script reads your positions into your spreadsheet and the page shows them
3. Pick accounts in the navbar strip and the pages under it: Summary, Positions, Closed, Income, Taxes, Watchlists, ADP; on Positions the Funds and Stocks buttons in the card above the table choose which securities to show; the Defunds page breaks your funds down into companies and reads their holdings only while it is open or X-ray is on
4. 📖 in the navbar opens the Guide: how everything works and a searchable reference of every table column
5. 🔍 in the tabs panel opens the screeners (Screeners & Filters): ready ones and your own rules for Positions. The steps from the first press to your own rule are in [Screeners: from zero to your own rule](#screeners) below and in the 📖 Guide; the full list of what they can do is in Features
6. While 👀 is on, the ADP tabs keep the session and sign in again with the saved login; everything the script did is in ⚙️ Settings -> Script audit
7. Safety: the script only reads, it buys and transfers nothing; the data goes from your browser to your spreadsheet and nowhere else. If Fidelity changes a page, the script checks the data against `src/shared/contract.ts` and shows what broke on its panel

<a id="screeners"></a>
### Screeners: from zero to your own rule

1. Open it: press 🔍 next to Summary in the tab strip. ✕ or Esc closes the panel
2. Try a ready screen: click DRIPs in the list. Positions now lists only what fits, and the line under the field says Matches: n / total. Click it again to turn it off
3. Look inside: press the chevron ˅ next to a screen's name. You see its formula line and Matches
4. Add a rule: press the round + in the AND/OR row. A search box opens: click into it, type a part of a name or of a group (chow finds Chowder number, spy finds Dividend yield vs SPY, fund lists the group Fundamentals), then press Enter or click the rule. Arrows move the highlight, Esc closes
5. Set its numbers in the rule's own line. Every ready rule starts with a default: Dividend yield vs SPY at least 2x the SPY yield and at most 5%, Dividend growth 5Y from 3%, Chowder number from 10, FCF covers dividend from 1.5x, Low debt net debt/EBITDA below 2 or net debt/capital below 50%, ROE average 5y from 12%, Market cap at least $5B
6. Join rules: ALL (AND) wants every rule to fit, ANY (OR) wants one. + Sub-group adds a group inside, ! turns a rule around, the remove button deletes it. Example, dividend payers with a Chowder number from 10 and low debt: open a screen with ˅, press + and pick Dividend yield vs SPY (or any dividend rule), press + and pick Chowder number (keep 10), press + and pick Low debt, keep ALL (AND), read Matches
7. Sort and columns: the round + next to the sort arrows adds a sort, the round + next to the column chips adds a column, ✕ on a sort or a chip removes it
8. Save: a change is only a draft in this browser. Save as gives it your own name, Reset brings the ready screen back, Delete removes your own screens
9. Share: Copy share URL puts a link on the clipboard, Export saves the screen as JSON, Import loads one. Only the rules travel, never your numbers
10. Read the result: no data: N means the rule could not check N securities (hover it to see the symbols). Funds and Stocks above the Positions table narrow every result further
11. Recipes: type hamlin or bahnsen to list its conditions. Hamlin: click the 7 screens Dividend yield vs SPY, Dividend growth 5Y, Chowder number, FCF covers dividend, Low debt, ROE average and Market cap at least, with the switch on ALL. Bahnsen base: click Meaningful yield, Dividend streak, Dividend growth rate, FCF covers dividend, Safe payout, Conservative leverage, High ROIC, Forward P/E, True net buyback, Shareholder yield and 1099 only, with ALL. Switch to ANY to list what fits at least one selected screen. A security a screen cannot check counts as no data, never as a match

[back to contents](#toc)

<a id="features"></a>
## Features

**Setup and sync**
- ETF strategy badges on Positions: five columns (Strategy, Benchmark, Weighting, Tax profile, Role), hidden until you turn them on in the columns window, group Our columns: ETF strategy, each with a pick list. They come from the badge file of the ETFs hub; a `?` and a dashed border mark a label not checked against the issuer yet
- Quick filter chips above Positions: 1099-Only, Beats SPYM & QQQM, Price under $50, Options Liquid (switched off until option liquidity is measured), Equal-Weighted, Currency-Hedged, International, Metals/Miners, Options Income; chips narrow together. Last price is marked in the theme colour under $50 (strong) and from $50 to under $90 (light)
- Guided Get started in Settings: Google client, Google connection, a sheet created for you or your own, the script
- 👀 starts a read of Fidelity and ADP by the script, then the viewer shows the new data
- Read only: the script never trades, transfers or submits anything
- Optional saved logins for Fidelity and ADP, kept only in the script's storage
- Data comes from your sheet by itself, no server
- Once a day the script reads the daily closes of every ticker in your transactions, and of SPY (the S&P 500 beside TWR on Metrics), from Fidelity's price history (read only; a held one from at least 300 days back, so the 200 day average of Find the Dip fills right after a buy, returns still count from the purchase) into the sheet tab `fidelity_price_closes`, and the viewer loads them with the other tabs
- Fidelity closed positions and their lots are read into the tabs fidelity_closed_positions and fidelity_closed_lots
- The dividend history (ex date, pay date, amount per share, Regular or Special) of every ticker you hold or were paid by is read from Fidelity's research pages (read only, one request a ticker once a week, 40 at a time) into the tab `fidelity_dividend_history`

**Navbar**
- One scope tree: All -> Fidelity -> groups -> accounts, All -> ADP -> 401k (money-source chips) and Work (pay)
- Pages shown only when there is data under what is ticked
- 👀 asks the script for a read, 📖 opens the Guide
- 🔍 after Summary in the tabs panel opens the Screeners & Filters panel (🔍, ✕ or Esc closes it): type in the field to find a screen by its name, group or a keyword, click it to turn it on, click again to turn it off: the list stays open. Several selected run together: AND lists what every selected screen lists, OR what at least one lists; the switch is on top of the panel. The line under the field shows what is selected, ✕ takes one out, ↺ all. The sort is the first selected screen's, the columns are all of theirs. An edit of a selected screen shows on Positions at once. The arrow in the field folds the list to see Positions (several selected: tab text `DRIPs + K-1` or `DRIPs | K-1`; the selection is not a screen of its own, it is kept in the browser and Clear Filters clears it); a round chevron ˅ before the name slides its details open, which you can edit, ready screens too (an edit is a draft, Save as makes it your own screen, Reset brings the ready one back); the details hold the rule builder: a group with ALL (AND) or ANY (OR), + Rule (a column and its filter, a column may repeat), + Sub-group (up to 3 levels), ! turns a rule or a group around, Duplicate, Wrap in group, a remove button; on top of the details the formula of the screen (its rules joined by AND and OR, ! for a part turned around, for example `Dividend per share >0 AND !Dividends Trap AND !Fundamental dividend trap AND !K-1 partnership`) and Matches: n / total, how many securities of the shown accounts it lists, counted while Positions is open, with "no data: N" for the securities a rule could not check (hover it for their symbols and the missing data); the Funds and Stocks of the Positions head card narrow every screen and its count, and are no part of a screen (the rules in the builder, the sort, the columns to show; a round + adds a column or a sort, a round ✕ removes one, the sort is two arrows ↑ ↓ and can be removed so the screen leaves the page sort alone; the edit stays in the browser), then Save as an own screen with a name, Save (own screens), Reset to the saved values or Delete (own screens); own screens are also kept in the sheet tab `fidelity_screens` (written by the viewer by itself; every browser adds its own and takes the others, a screen goes only when you delete it; after Reset they come back from the sheet); a click sets them on Positions, turning on the columns they need, and while one is applied the Positions tab shows its short alias (DRIPs; an own screen: its name cut to 8 letters) without changing width, Clear Filters brings Positions back: no search or filters, the columns the screen turned on hidden again and the sort as before it; your other column choices stay (it fades in and out). DRIPs: a dividend and DRIP $ above 0, the smallest DRIP $ first, with the DRIP $ and DRIP columns on. Dividends Trap (alias DivTrap): Dist. rate above 8 and Total % below -10, or a fundamental trap (2 of 4 warning signs), the worst loss first, a list of holdings to consider selling; No Dividends Trap (alias NoTrap): a dividend, not a Dividends Trap (Dist. rate above 8 and Total % below -10), not a fundamental trap and not a K-1 partnership, the highest rate first; a holding with no Total % is neither, it counts as no data; both thresholds are a starting guess you edit in the panel + Rule also lists the ready rules by group before the columns, each with its numbers in its own line: DRIPs, Dividends Trap (two thresholds), K-1 partnership (a partnership or commodity pool fund whose holders get a Schedule K-1, by name, tax form and a list of exceptions proven by issuer pages in `src/shared/k1.ts`), Dividend growth (10y, 25y, 50y or your number, optional 5Y growth and payout parts), Uptrend, Downtrend and Steady consolidation on the last 3 candles of W, M, Q or Y, and the Fundamentals rules; a greyed choice says what data it waits for. DRIPs and No Dividends Trap leave K-1 partnerships out and the ready screen K-1 in portfolio lists the ones you hold. Share a screen: Copy share URL in an open row copies a link that opens it in another browser as the first row Shared (Save as keeps it, Dismiss drops it); Export copies it as JSON or saves a file, Import on top of the panel reads one back; the ↺ button after the AND | OR switch (grey with nothing selected) takes every selected screen out at once; a link or a file holds only the rules, the numbers, the column keys and the filter texts, never a row of your data.
- Fundamentals rules in + Rule, read from the annual numbers (up to 15 fiscal years) of each held stock in the public data repo compounders-scores, only while such a rule is applied or edited, at most once a day: Revenue growth (1Y and 3Y a year), Stable revenue (no yearly drop above the limit over 5 or 10 years, optional variation), FCF growth (1Y and 3Y a year, FCF above 0, optional FCF to net income), Stable FCF (above 0 every year, drawdown from the best year within the limit) and Fundamental dividend trap (a payer with at least 2 of 4 signs: dividend growth 3Y at or below 0, payout above 100%, interest coverage below 3, net debt up 10% in 3 years); a fund counts as no data there, except in Fundamental dividend trap, where a fund is simply not a trap
- The round + buttons of a screen (+ Rule, add sort, add column) open a search box: type part of a name or a group, press Enter or click to pick
- Dividend growth rules in + Rule (Hamlin method), each on its own to join in any screen: Dividend yield vs SPY (at least 2× the SPY yield, at most 5%, a REIT may go above), Dividend growth 5Y (from 3%), Chowder number (yield plus 5-year dividend growth, from 10), FCF covers dividend (from 1.5×), Low debt (net debt / EBITDA below 2 or net debt / capital below 50%), ROE average (5 years, from 12%), Market cap at least ($5B); ROIC at least (operating income after tax over debt plus equity less cash, from 10%, screen High ROIC in the group Bahnsen); Forward P/E up to (from the Stocks criteria feed, up to 18, screen Forward P/E in the group Bahnsen; a fund or a loss is no data); True net buyback (the diluted share count did not grow over 1 and 5 fiscal years, from the fiscalYears table of compounders-scores, screen True net buyback in the group Bahnsen); Shareholder yield at least (the Stocks shareholderYield column: dividends plus net buybacks over market cap, TTM, from 4%, screen Shareholder yield; a stock without the value, or while the feed has no such column, is no data); every number can be changed in the rule's line
- Ready screen Quality Dividend Compounders (alias QualDiv): a dividend grown 10 years in a row, 5-year growth of 5% and more, payout up to 75%, free cash flow positive and steady 5 years, no trap, no K-1, the highest rate first
- Ready screen Steady Base & FCF Growth (alias Steady): a steady monthly base (lows hold, range within 15%) and free cash flow growing 5% a year, no K-1
- No Dividends Trap keeps funds: a fund is not a fundamental trap, so the negated rule Fundamental dividend trap matches it

**Summary**
- Cards: top and bottom movers by % or $, accounts by value or P&L (the sort options over their columns, the sorted $ or % at the column's right edge), the Upcoming card (a switch between upcoming dividends with DRIP to buy, upcoming earnings dates of the held tickers, and paid dividends), tickers near a 52-week high or low, income, one Allocation card with Sector and Security type tabs (and Tax treatment on the combined Summary) and a donut or bars switch
- X-ray, a switch on the Allocation cards of Summary, the combined Summary and Categories, one choice for all of them: every fund is replaced by the securities it holds, so a stock counts what you hold directly plus your part of each fund; on Tax treatment it is off, that cut is about accounts
- Balance chart with Line or Candles (W, M, Q, Y, in % or $), zoom and pan on desktop and phone
- Chart hotkeys in ⤢: + or arrow up zooms in, - or arrow down zooms out, left and right arrows move to the past and to the nearest day (Shift = big step), End goes to the latest day, 0 or Home back to the chosen period
- Invested, the first fact of the balance card: your own money in the shown accounts, all you put in minus all you took out, with how far the balance is above or below it in brackets; the same on the combined Summary
- Invested card: that money per account and in total for MTD, QTD, YTD, 1Y and All (the chips choose), checked against Fidelity's own deposits and withdrawals; ⤢ lists every move (opening balance, bank, IRA contribution, cash and shares between accounts), the newest first, with filters. Shares moved carry no dollars, so they count at their closing price of the day they moved (shares and price are listed), which is your money in them; a transfer between two of your accounts takes the earlier day on both sides, so it nets to $0; without a stored price they count by the balance change of that day and are marked ≈; a row of a kind the app does not know is listed as Not counted and stays out of the sum
- Combined (C) or Separate (S) view when Fidelity and the 401k are both ticked
- No profit without the transactions: until the history of every shown account is read, a balance card says Not enough data where it would count a deposit as profit (P&L lines, Total return, the % return chart); periods from Fidelity's own investment results keep their numbers
- TR check on Summary, hidden by default (switch it on with Show TR check in Settings, User preferences): the tickers' dollars add up to the account's result by Fidelity's own balances and deposits; an account that does not add up marks its TR numbers with ≈; when the dollars add up but the share moved in or out differ from Fidelity's own value, the red cell shows that difference instead of a zero
- ⤢ opens any card or chart big
- The 52-week window has its own Funds and Stocks chips (its own choice; both on or both off shows every security)
- The 52-week high and low card and its window share one % | $ switch: each ticker on the card shows its distance from the high or the low, the window columns show the same, as a percent or as dollars (price minus the 52-week high or low), filters and sorts follow it
- In the big windows the table rows glide, fade in and fade out when a sort, a filter or a switch (% and $, Funds and Stocks, a period) changes them
- A page you open fades in with a light lift, without waiting for its data; not on the first load, and not when the system asks for reduced motion
- A number that changes (new data from Google Sheets, another period) counts from the old value to the new one with a short green or red glow behind it, over the whole cell in a table; sorting the Accounts rows glides them to their new places; both stay still when the system asks for reduced motion
- Summary, Metrics, Categories, Growth analytics, Dividends analytics, Dividend calendar and Taxes are one scrolling page: each lies right under the one before, the tabs are anchors into it, scrolling lights the tab of the part on screen and the address follows without a new step of Back, a click on a tab scrolls to its part
- While there is more below, the page fades softly into the footer, and once scrolled it fades the same way under the tabs panel, on every page; the lists and tables that scroll inside windows and panels fade at their edges too

**Positions**
- A head card on top: how many securities, funds and stocks the shown accounts hold, and Funds and Stocks on its right, which choose what the table lists, with any filter or screen; Positions keeps this choice for itself, and with one of them off the cash lines and the totals wait as under a filter
- The total of each account sits in its header row on the right of its name, in the table's columns; the Settings switch "Account total at the bottom of each account" (off by default) brings back the row under the account; the grand total is at the bottom or, with the Settings switch "Grand total position", at the top under the column header
- Table with our columns first, then all of Fidelity's columns, a columns window to show or hide them (the first list holds Fidelity's column groups, the others our own, groups whole)
- DRIP and DRIP $: what to buy so the next regular dividend buys at least 0.001 share, click to copy
- Price ranges (1W to 10Y) and candle levels and sweeps (previous day, week, month, quarter, year, all-time high)
- Total return columns (headers like YTD TR % and All TR $): your own total return per ticker in % and $ for the 17 periods of Summary (WTD, 1W, MTD, 1M, QTD, 1Q, 6MTD/2QTD, 6M/2Q, 9MTD/3QTD, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y, 10Y, All) from your transactions (buys, sales, dividends, DRIP, fees) and daily closes; a period longer than you hold the ticker counts from the first buy; shares that came from a merger keep the buys of the shares they replaced; a stock split changes nothing (shares moved in or out before it are priced at the split-adjusted close); all are off until you turn them on in the columns window
- XIRR and TWR columns (`1Y XIRR %`, `1Y TWR %` and the same for 2Y, 3Y, 5Y, 10Y and All; search xirr or twr in the columns window): XIRR is the yearly rate your own money earned in the ticker, under a year the return of the days held, which the cell names; TWR is how the ticker did while you held it, whatever the size of your buys, dividends included, over the whole period. No number when the transactions do not add up to the shares, a price is missing or a merger is in the way; all are off until you turn them on
- Dividend columns the app works out, off until you turn them on: Adjusted CB (Cost basis less the dividends received since the first buy of the shares held now), FD Yield (the latest regular payment times the payments a year over the last price), YoC (the same over your average cost), AVG DGR 5Y and Min DGR 5Y (the average and the lowest yearly growth of the dividend per share over the last 5 full years, for stocks with 7 full years of dividends in the Stocks app). Searching avg cost in the columns window finds Average cost
- Every card title has a tooltip saying what the card shows and how to read it (hover, or tap on a phone)
- Everything with a tooltip shows the ? cursor under the mouse, enabled buttons and links too; a button or link without a tooltip keeps the pointer
- Export and Import are icon buttons with a tooltip; table heads are aligned as their values (numbers right, words left)
- On a phone held sideways the navbar, the tabs and the head of Positions start folded into the line of dashes, so the rows have the screen: a tap on the lit dash opens them, another tap or a scroll down folds them again
- On a phone the Upcoming card takes three lines: the period and the sort fold into chips that say the current choice and open sideways; movers and the 52-week card keep Funds Stocks and % $ on one line
- One table everywhere: every list of rows (Positions, Income, Closed, the reports, Categories and its securities, the lists of Holdings performance and Dividend calendar, Quality, Find the Dip, Defunds, Top dividend stocks and the criteria under a stock) sorts by a click on a name and filters under it, and the tables of the pages remember it
- Compounder criteria, measures and scores per ticker with a breakdown window and a Bad filter
- One line per ticker over several accounts (merge icon right after the Positions tab)
- Company logo after the ticker where the Stocks feed has one (Wikimedia Commons; the footer link Logo credits names the authors); no logo, nothing extra is shown. Also on the large tiles of the Holdings performance map and in the window titles; a running line of tickers (Near a 52-week high or low) has none
- Positions bought or sold on the last trading day (New York, from the transactions history; Friday's stay lit on the weekend and drop on Monday, market holidays are not known) get a light row tint in the theme colour and a `B +0.5` / `S -0.2` chip in the Symbol cell with a tooltip; the merged line carries the sum; the All | Last trading day switch of the head card keeps only those rows, with the Found totals
- The Sold out switch of the Last trading day view (off by default, saved) also lists the tickers sold completely that day, on a reddish background, as they were before the sale: the shares, the price and value at the close before that day (from the stored daily closes), the cost basis and Total gain when the closed lots are read; what is not known shows `--`; these rows are in no total
- Positions animates a change between two states, in both directions (a search or filter, Clear Filters, the Columns window): rows and columns that leave fade out, new ones rise in one by one with a short glow, the rest glide to their place; only rows near the viewport move, and with the system setting "reduce motion" it all changes at once; the timing lives in one object, `FLIP` in `src/viewer/ui/flip.ts`
- Sort and filter every column: AND, OR, NOT, empty, column types
- Take profit notice when a held position closes back below a swept high
- Qualified column and market cap size pick list

**Categories**
- The shown accounts' positions grouped by Sector or Security type (the pills pick the cut and are remembered): the Portfolio donut on the left, on the right a table of Name, Value over Invested, Gain (green profit, red loss), Allocation with a bar in the donut's colour, Annual dividends (Fidelity's estimate, the number of the Yield card) and Income share (part of the annual dividends of all the shown accounts), `--` when there is no estimate; Export saves the table as CSV; cash is its own category, securities with no sector are Other; a click on a category opens its securities (its own card titled with its name, Back, a donut over the securities, a row each with ticker, shares, Value over Invested, Gain, the share inside the category, Annual dividends and Income share of all the shown accounts, Export); shown for every Fidelity account
- X-ray, a switch on the Allocation cards of Summary and Categories, one choice for all of them: every fund is replaced by the securities it holds, at the weights the 29 ETF brand apps publish, so a stock counts what you hold directly plus your part of each fund, the same share as on Defunds. Funds that cannot be expanded, the unidentified rest of expanded ones and cash stay lines of their own, so the sum is always 100%; bonds inside funds are Bonds. Cost, gain and dividends are known for a whole fund only: the X-ray tables show Direct and Through funds instead, and Holdings performance and Passive income diversification have no X-ray

**Dividends analytics**
- Eight cards from the positions, the transactions history and the published stock files the app already reads: Dividend quality (AVG DGR 5Y, payout ratio and years of dividend growth of the stocks, each weighted by annual dividend income; ETFs and other funds have no such data and are not counted, each number says which part of the annual dividend income it covers, `--` and Not enough data when no stock has it; ⤢ lists the stocks); Yield (annual income over the value, yield on cost, the annual income); Dividends (this year and this month so far, the change against the same span a year or a month earlier, `--` while the history does not reach back); Yield by holding (bars, the pills pick Yield, Yield on cost or Annual income); Passive income diversification (donut and list of each ticker's share); Average annual growth (of the dividends received per ticker, whole calendar years, includes shares bought); Future payments (next 12 months by month, an estimate from each pay date and frequency); Dividends received (YTD, 1Y or All, Monthly or By holding; the monthly bars show the last 36 months at most). Shown for every Fidelity account

**Dividend calendar**
- A year of dividends by month and a month as a calendar or a list, from the positions and the transactions history the app already has, no other data. The bars are each month's dollars split by status: Declared (the payment on the pay date Fidelity gives, with its dividend per share), Estimated (the later payments: that pay date stepped by the frequency, or an amount worked out from the annual income) and Received (the dividends of the history); the Status pills filter the bars and the calendar
- Type and Frequency pills filter the whole page (bars, month, list, ex-dates, Yet to receive) and are remembered, a line under them says what is filtered: Regular (the usual dividend that repeats), Special (a one-time extra), Unknown (Fidelity's dividend history has no such payment, never guessed); Weekly to Annually, Unknown for a ticker with no frequency (mostly no longer held). An estimated payment is Regular because it repeats the regular dividend; a special dividend is shown once and never repeated, here and in Future payments of Dividends analytics. List has a Type and a Frequency column
- The Dividend income card on the left: the annual income (Fidelity's estimate), as a month and as a day, the yield, and Yet to receive (what the period still has to come)
- The period arrows move the twelve months up to a year ahead and back as far as the first dividend of the history (One year ahead = this month on); the month arrows cross the edge of the twelve months and the period follows, past months show what was received
- The month under the bars: Calendar shows each day's sum and a tile per payment (ticker, name, amount, yield), List the same payments as rows; a click on a ticker opens its charts. The Future payments card of Dividends analytics links to this page
- Ex-dividend dates are marked apart from payments: a dashed Ex-date tile on the day (only the date Fidelity gives, the same as in Upcoming, never stepped to later payments), an Ex-date column in List, and under it the ex-dates of the month no payment carries; they add nothing to any sum and the Status pills leave them

**Growth analytics**
- Four cards from the daily balance history, the money put in and out, the positions, the stored daily closes and the closed positions the app already has, no other data: Value (the balance against the money you put in, the Dates dropdown any first and last day of the history; it and Performance have the period pills of Holdings performance on the title's line, Today to All, a year pill only when the history covers that year); Performance (the time-weighted growth over the period, a deposit is never a result, against a dashed S&P 500 line: the price change of SPY by its daily closes from the same first day, without dividends, drawn only when a close is stored for every day shown); Returns dynamics (a bar per calendar year, the first year and the year not over marked partial); Holdings performance (a map or a list of the holdings, sectors, security types or currencies the securities are priced in, a tile's size the value and its colour the result from -15% to +15%, the name and the result readable on every shade wherever they fit; Today, or your own total return over 2D, 3D (trading days), 1W, 2W, 3W, 1M, 2M, 3M, 4M, 6M, 9M, YTD, 1Y, 2Y, 3Y, 5Y or All (since the first buy), the same as the TR columns of Positions, in one row that scrolls sideways; Display sold lists the securities sold in full within the period under the map). What the data does not cover has no number: a holding with no close of the first day is grey and says why, sales before the first tax year read are not listed. The first three cards need the transactions of every shown account and show no number without them. Shown for every Fidelity account

**Quality**
- Every company of the Stocks app judged by the quality criteria of Buffett and Munger. Two tabs: Quality Core (cash above 0 in each of 5 years, gross margin 40%+, ROIC 12%+, net debt below 3 EBITDA, interest coverage 4+, share count not up in 5 years, no risky sector, no K-1) and Quality + Dividends (the same with a payout up to 75% of free cash flow, a dividend not cut in 5 years, a Form 1099). A field with the same searchable list as in the 🔍 panel, folded at first, adds ready combinations and single rules (a click turns one on, a second click off, the list stays open), joined by AND or OR, and the formula says what is asked; Clear business sectors only (on by default) and Keep N/A are switches; the table is searched, sorted and filtered as every other, and the choices are kept
- Quality score from -3 to 3: below 0 as many kill switches fired (no free cash flow, net debt of 3 EBITDA and more, interest coverage below 4, a payout above 80%, a K-1, a risky sector), 3 when all six core checks pass; a click on a row shows each criterion with its value, norm and result
- The same rules, ready screens and columns (Our Quality, off until you turn them on) work on Positions: Kill-Switch Filter (Hide Bad) hides the proven failures, Candidates to sell shows only them. Every quality rule says what a row with no data counts as
- How to use & combine filters: a guide with one line a criterion and the ready combinations, each applied by one press; on the page, in the 🔍 panel and by Quality guide on Positions

**Find the Dip**
- The held securities against their simple moving average of the daily close: a bar for each, in percent (red below the average, green above, the 20 lowest first), the pills pick 10, 50, 100 or 200 days, hover a bar for the name, the current price, the average price and the gap; the Hide no allocation switch leaves out securities with no value. Under it a searchable, sortable table of the price against the 10D, 50D, 100D and 200D averages. The averages come from the daily closes the app already stores for your tickers (the sheet tab fidelity_price_closes); a security with fewer closes than a window needs shows -- there, never a made-up average

**Defunds**
- The funds of the shown Fidelity accounts expanded into the companies they hold, from the holdings the 29 ETF brand apps publish, matched the way the Watchlist of the ETFs hub matches them. Funds looked through lists each fund with its value, the date of its holdings, the weight identified as securities and its status; a fund outside the 29 brands, or one whose holdings are not published or could not be read in full, is not expanded and is listed so. Companies is what you hold directly plus your part of each fund (the fund value times the published weight) and its share of the portfolio; a click on a row shows the funds it comes through. Fund overlap: for each pair of funds the common companies and the sum of the smaller of the two weights. Sectors are the Stocks app's sector of each company, in Fidelity's names. The funds list over Companies narrows the table to the companies the chosen funds hold and adds Held by, which of them hold each one. The holdings are read only while this page is open or X-ray is on, at most every 6 hours
- Nothing is rescaled or estimated: the unidentified part of a fund, the funds not expanded and the cash are their own amounts, and while some fund money is not expanded every share is a lower bound and its head says at least. Rows are one company by their identifier; a row of a brand that publishes none, or one the others do not use, is joined only when both its ticker and its name match, and the row says so. Share classes of one issuer are one company; cash, derivatives and rows that cannot be identified are never companies. Funds inside funds are expanded one level only; a foreign share and its US receipt are not merged

**Top dividend stocks**
- Every dividend-paying stock of the Stocks app (a current yield above 0: a stock that pays nothing, suspended its dividend or cut it to zero is not listed, counted, searched or in the sector list, and the medians and dark-green shares are taken over the payers) judged by the criteria of your screens as a rating from 0 to 100 (passed over counted criteria; a criterion with no data for a stock is not passed, one no stock has data for is left out; includes ten criteria worked out by compounders-scores from the stock files (EPS growth TTM and last year, net margin TTM and 5 years, gross and free cash flow margin 5 years, CAPEX / Sales TTM, return on capital, ROE and ROIC 5 years: read from its `rating` part, ROE and ROIC 5 years are our variant), Forward P/E, Price/FCF, FCF Yield, FCF Yield above Dividend Yield as a Yes/No and the dividend cover score), with "checked N of M" next to it: a table of company, sector, rating, dividend yield, 5 year dividend growth and growth streak, sorted by rating, searchable, narrowed by sector, with a "Search result: N, rows displayed: M" line; a click on a row slides open each criterion with its value, its border and one of four colors (red does not meet, yellow almost meets, light green meets, dark green beats, only the greens pass); every border, the yellow width, the dark-green share and the three cuts of the rating badge colour (default 75, 50, 30) are editable in the Thresholds card (our variant where the screens give no number), an empty box is the default, Reset brings them all back
- Sits in the scrolling page between Growth analytics and Dividends analytics; the filter button next to the title slides the Thresholds down and up (closed by default), the ratings change as you type; the same Thresholds are in the 🔍 panel while this page is on screen

**Metrics**
- Six cards from what the app already has, each a number, a word and a scale with the portfolio's mark. TWR: the time-weighted return over the period (the pills of Holdings performance, Today to All, a year pill only when the history covers that year), the money put in or taken out is no result; TWR, XIRR and the lines of Growth analytics start at the last balance on or before the first day of the period (YTD: December 31), as Summary does; the S&P 500 (the price change of SPY) and the difference stand beside it only when the app stores the closes of SPY for the whole period (the script reads SPY by itself once a day, reinstall it and run the sync once), otherwise the card says there is no series. The XIRR card beside it (two equal halves of one row, the same period pills, label and number in the middle of three equal columns) shows the XIRR of the period (money-weighted, deposits and withdrawals on their days; a yearly rate from a year on, the return of the period under a year, the label says which) beside the XIRR of the same money put into SPY. TWR, XIRR, Sharpe and Sortino need the transactions of every shown account, without them their cards say so and show no number. P/E: the P/E of your stocks averaged by value on a 0x to 70x scale, "N of M positions" counts the stocks with a positive P/E, the rest are left out. Volatility: the portfolio beta (the Total line of the Accounts card) on a 0 to 2 scale with the Market at 1. Sharpe and Sortino: the last year of daily returns of the balance, annualised with the root of 252; Sharpe = (mean daily excess return x 252) / (std x sqrt 252), Sortino divides by the downside deviation (target 0); the risk-free rate is the SEC yield of the first SPAXX position (0 without one); under 200 daily returns in the year the cards say there is not enough data; the words Poor to Excellent are our bands at 0, 1, 2 and 3. Shown for every Fidelity account
- Sits in the scrolling page between Summary and Categories (its tab is right after Summary)
- The tooltip on the title of each card says in plain words what the number means, with an example and how to read and use it

**Closed**
- Positions you closed in the period (Today, Month, Year, and the year when more than one is read), the table of the Realized gains card of Taxes as a page of its own: account, sold date, quantity, cost, proceeds, short-term, long-term and total, the total in percent of the cost, each row opens its lots; sort, filters and totals that follow them; shown for every Fidelity account with closed positions, a Roth too
- A position without lots (not read yet, or Fidelity gives none) has no sale day, so it is not in the totals: a line under them says how many, and so does the CSV
- The Last column is the price of one share now, from Positions; `--` for a ticker no account holds any more

**Income** (the page id and address stay `activity`)
- Dividends and interest, one line a payment: DRIP bought, cash left, foreign tax and ADR fee
- Pending dividends are muted with a slate bar on the left; the paid lines of the newest day (today or the latest day with data) are bold on a light tint, older ones plain
- Qualified, non-qualified, tax-free, tax-deferred marks, totals line, periods and filters

**Watchlists**
- Reports Watchlist, Investments, Dividends, DRIPs with ETFs, Stocks, Qualified and Ordinary chips
- The Watchlist table is typed like Positions: sort by a click on a name, a filter box under every name, market cap classes
- ⬇ Export of the watchlist as text, TradingView list, CSV or clipboard, of the other reports as CSV
- Export on the reports, Closed and Categories saves what is on the screen: the rows the column filters leave, in the order of the sort; on Closed the totals line follows them too
- Investments shows `--` for a position Fidelity gives no cost basis for

**Taxes**
- Fidelity tax summary per taxable account; the income tax split shows on Summary, tax settings are in Settings
- Tax years of Fidelity and ADP on the tax cards, each counted with its own federal and New Jersey rules (2023 to 2026, married filing jointly); a past year is final, nothing is projected, and what is missing for it is named instead of counted. A past year counts when its last pay statement is of the year's end (its year-to-date amounts cover the year, checked against the W-2 when ADP lists one), however many statements ADP has. With income tax of another state withheld the Total Tax Summary shows the federal part only and says why
- Realized gains, Income and ADP Workforce pay by period, each its own: 1W, 2W, 3W, MTD, 4W/1M, 2M, QTD, 3M/1Q, 6M/2Q, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y, All; the tax estimates (Total Tax Summary, Tax added, Room) by tax year
- Room before the next tax bracket: how much more income fits before the federal 22% bracket, the end of the 0% rate of qualified dividends and long-term gains, and the next New Jersey bracket
- Realized gains: closed positions of the period with their lots, short-term and long-term per taxable account, Roth and other sheltered accounts as one not-taxable number, checked against Fidelity's tax summary

**ADP 401k**
- Summary: balance and chart, gain against contributions, contributions by source, earnings, fund held, tax and fund allocation, contribution rates
- Activity: every row since the plan began, periods, totals of contributions, employer money and earnings
- Work: pay of the year or a period, wages, Retirement (Pre-tax 401(k), Roth 401(k)) and Benefits (each ADP deduction by its name: medical, dental, vision and the rest) with totals and shares, a reimbursement as a line of its own, every tax withheld by kind with its share and ADP line names, additional withholding (the extra tax asked for on the W-4, federal and state, exact from the PDF of each pay statement, also when it never changed; shown as a part of the tax lines, never added twice; an estimate while no PDF is read) and W-2s from ADP Workforce. Every pay statement ADP lists is read once and kept in the Google Sheet, also after ADP stops listing it; of a PDF only the two additional amounts are kept
- Session kept alive while 👀 is on

**Settings and Guide**
- Theme, language, text size, color palette, 👀 and 🔔 switches
- 🇺🇸 🇷🇺 switches every text at once: pages, tooltips, notices, reasons of a failed read or filter, the Script audit, and the script's panel on Fidelity and ADP. Names, sectors, payment frequencies and other values stay as Fidelity and the data repositories write them
- 🔔 notifications as popups in the viewer, with a map of all notices
- Script audit: what the script did last, per action and account
- Encrypted export and import of your setup to another browser or phone
- Reset and Full reset
- Guide with the column reference and search

[back to contents](#toc)

<a id="troubleshooting"></a>
## Troubleshooting

### Google does not ask for Google Sheets access again

Disconnect in ⚙️ Settings forgets the sign-in and your saved email, so the next connect always shows Google's consent screen

If Google signs you in without access to Google Sheets, the app says so and forgets the email by itself: press ☁️ (or Connect Google in ⚙️ Settings) again and tick the Google Sheets box

If you want the consent screen again:

1. Open https://daggerok.github.io/accounts/
2. In ⚙️ Settings press Disconnect (if there is no such button, connect first)
3. Press ☁️ (or Connect Google in ⚙️ Settings) and tick Google Sheets if the box is shown

[back to contents](#toc)

<a id="getting-started"></a>
## Getting started

Bun, Parcel, React 19, TypeScript, Tailwind 4. Code in `src/`: `viewer` (React app), `shared` (framework-free: data model, parser, Sheets client), `userscript` (Tampermonkey script: page reader, panel, login, Sheets writes), `build` (script bundle, CSP)

```bash
bun install
bun run serve        # http://localhost:1237, with a dev userscript at /accounts-sync.user.js
bun test
bun run typecheck
bun run build        # dist/: the viewer and the userscript
```

- Data flow: Fidelity -> userscript -> your Google Sheet -> viewer; only the Fidelity tab writes the sheet, tabs are named `fidelity_*`, `adp_mykplan_*`, `adp_workforce_*` (header names in snake_case, defined in `src/shared`)
- Compounder measures come from the `compounders-scores` clone in this folder (`git clone git@github.com:daggerok/compounders-scores.git compounders-scores`, gitignored) or else from https://daggerok.github.io/compounders-scores/api/index.json; `?api=local` or `?api=remote` forces one side
- Pull requests run tests, typecheck, build and the version guard; main deploys GitHub Pages. Bump `version` in `package.json` on every script change, Tampermonkey updates by it
- Rollback goes through a revert pull request (`gh pr revert <number>`); if it touched the script, bump `version` above the live one, the build refuses otherwise

[back to contents](#toc)

<a id="disclaimer"></a>
## Disclaimer

Company logos come from the Stocks feed (Wikimedia Commons, resized; authors in https://daggerok.github.io/Stocks/api/stocks/logos/credits.html ); they are trademarks of their owners and only identify the company

[back to contents](#toc)

---

<a id="russian"></a>

Твой собственный просмотрщик твоих счетов и твоя Google Sheet на английском и русском: страницы Fidelity (Сводка, Метрики, Категории, Аналитика роста, Топ дивидендных акций, Аналитика дивидендов, Календарь дивидендов, Налоги, Позиции, Закрытые, Доход, Качество, Найди просадку, Defunds, Списки наблюдения) и ADP 401k с расчётными листами. Скрипт Tampermonkey читает сайты только на чтение в твоём залогиненном браузере, страница на GitHub Pages показывает данные. Без сервера, без API-ключей, $0. Не связано с Fidelity и ADP. Работает на https://daggerok.github.io/accounts/

<a id="kak-polzovatsya"></a>
## Как пользоваться

1. Открой https://daggerok.github.io/accounts/ - ⚙️ Настройки сами покажут шаги «Начало работы», пока что-то не настроено:
   - Google Client ID: в Google Cloud Console включи Google Sheets API, экран согласия External с твоим email в Test users, создай OAuth client ID типа Web application с разрешённым origin `https://daggerok.github.io`
   - Подключи Google: выбери аккаунт один раз; если Google пишет «не проверено», Advanced -> Go to -> разреши доступ к Sheets
   - Таблица: «Create a spreadsheet» или вставь ссылку на свою; скрипт пишет только в разрешённую на его панели таблицу
   - Установи Tampermonkey, в Chrome включи Allow User Scripts, разреши сайты `digital.fidelity.com` и `daggerok.github.io` (для ADP ещё `mykplan.adp.com`, `online.adp.com`, `workforcenow.adp.com`, `sorry.adp.com`), поставь скрипт из шага «Начало работы»
   - Необязательно: сохранённые логины Fidelity и ADP в настройках; одноразовый код вводишь сам
2. Нажми 👀 - откроется Fidelity, скрипт прочитает позиции в твою таблицу, а страница покажет их
3. Выбирай счета в полосе навбара и страницы под ними: Сводка, Позиции, Закрытые, Доход, Налоги, Списки наблюдения, ADP; на Позициях кнопки «Фонды» и «Акции» в карточке над таблицей выбирают, какие бумаги показывать; страница Defunds раскрывает твои фонды в компании и читает их составы, только пока открыта она или включён рентген
4. 📖 в навбаре открывает Гайд: как всё работает и справочник всех столбцов таблиц, с поиском
5. 🔍 в панели вкладок открывает скринеры (Screeners & Filters): готовые и свои правила для Позиций. Шаги от первого нажатия до своего правила - в разделе [Скринеры: с нуля до своего правила](#skrinery) ниже и в 📖 Гайде; полный список возможностей - в Возможностях
6. Пока 👀 включён, вкладки ADP сами держат сессию и входят заново сохранённым логином; всё, что сделал скрипт, видно в ⚙️ Настройки -> Script audit
7. Безопасность: скрипт только читает, ничего не покупает и не переводит; данные идут из твоего браузера в твою таблицу и больше никуда. Если Fidelity меняет страницу, скрипт сверяет данные с `src/shared/contract.ts` и показывает поломку в панели

<a id="skrinery"></a>
### Скринеры: с нуля до своего правила

1. Открой: нажми 🔍 рядом со Сводкой в полосе вкладок. ✕ или Esc закрывает панель
2. Попробуй готовый скринер: нажми DRIPs в списке. Позиции покажут только подходящие, а под полем будет «Подходит: n / всего». Нажми ещё раз, чтобы выключить
3. Загляни внутрь: нажми шеврон ˅ рядом с названием скринера. Видны строка формулы и «Подходит»
4. Добавь правило: нажми круглую + в строке ВСЕ/ЛЮБОЕ. Откроется поиск: щёлкни в него, набери часть названия или группы (chow найдёт Chowder number, spy найдёт Dividend yield vs SPY, fund покажет группу Fundamentals), затем Enter или щелчок по правилу. Стрелки двигают выбор, Esc закрывает
5. Задай числа в строке самого правила. У каждого готового правила есть значение по умолчанию: Dividend yield vs SPY не меньше 2x доходности SPY и не больше 5%, Dividend growth 5Y от 3%, Chowder number от 10, FCF covers dividend от 1.5x, Low debt: чистый долг/EBITDA ниже 2 или чистый долг/капитал ниже 50%, ROE average 5y от 12%, Market cap не меньше $5B
6. Соедини правила: ВСЕ (AND) требует, чтобы подошли все правила, ЛЮБОЕ (OR) - хотя бы одно. + Подгруппа добавляет группу внутрь, ! переворачивает правило, кнопка удаления убирает его. Пример, плательщики дивидендов с Chowder number от 10 и малым долгом: открой скринер через ˅, нажми + и выбери Dividend yield vs SPY (или любое дивидендное правило), нажми + и выбери Chowder number (оставь 10), нажми + и выбери Low debt, оставь ВСЕ (AND), смотри «Подходит»
7. Сортировка и колонки: круглая + рядом со стрелками сортировки добавляет сортировку, круглая + рядом с чипами колонок добавляет колонку, ✕ на сортировке или чипе убирает её
8. Сохрани: изменение - лишь черновик в этом браузере. «Сохранить как» даёт ему твоё имя, «Сброс» возвращает готовый скринер, «Удалить» убирает твои скринеры
9. Поделись: «Скопировать ссылку» кладёт ссылку в буфер, «Экспорт» сохраняет скринер как JSON, «Импорт» загружает его. Передаются только правила, не твои числа
10. Прочитай результат: «no data: N» значит, что правило не смогло проверить N бумаг (наведи, чтобы увидеть тикеры). «Фонды» и «Акции» над таблицей Позиций сужают любой результат ещё сильнее
11. Рецепты: набери Hamlin или Бансен, чтобы увидеть условия. Hamlin: нажми 7 скринеров Dividend yield vs SPY, Dividend growth 5Y, Chowder number, FCF covers dividend, Low debt, ROE average и Market cap at least, переключатель ВСЕ. База Бансена: нажми Meaningful yield, Dividend streak, Dividend growth rate, FCF covers dividend, Safe payout, Conservative leverage, High ROIC, Forward P/E, True net buyback, Shareholder yield и 1099 only, ВСЕ. Переключи на ЛЮБОЕ, чтобы увидеть всё, что подходит хотя бы под один выбранный скринер. Бумага, которую скринер не может проверить, считается «нет данных», а не совпадением

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Настройка и синхронизация**
- Значки ETF-стратегии в Positions: пять колонок (Стратегия, Бенчмарк, Взвешивание, Налоговый профиль, Роль), скрыты, пока не включишь в окне колонок, группа «Наши колонки: ETF-стратегия», у каждой список выбора. Берутся из файла значков хаба ETF; `?` и пунктирная рамка отмечают метку, ещё не сверенную с эмитентом
- Чипы быстрых фильтров над Positions: только 1099, обгоняет SPYM и QQQM, цена ниже $50, ликвидные опционы (выключен, пока ликвидность опционов не измеряется), равные веса, валютный хедж, международные, металлы и добытчики, опционный доход; чипы сужают список вместе. Последняя цена отмечена цветом темы ниже $50 (сильнее) и от $50 до $90 (слабее)
- Пошаговое «Начало работы» в настройках: Google client, подключение Google, таблица (создаётся сама или своя), скрипт
- 👀 запускает чтение Fidelity и ADP скриптом, затем страница показывает новые данные
- Только чтение: скрипт ничего не покупает, не переводит и не отправляет
- Необязательные сохранённые логины Fidelity и ADP, только в хранилище скрипта
- Данные приходят из твоей таблицы сами, без сервера
- Раз в день скрипт читает дневные цены закрытия каждого тикера из твоих транзакций и SPY (S&P 500 рядом с TWR на Metrics) из истории цен Fidelity (только чтение; для бумаги в портфеле минимум за 300 дней, чтобы средняя за 200 дней на Find the Dip появлялась сразу после покупки, доходность по-прежнему считается с покупки) во вкладку таблицы `fidelity_price_closes`, и страница загружает их вместе с остальными вкладками
- Закрытые позиции Fidelity и их лоты читаются во вкладки fidelity_closed_positions и fidelity_closed_lots
- История дивидендов (экс-дата, дата выплаты, сумма на акцию, обычный или специальный) каждого тикера, который у тебя есть или платил тебе, читается со страниц исследований Fidelity (только чтение, один запрос на тикер раз в неделю, по 40 за раз) во вкладку `fidelity_dividend_history`

**Навбар**
- Одно дерево охвата: All -> Fidelity -> группы -> счета, All -> ADP -> 401k (чипы источников денег) и Work (зарплата)
- Страницы видны, только когда под отмеченным есть данные
- 👀 просит скрипт прочитать, 📖 открывает Гайд
- 🔍 после Сводки в панели вкладок открывает панель «Скринеры и фильтры» (🔍, ✕ или Esc закрывают её): набери в поле название, группу или слово, нажми на скринер, чтобы включить его, нажми ещё раз, чтобы выключить: список остаётся открытым. Несколько выбранных работают вместе: AND выводит то, что выводит каждый, OR - хотя бы один; переключатель наверху панели. Строка под полем показывает выбранное, ✕ убирает один, ↺ все. Сортировка первого выбранного, колонки всех. Правка выбранного скринера сразу видна на Позициях. Стрелка в поле сворачивает список, чтобы увидеть Позиции (несколько выбранных: текст вкладки `DRIPs + K-1` или `DRIPs | K-1`; это не отдельный скринер, выбор хранится в браузере, «Сбросить фильтры» снимает его); круглая стрелка ˅ перед названием плавно раскрывает его детали, их можно править, и готовые тоже (правка хранится черновиком, «Сохранить как» делает её своим скринером, «Сброс» возвращает готовый); в деталях конструктор правил: группа ВСЕ (AND) или ЛЮБОЕ (OR), «+ Правило» (колонка и её фильтр, можно несколько раз), «+ Подгруппа» (до 3 уровней), ! переворачивает правило или группу, «Дублировать», «Обернуть в группу», кнопка удаления; сверху в деталях формула скринера (правила через AND и OR, ! переворачивает часть, например `Dividend per share >0 AND !Dividends Trap AND !Fundamental dividend trap AND !K-1 partnership`) и «Подходит: n / всего», сколько бумаг показанных счетов он выводит, считается, пока открыты Позиции, с «нет данных: N» для бумаг, которые правило не смогло проверить (наведи, чтобы увидеть их символы и каких данных нет); «Фонды» и «Акции» в карточке над таблицей Позиций сужают каждый скринер и его счёт и не являются частью скринера (правила в конструкторе, сортировка, показанные колонки; круглый + добавляет колонку или сортировку, круглый ✕ убирает; сортировка это две стрелки ↑ ↓, её можно убрать, тогда скринер не трогает сортировку страницы; правка остаётся в браузере), затем «Сохранить как» свой скринер с названием, «Сохранить» (свои), «Сброс» к сохранённым значениям или «Удалить» (свои); свои скринеры хранятся и во вкладке таблицы `fidelity_screens` (вьюер пишет её сам; каждый браузер добавляет свои и берёт остальные, скринер исчезает, только когда вы его удалили; после «Сброса» они возвращаются из таблицы); нажатие ставит их на Positions и включает нужные колонки, пока скринер применён, вкладка Positions показывает его короткий алиас (DRIPs; у своего скринера название, обрезанное до 8 букв) и не меняет ширину, «Сбросить фильтры» возвращает Positions: без поиска и фильтров, колонки, которые включил скринер, снова скрыты, сортировка как до него; остальные твои колонки остаются (кнопка плавно появляется и гаснет). DRIPs: дивиденд и DRIP $ больше 0, сначала меньший DRIP $, включены колонки DRIP $ и DRIP. Ловушка дивидендов (алиас DivTrap): Dist. rate выше 8 и Total % ниже -10 или фундаментальная ловушка (2 из 4 тревожных признаков), сначала худший убыток, список бумаг к продаже; без ловушки (алиас NoTrap): есть дивиденд, это не ловушка дивидендов (Dist. rate выше 8 и Total % ниже -10), не фундаментальная ловушка и не партнёрство K-1, сначала самый высокий rate; бумага без Total % не попадает ни туда, ни туда и считается как «нет данных»; пороги это стартовая догадка, правятся в панели «+ Правило» показывает и готовые правила по группам перед колонками, у каждого свои числа в строке: DRIPs, Ловушка дивидендов (два порога), Партнёрство K-1 (партнёрство или фонд товарного пула, держатели которого получают Schedule K-1; по имени, налоговой форме и списку исключений, подтверждённых страницами эмитентов, в `src/shared/k1.ts`), Рост дивидендов (10, 25, 50 лет или своё число, по желанию рост за 5 лет и payout), Восходящий тренд, Нисходящий тренд и Ровная консолидация по последним 3 свечам W, M, Q или Y, и фундаментальные правила; серый вариант говорит, каких данных он ждёт. DRIPs и «Без ловушки дивидендов» исключают партнёрства K-1, а готовый скринер «K-1 в портфеле» показывает те, что у тебя есть. Ссылка для обмена, экспорт и импорт: «Скопировать ссылку» в раскрытой строке копирует ссылку, которая в другом браузере открывает скринер первой строкой «Присланный» («Сохранить как» оставляет, «Отклонить» убирает); «Экспорт» копирует JSON или сохраняет файл, «Импорт» наверху панели читает его обратно; кнопка ↺ после переключателя AND | OR (серая, пока ничего не выбрано) снимает выбор со всех выбранных скринеров разом; в ссылке и файле только правила, числа, ключи колонок и тексты фильтров, строк твоих данных там нет.
- Фундаментальные правила в «+ Правило», по годовым числам (до 15 финансовых лет) каждой акции портфеля из публичного репозитория данных compounders-scores, читаются только пока такое правило применено или правится, не чаще раза в день: Рост выручки (за 1 год и в год за 3 года), Стабильная выручка (ни одного годового падения больше порога за 5 или 10 лет, по желанию разброс), Рост FCF (за 1 год и в год за 3 года, FCF больше 0, по желанию FCF к чистой прибыли), Стабильный FCF (больше 0 каждый год, просадка от лучшего года в пределах порога) и Фундаментальная ловушка (плательщик хотя бы с 2 из 4 признаков: рост дивиденда за 3 года не выше 0, payout выше 100%, покрытие процентов ниже 3, чистый долг вырос на 10% за 3 года); фонд там считается как «нет данных», кроме Фундаментальной ловушки: фонд не ловушка
- Круглые кнопки + скринера («+ Правило», добавить сортировку, добавить колонку) открывают поле поиска: набери часть названия или группы, Enter или клик выбирает
- Правила дивидендного роста в «+ Правило» (метод Hamlin), каждое отдельно, чтобы соединять в любом скрине: Доходность против SPY (не меньше 2× доходности SPY, не больше 5%, REIT может быть выше), Рост дивиденда 5 лет (от 3%), Число Chowder (доходность плюс рост дивиденда за 5 лет, от 10), FCF покрывает дивиденд (от 1.5×), Низкий долг (чистый долг / EBITDA ниже 2 или чистый долг / капитал ниже 50%), Средний ROE (5 лет, от 12%), Капитализация не меньше ($5B); ROIC не меньше (операционная прибыль после налога к долгу плюс капиталу за вычетом денег, от 10%, скринер High ROIC в группе Бансен); Forward P/E не больше (из ленты критериев Stocks, до 18, скринер Forward P/E в группе Бансен; фонд или убыток - нет данных); Чистый выкуп (разводнённое число акций не выросло за 1 год и 5 финансовых лет, по таблице fiscalYears из compounders-scores, скринер True net buyback в группе Бансен); Доходность акционеру не меньше (колонка shareholderYield из Stocks: дивиденды плюс чистые выкупы к капитализации, TTM, от 4%, скринер Shareholder yield; акция без значения или пока в ленте нет колонки - нет данных); любое число меняется в строке правила
- Готовый скринер «Качественные дивидендные компаундеры» (алиас КачДив): дивиденд растёт 10 лет подряд, рост за 5 лет от 5%, payout до 75%, свободный денежный поток положителен и стабилен 5 лет, без ловушки, без K-1, сначала самый высокий rate
- Готовый скринер «Ровная база и рост FCF» (алиас База): ровная месячная база (минимумы держатся, диапазон в пределах 15%) и свободный денежный поток растёт на 5% в год, без K-1
- «Без ловушки дивидендов» показывает и фонды: фонд не фундаментальная ловушка, поэтому отрицание правила «Фундаментальная ловушка» его пропускает

**Сводка**
- Карточки: лидеры роста и падения в % или $, счета по стоимости или P&L (кнопки сортировки над своими колонками, выбранные $ или % у правого края колонки), карточка «Предстоящее» (переключатель: ближайшие дивиденды с DRIP к докупке, ближайшие отчёты тикеров портфеля, выплаченные дивиденды), тикеры у 52-недельного максимума или минимума, доход, одна карточка «Распределение» с вкладками «Сектор» и «Тип бумаги» (и «Налоговый режим» в объединённой Сводке) и переключателем кольца или столбцов
- Рентген, переключатель на карточках распределения Сводки, объединённой Сводки и Категорий, один выбор на все: каждый фонд заменён бумагами, которые он держит, поэтому акция считается напрямую плюс твоя часть каждого фонда; на «Налоговом режиме» он недоступен, этот разрез про счета
- График баланса: Линия или Свечи (W, M, Q, Y, в % или $), масштаб и сдвиг на компьютере и телефоне
- Клавиши графика в ⤢: + или стрелка вверх приближает, - или стрелка вниз отдаляет, стрелки влево и вправо двигают к прошлому и к ближайшему дню (Shift = большой шаг), End к последнему дню, 0 или Home возвращает выбранный период
- «Вложено», первая строка карточки баланса: твои собственные деньги на показанных счетах, всё внесённое минус всё выведенное, в скобках - на сколько баланс выше или ниже этой суммы; так же и на объединённой Сводке
- Карточка «Вложено»: эти деньги по каждому счёту и всего за MTD, QTD, YTD, 1Y и «Все» (выбирают кнопки), сверка с пополнениями и снятиями по данным Fidelity; ⤢ показывает каждое движение (начальный баланс, банк, взнос в IRA, деньги и бумаги между счетами), новые сверху, с фильтрами. У перевода бумаг нет долларов, поэтому он считается по цене закрытия в день перевода (количество и цена видны в списке): это и есть твои деньги в этих бумагах; при переводе между своими счетами обе стороны берут более ранний день, поэтому вместе дают $0; без сохранённой цены - по изменению баланса за тот день с пометкой ≈; строка неизвестного приложению вида стоит в списке как «Не учтено» и в сумму не входит
- Вид Combined (C) или Separate (S), когда отмечены и Fidelity, и 401k
- Без истории операций нет прибыли: пока не прочитана история каждого показанного счёта, карточка баланса пишет «Недостаточно данных» там, где пополнение посчиталось бы прибылью (строки P&L, общий доход, график доходности в %); периоды из собственных результатов инвестиций Fidelity остаются с числами
- Проверка TR на сводке, по умолчанию скрыта (включается переключателем «Показывать проверку TR» в Настройках, Пользовательские настройки): доллары тикеров сходятся с результатом счёта по балансам и пополнениям Fidelity; счёт, который не сходится, помечает свои числа TR знаком ≈; когда доллары сходятся, но переведённые бумаги отличаются от оценки Fidelity, красная ячейка показывает эту разницу, а не ноль
- ⤢ открывает любую карточку или график на весь экран
- У окна 52 недель свои чипы «Фонды» и «Акции» (отдельный выбор; обе включены или обе выключены - показываются все бумаги)
- У карточки «Рядом с 52-недельным максимумом или минимумом» и её окна один общий переключатель % | $: у каждого тикера на карточке показано расстояние до максимума или минимума, в окне те же колонки, в процентах или в долларах (цена минус максимум или минимум за 52 недели), фильтры и сортировка следуют за ним
- В больших окнах строки таблиц плавно перемещаются, появляются и исчезают, когда их меняют сортировка, фильтр или переключатель (% и $, Фонды и Акции, период)
- Открытая страница плавно появляется с лёгким подъёмом, не дожидаясь данных; не при первой загрузке и не при reduced motion в системе
- Число, которое меняется (новые данные из Google Sheets, другой период), плавно пересчитывается от старого значения к новому с коротким зелёным или красным свечением, в таблице по всей ячейке; сортировка строк Accounts плавно переставляет их; при reduced motion в системе всё остаётся без движения
- Summary, Metrics, Categories, Growth analytics, Dividends analytics, Dividend calendar и Taxes - одна страница с прокруткой: каждая часть лежит сразу под предыдущей, вкладки - якоря в неё, при прокрутке подсвечивается вкладка видимой части, адрес следует без нового шага Back, клик по вкладке прокручивает к её части
- Пока ниже есть ещё что-то, страница плавно уходит под подвал, а после прокрутки так же плавно уходит под панель вкладок, на всех страницах; списки и таблицы, которые прокручиваются внутри окон и панелей, тоже плавно исчезают у краёв

**Позиции**
- Карточка наверху: сколько бумаг, фондов и акций в показанных счетах, и справа «Фонды» и «Акции», которые выбирают, что показывает таблица, при любом фильтре или скринере; Позиции помнят этот выбор отдельно, а когда одна из них выключена, строки денег и итоги ждут, как при фильтре
- Итого по счёту стоит в строке заголовка счёта справа от названия, в столбцах таблицы; переключатель в Настройках «Итого по счёту внизу каждого счёта» (по умолчанию выключен) возвращает строку под счётом; общий итог внизу или, с переключателем «Положение общего итога», вверху под заголовком столбцов
- Таблица: сначала наши колонки, затем все колонки Fidelity, окно колонок для показа и скрытия (в первом списке группы колонок Fidelity, в остальных наши, группы целиком)
- DRIP и DRIP $: сколько докупить, чтобы следующий регулярный дивиденд купил не меньше 0,001 акции, клик копирует
- Диапазоны цены (1W - 10Y), уровни свечей и сметания (предыдущий день, неделя, месяц, квартал, год, исторический максимум)
- Столбцы итогового дохода (в заголовках, например, YTD TR % и Все TR $): твой собственный итоговый доход по тикеру в % и $ за 17 периодов сводки (WTD, 1W, MTD, 1M, QTD, 1Q, 6MTD/2QTD, 6M/2Q, 9MTD/3QTD, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y, 10Y, Все) по твоим операциям (покупки, продажи, дивиденды, DRIP, комиссии) и дневным ценам закрытия; период длиннее, чем ты держишь тикер, считается с первой покупки; бумаги, пришедшие от слияния, сохраняют покупки бумаг, которые они заменили; сплит ничего не меняет (бумаги, переведённые до него, оцениваются по закрытию с поправкой на сплит); все выключены, пока ты не включишь их в окне колонок
- Столбцы XIRR и TWR (`1Y XIRR %`, `1Y TWR %` и такие же для 2Y, 3Y, 5Y, 10Y и Все; набери xirr или twr в поиске окна колонок): XIRR - годовая ставка, которую заработали в тикере твои собственные деньги, а меньше года - доходность дней владения, их называет ячейка; TWR - как вёл себя тикер, пока ты его держал, независимо от размера покупок, с дивидендами, за весь период. Числа нет, когда операции не сходятся с количеством бумаг, нет цены или мешает слияние; все выключены, пока ты их не включишь
- Дивидендные столбцы, которые считает приложение, выключены, пока ты их не включишь: Adjusted CB (себестоимость минус дивиденды с первой покупки нынешних акций), FD Yield (последняя регулярная выплата, умноженная на число выплат в год, к нынешней цене), YoC (то же к твоей средней цене покупки), AVG DGR 5Y и Min DGR 5Y (средний и наименьший годовой рост дивиденда на акцию за последние 5 полных лет, у акций с 7 полными годами дивидендов в приложении Stocks). Поиск avg cost в окне колонок находит Ср. цену
- У заголовка каждой карточки есть подсказка: что на ней и как читать (наведение мышью или тап на телефоне)
- На всём, у чего есть подсказка, курсор мыши - знак ?, и у доступных кнопок и ссылок тоже; у кнопки или ссылки без подсказки остаётся рука
- Экспорт и Импорт - кнопки-значки с подсказкой; заголовки таблиц выровнены как значения (числа вправо, слова влево)
- На телефоне карточка «Предстоящее» занимает три строки: период и сортировка свёрнуты в чипы с текущим выбором и раскрываются вбок; у движений и карточки 52 недель «Фонды Акции» и % $ стоят в одной строке
- Одна таблица везде: любой список строк (Позиции, Доход, Закрытые, отчёты, Категории и бумаги категории, списки Доходности позиций и Календаря дивидендов, Качество, Найди просадку, Defunds, Топ дивидендных акций и критерии под акцией) сортируется кликом по названию и фильтруется под ним, а таблицы страниц это запоминают
- Критерии, показатели и оценка компаундера по тикеру, окно разбора и фильтр «Плохо»
- Одна строка на тикер по нескольким счетам (значок слияния сразу после вкладки «Позиции»)
- Логотип компании после тикера там, где он есть в данных Stocks (Wikimedia Commons; ссылка «Авторы логотипов» внизу называет авторов); нет логотипа - ничего лишнего не показывается. Он есть и на больших плитках карты «Доходность позиций», и в заголовках окон; в бегущей строке тикеров («Рядом с 52-недельным максимумом или минимумом») его нет
- Позиции, купленные или проданные в последний торговый день (по Нью-Йорку, из истории транзакций; пятничные остаются подсвеченными на выходных и гаснут в понедельник, праздники биржи не учитываются), получают лёгкую подсветку строки цветом темы и метку `B +0.5` / `S -0.2` в ячейке Symbol с подсказкой; в объединённой строке сумма; переключатель «All | Last trading day» в карточке отбирает только такие строки, с итогами «Найдено»
- Переключатель «Проданные целиком» в виде Last trading day (по умолчанию выключен, выбор сохраняется) показывает и тикеры, проданные в этот день целиком, на красноватом фоне, какими они были до продажи: число акций, цена и стоимость по закрытию перед этим днём (из сохранённых дневных закрытий), стоимость покупки и Total, когда закрытые лоты прочитаны; неизвестное показано как `--`; в итоги эти строки не входят
- Positions плавно показывает смену между двумя состояниями, в обе стороны (поиск или фильтр, «Сбросить фильтры», окно колонок): уходящие строки и колонки гаснут, новые по одной появляются с коротким свечением, остальные скользят на свои места; двигаются только строки возле видимой области, а при системной настройке «уменьшить движение» всё меняется сразу; тайминг в одном объекте `FLIP` в `src/viewer/ui/flip.ts`
- Сортировка и фильтр каждой колонки: И, ИЛИ, НЕ, пусто, типы колонок
- Уведомление о фиксации прибыли, когда позиция закрылась ниже смахнутого максимума
- Колонка Qualified и список размеров капитализации

**Категории**
- Позиции показанных счетов по сектору или типу бумаги (кнопки выбирают разрез, выбор запоминается): слева кольцо «Портфель», справа таблица: Название, Стоимость над Вложено, Прибыль (зелёная - прибыль, красная - убыток), Распределение с полосой цвета кольца, Годовые дивиденды (оценка Fidelity, то же число, что в карточке Доходность) и Доля дохода в годовых дивидендах всех показанных счетов, без оценки `--`; Экспорт сохраняет таблицу в CSV; наличные - своя категория, бумаги без сектора попадают в «Прочее»; клик по категории открывает её бумаги (своя карточка с её названием, «Назад», кольцо по бумагам, строка на каждую: тикер, количество, Стоимость над Вложено, Прибыль, доля внутри категории, Годовые дивиденды и Доля дохода всех показанных счетов, Экспорт); есть для каждого счёта Fidelity
- Рентген - переключатель на карточках распределения Сводки и Категорий, один выбор на все: каждый фонд заменён бумагами, которые он держит, по весам, что публикуют приложения 29 брендов ETF, поэтому акция считается напрямую плюс твоя часть каждого фонда, та же доля, что на Defunds. Фонды, которые нельзя раскрыть, неопознанный остаток раскрытых и наличные остаются отдельными строками, поэтому сумма всегда 100%; облигации внутри фондов - это «Облигации». Вложенное, прибыль и дивиденды известны только для фонда целиком: таблицы рентгена показывают вместо них «Напрямую» и «Через фонды», а у доходности позиций и диверсификации дохода рентгена нет

**Аналитика дивидендов**
- Восемь карточек из позиций, истории транзакций и опубликованных файлов акций, которые приложение уже читает: «Качество дивидендов» (AVG DGR 5Y, доля выплат и лет роста дивидендов акций, взвешенные по годовому дивидендному доходу; у ETF и других фондов таких данных нет, они не учитываются, у каждого числа написано, какую часть годового дивидендного дохода оно покрывает, `--` и «Недостаточно данных», когда данных нет ни у одной акции; ⤢ показывает акции по одной); «Доходность» (годовой доход к стоимости, доходность на вложенное, годовой доход); «Дивиденды» (с начала года и с начала месяца, изменение к тому же отрезку год или месяц назад, `--`, пока история туда не достаёт); «Доходность по бумагам» (полосы, кнопки выбирают доходность, доходность на вложенное или годовой доход); «Диверсификация пассивного дохода» (кольцо и список с долей каждого тикера); «Средний годовой рост» (полученных дивидендов по тикеру, полные календарные годы, вместе с докупленными акциями); «Будущие выплаты» (следующие 12 месяцев по месяцам, оценка по дате выплаты и частоте); «Полученные дивиденды» (YTD, 1Y или «Все», по месяцам или по бумагам; столбцы по месяцам - не больше 36 последних). Есть для каждого счёта Fidelity

**Календарь дивидендов**
- Год дивидендов по месяцам и месяц календарём или списком, из позиций и истории транзакций, которые у приложения уже есть, без других данных. Столбцы - доллары каждого месяца по статусам: «Объявлена» (выплата в дату выплаты от Fidelity с её дивидендом на акцию), «Оценка» (следующие выплаты: эта дата, сдвинутая на частоту, или сумма, посчитанная из годового дохода) и «Получена» (дивиденды из истории); кнопки «Статус» фильтруют столбцы и календарь
- Кнопки «Тип» и «Частота» фильтруют всю страницу (столбцы, месяц, список, экс-даты, «Ещё получить») и запоминаются, строка под ними говорит, что отфильтровано: «Обычный» (привычный дивиденд, который повторяется), «Специальный» (разовая добавка), «Неизвестно» (такой выплаты нет в истории дивидендов Fidelity, тип не угадывается); от «Неделя» до «Год», «Неизвестно» для тикера без частоты (чаще всего его уже нет в портфеле). Оценочная выплата «Обычная», потому что повторяет обычный дивиденд; специальный показан один раз и не повторяется, здесь и в «Будущих выплатах» Аналитики дивидендов. В Списке есть колонки «Тип» и «Частота»
- Карточка «Доход от дивидендов» слева: годовой доход (оценка Fidelity), он же за месяц и за день, доходность и «Ещё получить» (что ещё придёт за период)
- Стрелки периода сдвигают двенадцать месяцев на год вперёд и назад до первого дивиденда в истории («Год вперёд» = с этого месяца); стрелки месяца переходят за край двенадцати месяцев, и период следует за ними, в прошлых месяцах показано то, что получено
- Месяц под столбцами: «Календарь» показывает сумму каждого дня и плитку на каждую выплату (тикер, название, сумма, доходность), «Список» - те же выплаты строками; клик по тикеру открывает его графики. Карточка «Будущие выплаты» Аналитики дивидендов ведёт на эту страницу
- Экс-дивидендные даты отмечены отдельно от выплат: пунктирная плитка «Экс-дата» в дне (только дата от Fidelity, та же, что в «Предстоящем», на следующие выплаты не переносится), колонка «Экс-дата» в Списке, а под ним экс-даты месяца, которых нет ни у одной выплаты; в суммы они не входят, кнопки «Статус» их не убирают

**Аналитика роста**
- Четыре карточки из дневной истории баланса, внесённых и снятых денег, позиций, сохранённых дневных закрытий и закрытых позиций, без других данных: «Стоимость» (баланс против внесённых денег, в панели «Даты» любые первый и последний день истории; у неё и у «Доходности» на строке названия те же кнопки периода, что у «Доходности позиций», от «Сегодня» до «Все», годовые - только когда история покрывает эти годы); «Доходность» (взвешенный по времени рост за период, взнос никогда не считается результатом, рядом пунктирная линия S&P 500: изменение цены SPY по дневным закрытиям с того же первого дня, без дивидендов, только когда закрытие есть на каждый показанный день); «Динамика доходности» (столбец на календарный год, первый год и незаконченный отмечены как неполные); «Доходность позиций» (карта или список позиций, секторов, типов бумаг или валют, в которых бумаги оценены: размер плитки - стоимость, цвет - результат от -15% до +15%, название и результат читаются на любом оттенке везде, где помещаются; «Сегодня» или твой полный доход за 2D, 3D (торговые дни), 1W, 2W, 3W, 1M, 2M, 3M, 4M, 6M, 9M, YTD, 1Y, 2Y, 3Y, 5Y или «Все» (с первой покупки), как в колонках TR «Позиций», в одной строке с прокруткой вбок; «Показать проданные» выводит под картой бумаги, проданные полностью за период). Чего нет в данных, то без числа: позиция без закрытия первого дня серая и говорит почему, продажи до первого прочитанного налогового года не показаны. Первым трём карточкам нужны операции каждого показанного счёта, без них они не показывают числа. Есть для каждого счёта Fidelity

**Качество**
- Все компании приложения Stocks по критериям качества Баффета и Мангера. Две вкладки: «Ядро качества» (деньги выше 0 в каждом из 5 лет, валовая маржа 40%+, ROIC 12%+, чистый долг ниже 3 EBITDA, покрытие процентов 4+, число акций не выросло за 5 лет, нет рискованного сектора и K-1) и «Качество + дивиденды» (то же и выплата до 75% свободного денежного потока, дивиденд не резали 5 лет, форма 1099). Поле с тем же списком, что в панели 🔍, сначала свёрнутым, добавляет готовые сочетания и отдельные правила (нажатие включает, повторное выключает, список остаётся открытым) через AND или OR, формула говорит, что спрошено; «Только понятные секторы» (включено по умолчанию) и «Оставлять N/A» - переключатели; таблица ищется, сортируется и фильтруется, как все, а выбор запоминается
- Оценка качества от -3 до 3: ниже 0 - столько стоп-факторов сработало (нет свободного денежного потока, чистый долг от 3 EBITDA, покрытие процентов ниже 4, выплата выше 80%, K-1, рискованный сектор), 3 - пройдены все шесть основных проверок; клик по строке показывает каждый критерий: значение, норму и результат
- Те же правила, готовые скринеры и столбцы (группа «Наше качество», выключены, пока ты их не включишь) работают на Позициях: «Стоп-факторы (скрыть плохие)» прячет доказанно плохие, «Кандидаты на продажу» показывает только их. В каждом правиле качества выбирается, чем считать строку без данных
- «Как пользоваться и сочетать фильтры»: гид со строкой на каждый критерий и готовыми сочетаниями, каждое применяется одним нажатием; на странице, в панели 🔍 и по кнопке «Гид по качеству» на Позициях

**Найди просадку**
- Бумаги портфеля против их простой скользящей средней дневных закрытий: по столбцу на каждую, в процентах (красный ниже средней, зелёный выше, сначала 20 самых низких), кнопки выбирают 10, 50, 100 или 200 дней, наведение на столбец показывает название, текущую цену, среднюю и разрыв; переключатель Hide no allocation убирает бумаги без стоимости. Ниже таблица с поиском и сортировкой: цена против средних 10D, 50D, 100D и 200D. Средние считаются по дневным закрытиям, которые приложение уже хранит для твоих тикеров (вкладка таблицы fidelity_price_closes); если закрытий меньше, чем нужно окну, стоит --, придуманной средней не бывает

**Defunds**
- Фонды показанных счетов Fidelity раскрыты в компании, которые они держат, по составам, что публикуют приложения 29 брендов ETF; строки сопоставляются так же, как в Watchlist хаба ETFs. «Фонды: что удалось раскрыть» перечисляет каждый фонд: стоимость, дату состава, вес, опознанный как бумаги, и статус; фонд вне 29 брендов или с неопубликованным либо не прочитанным целиком составом не раскрывается, и это написано. Компании: что ты держишь напрямую плюс твоя часть каждого фонда (стоимость фонда на опубликованный вес) и доля портфеля; клик по строке показывает фонды, через которые она пришла. Пересечение фондов: для каждой пары общие компании и сумма меньшего из двух весов. Секторы - это сектор компании из приложения Stocks в названиях Fidelity. Список фондов над таблицей компаний оставляет только компании выбранных фондов и добавляет столбец «Держат»: какие из них держат каждую. Составы читаются, только пока открыта эта страница или включён рентген, не чаще раза в 6 часов
- Ничего не пересчитывается и не оценивается: неопознанная часть фонда, нераскрытые фонды и наличные стоят отдельными суммами, и пока часть денег в фондах не раскрыта, каждая доля - нижняя граница, а её заголовок говорит «не меньше». Строки считаются одной компанией по идентификатору; строка бренда, который его не публикует или публикует не тот, что у других, присоединяется, только когда совпали и тикер, и название, и строка об этом говорит. Классы акций одного эмитента - одна компания; наличные, деривативы и неопознанные строки компаниями не бывают. Фонды внутри фондов раскрываются только на один уровень; иностранная акция и её американская расписка не объединяются

**Топ дивидендных акций**
- Каждая акция из приложения Stocks, которая платит дивиденды (текущая доходность выше 0: акция без дивидендов, с приостановленной или урезанной до нуля выплатой не попадает ни в список, ни в счётчик, ни в поиск, ни в список секторов, а медианы и доли тёмно-зелёного берутся по плательщикам), оценена по критериям твоих скринеров рейтингом от 0 до 100 (пройденные из посчитанных; критерий без данных по акции не пройден, критерий без данных ни по одной акции не учитывается; включены десять критериев, посчитанных compounders-scores по файлам акций (рост EPS за TTM и прошлый год, чистая маржа TTM и за 5 лет, валовая маржа и маржа FCF за 5 лет, CAPEX / Sales TTM, return on capital, ROE и ROIC за 5 лет: читаются из его части `rating`, ROE и ROIC за 5 лет - наш вариант), Forward P/E, Price/FCF, FCF Yield, «FCF Yield выше дивидендной доходности» как Да/Нет и оценка покрытия дивиденда), рядом «проверено N из M»: таблица с компанией, сектором, рейтингом, дивидендной доходностью, ростом дивиденда за 5 лет и серией роста, отсортирована по рейтингу, с поиском и отбором по сектору и строкой «Найдено: N, показано строк: M»; клик по строке раскрывает каждый критерий со значением, границей и одним из четырёх цветов (красный - не проходит, жёлтый - почти, светло-зелёный - проходит, тёмно-зелёный - с запасом; проходят только зелёные); каждая граница, ширина жёлтой зоны, доля тёмно-зелёной и три порога цвета рейтинга (по умолчанию 75, 50, 30) правятся в карточке порогов (там, где скринеры не дают числа, это наш вариант), пустое поле - значение по умолчанию, «Сброс» возвращает все
- Стоит на странице с прокруткой между «Аналитикой роста» и «Аналитикой дивидендов»; кнопка фильтра у заголовка плавно раскрывает и прячет пороги (по умолчанию скрыты), рейтинги меняются по мере ввода; те же пороги есть в панели 🔍, пока эта страница на экране

**Метрики**
- Шесть карточек из того, что у приложения уже есть: в каждой число, слово и шкала с отметкой портфеля. TWR: взвешенная по времени доходность за период (кнопки как у «Доходности позиций», от «Сегодня» до «Все», годовые - только когда история покрывает эти годы), внесённые и снятые деньги не считаются результатом; TWR, XIRR и линии «Аналитики роста» считаются от последнего баланса на первый день периода или раньше (YTD: 31 декабря), как на Сводке; S&P 500 (изменение цены SPY) и разница стоят рядом, только когда у приложения есть закрытия SPY за весь период (скрипт сам читает SPY раз в день, переустанови его и один раз запусти синхронизацию), иначе карточка говорит, что ряда нет. Рядом карточка XIRR (две равные половины одной строки, те же кнопки периода, подпись и число по центру трёх равных колонок): XIRR за период (взвешенная по деньгам, взносы и снятия в свои дни; от года - годовая ставка, меньше года - доходность периода, подпись говорит, что именно) рядом с XIRR тех же денег, вложенных в SPY. Для TWR, XIRR, Шарпа и Сортино нужны операции каждого показанного счёта, без них карточки так и говорят и не показывают число. P/E: средний по стоимости P/E твоих акций на шкале от 0x до 70x, считаются акции с положительным P/E, карточка пишет, сколько их из всех, остальные не входят. Волатильность: бета портфеля (строка «Итого» карточки «Счета») на шкале от 0 до 2, рынок - 1. Шарп и Сортино: последний год дневных доходностей баланса, приведённый к году корнем из 252; Шарп = (средняя дневная избыточная доходность x 252) / (std x sqrt 252), Сортино делит на отклонение вниз (цель 0); безрисковая ставка - SEC yield первой позиции SPAXX (0, если её нет); если за год меньше 200 дневных доходностей, карточки пишут, что данных недостаточно; слова от «Плохо» до «Отлично» - наши границы 0, 1, 2 и 3. Есть для каждого счёта Fidelity
- Стоит на странице с прокруткой между «Сводкой» и «Категориями» (её вкладка сразу после «Сводки»)
- Подсказка на заголовке каждой карточки простыми словами говорит, что значит число, даёт пример и объясняет, как его читать и как им пользоваться

**Закрытые**
- Позиции, закрытые за период (Сегодня, Месяц, Год, и год, когда прочитано больше одного): таблица карточки «Реализованная прибыль» Налогов как отдельная страница: счёт, дата продажи, количество, стоимость, выручка, краткосрочная, долгосрочная и итог, строка раскрывает свои лоты; сортировка, фильтры и итоги, которые им следуют; для каждого счёта Fidelity с закрытыми позициями, Roth тоже
- Позиция без лотов (ещё не прочитаны или Fidelity их не даёт) не имеет даты продажи, поэтому в итоги не входит: строка под ними говорит, сколько таких, и CSV тоже
- Колонка Last - цена одной акции сейчас, из Positions; `--` у тикера, которого не осталось ни в одном счёте

**Доход** (id страницы и адрес остаются `activity`)
- Дивиденды и проценты, одна строка на выплату: купленное по DRIP, остаток наличными, иностранный налог и сбор ADR
- Ожидаемые дивиденды приглушены, слева серая полоса; выплаченные строки новейшего дня (сегодня или последнего дня с данными) жирные на лёгком фоне, старые обычные
- Отметки qualified, non-qualified, tax-free, tax-deferred, строка итогов, периоды и фильтры

**Списки наблюдения**
- Отчёты Watchlist, Investments, Dividends, DRIPs с чипами ETFs, Stocks, Qualified и Ordinary
- Таблица Watchlist как Positions: сортировка кликом по названию, поле фильтра под каждым названием, классы капитализации
- ⬇ Экспорт списка: текст, список TradingView, CSV или буфер обмена, остальных отчётов - CSV
- Экспорт в отчётах, Закрытых и Категориях сохраняет то, что на экране: строки после фильтров колонок в порядке сортировки; в Закрытых за ними следует и строка итогов
- Investments показывает `--` у позиции, для которой Fidelity не даёт стоимость покупки

**Налоги**
- Налоговая сводка Fidelity по налогооблагаемым счетам; разбор дохода по налогам виден на Сводке, налоговые настройки - в настройках
- Налоговые годы Fidelity и ADP на налоговых карточках, каждый по своим федеральным правилам и правилам Нью-Джерси (2023-2026, супруги подают вместе); прошлый год окончательный, без прогноза, а чего для него не хватает, сказано словами вместо числа. Прошлый год считается, когда его последний расчётный лист - конца года (его суммы с начала года покрывают весь год, с проверкой по W-2, если он есть в ADP), сколько бы листов ни было в ADP. Если удержан и налог другого штата, Общая налоговая сводка показывает только федеральную часть и говорит почему
- Реализованная прибыль, Доход и Зарплата ADP Workforce по периодам, у каждой карточки свой: 1W, 2W, 3W, MTD, 4W/1M, 2M, QTD, 3M/1Q, 6M/2Q, 9M/3Q, YTD, 1Y, 2Y, 3Y, 5Y, «Все»; оценки налога (Общая налоговая сводка, Добавленный налог, Запас) по налоговому году
- Запас до следующей налоговой ступени: сколько ещё дохода помещается до федеральной ступени 22%, до конца ставки 0% для квалифицированных дивидендов и долгосрочной прибыли и до следующей ступени Нью-Джерси
- Реализованная прибыль: закрытые позиции за период с лотами, краткосрочная и долгосрочная по каждому счёту с налогом, Roth и другие защищённые счета одним числом без налога, сверка с налоговой сводкой Fidelity

**ADP 401k**
- Сводка: баланс и график, прибыль относительно взносов, взносы по источникам, доходы, фонд, распределение по налогам и фондам, ставки взносов
- Операции: все строки с начала плана, периоды, итоги взносов, денег работодателя и доходов
- Work: зарплата за год или период, оклад, пенсионные накопления (401(k) до налогов, Roth 401(k)) и льготы (каждое удержание ADP под своим названием: медицина, стоматология, зрение и прочее) с итогами и долями, возмещение отдельной строкой, каждый удержанный налог по видам с долей и названиями строк ADP, дополнительное удержание (сумма сверх обычного налога из формы W-4, федеральная и штата, точно из PDF каждого расчётного листа, даже если она ни разу не менялась; показано как часть строк налогов и не прибавляется второй раз; пока ни один PDF не прочитан - оценка) и W-2 из ADP Workforce. Каждый расчётный лист из списка ADP читается один раз и остаётся в Google Sheet, даже когда ADP его больше не показывает; из PDF хранятся только две дополнительные суммы
- Сессия держится, пока включён 👀

**Настройки и Гайд**
- Тема, язык, размер текста, палитра, переключатели 👀 и 🔔
- 🇺🇸 🇷🇺 переключает сразу все тексты: страницы, подсказки, уведомления, причины неудачного чтения или фильтра, журнал скрипта и панель скрипта на Fidelity и ADP. Названия, секторы, частота выплат и другие значения остаются такими, как их пишут Fidelity и репозитории данных
- 🔔 уведомления всплывающими окнами в странице, с картой всех уведомлений
- Script audit: что скрипт сделал последним, по действиям и счетам
- Зашифрованный экспорт и импорт настроек в другой браузер или на телефон
- Сброс и полный сброс
- Гайд со справочником колонок и поиском

[к оглавлению](#toc)

<a id="ne-rabotaet"></a>
## Если что-то не работает

### Google не спрашивает доступ к Google Sheets заново

«Отключить» в ⚙️ Настройках забывает вход и сохранённый email, поэтому следующее подключение всегда показывает экран согласия Google

Если Google впустил без доступа к Google Sheets, приложение пишет об этом и само забывает email: нажми ☁️ (или «Подключить Google» в ⚙️ Настройках) ещё раз и отметь галочку Google Sheets

Если экран согласия нужен заново:

1. Открой https://daggerok.github.io/accounts/
2. В ⚙️ Настройках нажми «Отключить» (если такой кнопки нет, сначала подключись)
3. Нажми ☁️ (или «Подключить Google» в ⚙️ Настройках) и отметь Google Sheets, если галочка будет

[к оглавлению](#toc)

<a id="zapusk"></a>
## Запуск для разработки

Bun, Parcel, React 19, TypeScript, Tailwind 4. Код в `src/`: `viewer` (приложение на React), `shared` (без фреймворков: модель данных, парсер, клиент Sheets), `userscript` (скрипт Tampermonkey: чтение страницы, панель, вход, запись в Sheets), `build` (сборка скрипта, CSP)

```bash
bun install
bun run serve        # http://localhost:1237, с dev-скриптом по адресу /accounts-sync.user.js
bun test
bun run typecheck
bun run build        # dist/: страница и скрипт
```

- Поток данных: Fidelity -> скрипт -> твоя Google Sheet -> страница; в таблицу пишет только вкладка Fidelity, вкладки называются `fidelity_*`, `adp_mykplan_*`, `adp_workforce_*` (имена заголовков в snake_case, заданы в `src/shared`)
- Показатели компаундеров берутся из клона `compounders-scores` в этой папке (`git clone git@github.com:daggerok/compounders-scores.git compounders-scores`, в gitignore), иначе из https://daggerok.github.io/compounders-scores/api/index.json ; `?api=local` или `?api=remote` выбирает сторону принудительно
- Pull request запускает тесты, проверку типов, сборку и проверку версии; main публикует GitHub Pages. Повышай `version` в `package.json` при каждом изменении скрипта, Tampermonkey обновляется по нему
- Откат идёт через revert pull request (`gh pr revert <number>`); если он затронул скрипт, подними `version` выше живой, иначе сборка откажет

[к оглавлению](#toc)

<a id="otkaz"></a>
## Отказ от ответственности

Логотипы компаний берутся из данных Stocks (Wikimedia Commons, с изменённым размером; авторы в https://daggerok.github.io/Stocks/api/stocks/logos/credits.html ); это товарные знаки их владельцев, они только обозначают компанию

[к оглавлению](#toc)

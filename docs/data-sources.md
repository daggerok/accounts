# Data this app reads

| Data | Local clone (found first) | Published (found second) |
|---|---|---|
| compounder measures of stocks: today's values and the levels of the nine criteria | `compounders-scores/` in this folder | https://daggerok.github.io/compounders-scores/api/index.json |

Clone it once, from this folder (the folder is in `.gitignore`):

    git clone git@github.com:daggerok/compounders-scores.git compounders-scores

Without the clone the app reads the published address. `?api=local` or `?api=remote` in the page address forces one side. `bun run serve` serves the clone as `/compounders-scores/api/` (`.proxyrc.js`). The columns come in two groups of the Positions columns window, Our columns: Compounder criteria and Our columns: Compounder measures, all hidden until you turn them on; their names, hints and levels come from the dataset itself. Read only while one of them is shown, sorted by or filtered, or the columns window is open. The copy in the browser keeps the version of the data (the time and contents of `index.json`): the small index is asked at once on every page open or reload, then every 5 minutes while the tab is open and when you come back to the tab, and the columns are read again only when a newer version is published. ↻ Compounder data in the head of the columns window reads them at once; a dataset that does not answer leaves the table as it was

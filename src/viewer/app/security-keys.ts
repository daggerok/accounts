/// <reference lib="esnext" />
// Which rows of the published fund holdings are one security: the matching of the Watchlist of the ETFs hub, a copy of
// github.com/daggerok/ETFs src/main.tsx at commit faaf77c (PR 164: `numberOrNull`, `firstCell` and everything from
// `MISSING_TOKENS` to `securityKeys`). Nothing in them is changed here: a change of the matching is made in
// the hub first and copied. What accounts adds is in app/look-through.ts

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '' || value.trim() === '-') return null;
  const parsed = Number(value.replace(/[$,%\s,]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/** First cell among `names` whose value is not blank or a dash placeholder. */
function firstCell(cells: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    const value = cells[name];
    if (value !== undefined && value !== null && !MISSING_TOKENS.has(String(value).trim().toUpperCase())) return value;
  }
  return '';
}

const MISSING_TOKENS = new Set(['', '-', '--', '—', '–', 'N/A', 'NA', 'NONE', 'NULL']);

/**
 * Treats blank / dash / N/A-style placeholders as missing. All-zero CUSIPs
 * (published as `000000000` verbatim by some EDGAR N-PORT filings) also count
 * as missing, so identifier-less rows fall through to the name instead of
 * collapsing into one garbage key.
 */
function cleanKeyPart(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text || MISSING_TOKENS.has(text.toUpperCase())) return '';
  if (/^0+$/.test(text)) return '';
  return text.toUpperCase();
}

// ---- security identity of a holding (ETF-C3): the Watchlist merges rows of one security, never rows that only share a ticker ----

/** Value of an identifier character: 0-9, then A-Z as 10..35, then the CUSIP extras * @ # (-1 for anything else). */
function idCharValue(c: string): number {
  return '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#'.indexOf(c);
}

/** A 9-character CUSIP (or CINS) with a valid check digit. */
function isCusip(text: string): boolean {
  if (!/^[0-9A-Z*@#]{8}[0-9]$/.test(text)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const value = idCharValue(text.charAt(i)) * (i % 2 ? 2 : 1);
    sum += Math.floor(value / 10) + (value % 10);
  }
  return (10 - (sum % 10)) % 10 === Number(text.charAt(8));
}

/** A 12-character ISIN: country, 9-character national code, Luhn check digit over the letters expanded to numbers. */
function isIsin(text: string): boolean {
  if (!/^[A-Z]{2}[0-9A-Z]{9}[0-9]$/.test(text)) return false;
  let digits = '';
  for (let i = 0; i < text.length; i++) digits += String(idCharValue(text.charAt(i)));
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits.charAt(digits.length - 1 - i));
    if (i % 2) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** A 7-character SEDOL (no vowels) with a valid check digit. */
function isSedol(text: string): boolean {
  if (!/^[0-9B-DF-HJ-NP-TV-Z]{6}[0-9]$/.test(text)) return false;
  const weights = [1, 3, 1, 7, 3, 9, 1];
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += idCharValue(text.charAt(i)) * weights[i];
  return sum % 10 === 0;
}

/** A 12-character FIGI (BBG prefix, no vowels). */
function isFigi(text: string): boolean {
  return /^BBG[0-9B-DF-HJ-NP-TV-Z]{8}[0-9]$/.test(text);
}

const identifierKeyCache: Map<string, string[]> = new Map();

/**
 * Namespaced keys of one identifier cell (already cleaned and upper case), recognized by format and check digit whatever
 * column it came from (Vanguard's CUSIP column also holds SEDOLs and ISINs): `C:` CUSIP, `I:` ISIN, `F:` FIGI, `S:` SEDOL.
 * A U.S. or Canadian ISIN, or one built on a CINS, also gives its CUSIP, a British or Irish one its SEDOL, so brands that
 * publish different identifiers of one security still meet. All-digit CUSIPs and SEDOLs that lost a leading zero in a
 * spreadsheet are padded back. Anything else (cash lines, option symbols, swaps, internal codes) gives none.
 */
function identifierKeys(text: string): string[] {
  const cached = identifierKeyCache.get(text);
  if (cached) return cached;
  let keys: string[] = [];
  if (isFigi(text)) keys = [`F:${text}`];
  else if (isIsin(text)) {
    keys = [`I:${text}`];
    const national = text.slice(2, 11);
    if ((/^(US|CA)/.test(text) || /^[A-Z]/.test(national)) && isCusip(national)) keys.push(`C:${national}`);
    if (/^(GB|IE|GG|JE|IM)00/.test(text) && isSedol(text.slice(4, 11))) keys.push(`S:${text.slice(4, 11)}`);
  } else if (isCusip(text)) keys = [`C:${text}`];
  else if (/^\d{8}$/.test(text) && isCusip(`0${text}`)) keys = [`C:0${text}`];
  else if (isSedol(text)) keys = [`S:${text}`];
  else if (/^\d{6}$/.test(text) && isSedol(`0${text}`)) keys = [`S:0${text}`];
  identifierKeyCache.set(text, keys);
  return keys;
}

/** Cells that may hold a security identifier, in the order their values are tried. */
const SECURITY_ID_COLUMNS = ['CUSIP', 'ISIN', 'FIGI', 'SEDOL', 'Identifier', 'Security ID'];

/** Legal-form and share-class words dropped from a name before a match. */
const NAME_NOISE_WORDS = ['INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LIMITED', 'PLC', 'LLC', 'THE', 'CL', 'CLASS', 'COM', 'COMMON', 'STOCK', 'SHS', 'SHARES', 'ORD', 'NPV'];

/** More words dropped when the ticker matches too: by name alone HULIC REIT is not HULIC. */
const TICKER_MATCH_NOISE_WORDS = ['COS', 'COMPANIES', 'CLAS', 'REIT', 'PUBLIC', 'SE', 'AG', 'SA', 'NV', 'ASA', 'SPA', 'AB', 'OYJ', 'LP', 'PARTNER'];

/** The depositary receipt wording and all after it (SAP ADR REPRESENTING = SAP SE): the ticker already says which listing. */
const RECEIPT_TAIL = /\b((SP|SPON|SPONS|SPONSORED|UNSPONSORED)[\s-]+)?(ADR|ADS|AMERICAN DEPOSIT[AO]RY)\b.*$/;

/** Abbreviations and variants some brands print, in one spelling for the ticker+name match. */
const NAME_ABBREVIATIONS: Record<string, string> = { PPTYS: 'PROPERTIES', FINANCE: 'FINANCIAL' };

/** US state after the legal form (Kimco Realty Corp/MD). Never a slash inside a name: USD/CHF FWD stays apart from USD/SGD FWD. */
const STATE_SUFFIX = /\b(INC|CORP|CO|LTD|BANCORP|TRUST|TR)\.?\s*\/[A-Z]{2}\s*$/;

/** Words of another issue of the same issuer (preferred, depositary and unit shares, notes), which shows the common stock's ticker. ADRs and LP units are not one. */
const OTHER_ISSUE = /%|\b(PREF\w*|PFD|PRF|PERP\w*|CUM|CUMU\w*|CONV\w*|DRC|REPSTG|CAP TR|CAPITAL TRUST|SERIES|SENIO\w*|NOTES?|SECS|FIXED)\b|(?<!\bAMERICAN )\bDEPOSI\w*|(?<!\b(LP|PARTNERS) )\bUNITS\b/i;

/** Name in upper case without punctuation or legal-form words (Apple Inc. = APPLE INC): the match of a row by its name alone. */
function plainNameKey(name: string): string {
  return name.toUpperCase().replace(/&/g, ' AND ').split(/[^A-Z0-9]+/).filter(word => word && NAME_NOISE_WORDS.indexOf(word) < 0).join(' ');
}

const securityNameCache: Map<string, string> = new Map();

/**
 * Name in one spelling for the ticker+name match: also no share-class letter or state suffix (ALPHABET CLASS A =
 * Alphabet Inc, McDonald's Corp = MCDONALDS). The class letter adds nothing here: the match also needs the same ticker,
 * and GOOGL and GOOG differ in it.
 */
function securityNameKey(name: string): string {
  const cached = securityNameCache.get(name);
  if (cached !== undefined) return cached;
  const text = name.toUpperCase().replace(/['’]/g, '').replace(STATE_SUFFIX, '$1').replace(RECEIPT_TAIL, ' ').replace(/\b(CLASS|CLAS|CL)\b[\s.-]*[A-Z]\b/g, ' ');
  const key = plainNameKey(text).split(' ').filter(word => TICKER_MATCH_NOISE_WORDS.indexOf(word) < 0).map(word => NAME_ABBREVIATIONS[word] || word).join(' ');
  securityNameCache.set(name, key);
  return key;
}

/**
 * True for two spellings of one company name: the shorter one starts the longer one, spaces aside (ILLINOIS TOOL =
 * ILLINOIS TOOL WORKS), or both start with the same two words (ROYAL CARIBBEAN GROUP = ROYAL CARIBBEAN CRUISES). Only
 * asked about rows of one ticker, never about another issue (`OTHER_ISSUE`).
 */
function isSameCompanyName(a: string, b: string): boolean {
  // two dates or numbers that differ are two contracts (USD CHF FWD 20261201 and 20261216)
  const numbers = (name: string): string => (name.match(/\d+/g) || []).join(' ');
  if (numbers(a) && numbers(b) && numbers(a) !== numbers(b)) return false;
  const [first, second] = a.split(' ');
  const words = b.split(' ');
  if (second && first.length > 2 && second.length > 2 && words[0] === first && words[1] === second) return true;
  const x = a.replace(/ /g, '');
  const y = b.replace(/ /g, '');
  const short = x.length < y.length ? x : y;
  return short.length >= 5 && (x.length < y.length ? y : x).startsWith(short);
}

/** Asset classes of debt (bonds, notes, bills, loans, mortgage and asset-backed) in the brands' Asset Class or Asset Category cells, N-PORT codes included. */
const DEBT_CLASS = /\b(fixed income|bonds?|treasur\w*|debt|dbt|notes?|bills?|govt|government|municipal|muni|loans?|lon|mbs|abs|cmo|remic|agency|sovereign|yankee|mortgage|asset backed|fnma|fhlmc|gnma|umbs)\b/i;

const debtClassCache: Map<string, boolean> = new Map();

/** True for a debt row: a debt asset class, a coupon or a maturity date. Its ticker is the issuer's, so it never meets the issuer's stock by ticker and name. */
function isDebtRow(cells: Record<string, unknown>): boolean {
  const classes = [cells['Asset Class'], cells['Asset Category'], cells['Security Type'], cells.Type];
  for (let i = 0; i < classes.length; i++) {
    const text = String(classes[i] ?? '');
    if (!text) continue;
    let debt = debtClassCache.get(text);
    if (debt === undefined) {
      debt = DEBT_CLASS.test(text);
      debtClassCache.set(text, debt);
    }
    if (debt) return true;
  }
  const coupon = cleanKeyPart(cells.Coupon) || cleanKeyPart(cells['Coupon (%)']);
  if (coupon && Number.isFinite(Number(coupon.replace(/[%,\s]/g, '')))) return true;
  return /\d/.test(cleanKeyPart(cells.Maturity) || cleanKeyPart(cells['Maturity Date']));
}

/** Ticker in one spelling for the ticker+name match: BRK/B, BRK.B, BRK-B are one; U.S. exchange codes (AAPL UW, NVDA.O) are dropped. */
function securityTickerKey(ticker: string): string {
  return ticker.replace(/\.(O|N|OQ)$/, '').replace(/[\s./-]+/g, ' ').replace(/ (US|UN|UW|UQ|UR|UA|UP|UF|UV)$/, '').trim();
}

/** Watchlist identity of one holding row: `key` merges rows, `shown` is the Ticker cell, `ticker` the real ticker for Copy Tickers ('' when none). */
type SecurityKey = { key: string; shown: string; ticker: string };

/**
 * Groups holding rows (header -> cell, from object and array pages alike) into securities and returns each row's key.
 * Rows are one security when they share a CUSIP, ISIN, FIGI or SEDOL (`identifierKeys`). A row without one of those
 * is matched by its other identifier text (cash lines, option symbols), or else by ticker and name.
 * Ticker and name (plus debt or not: a bond carries its issuer's ticker) also join identified groups that publish
 * different identifier kinds (one brand only SEDOLs, another only CUSIPs), but only when no two groups of that ticker
 * and name disagree on a CUSIP, ISIN or SEDOL (FIGIs are not compared: VanEck publishes the composite FIGI of a stock,
 * Schwab another level of it), and a row without identifiers joins an identified group only when exactly one group has
 * its ticker and name (or, failing that, another spelling of it, `isSameCompanyName`). The name as printed is matched
 * first, then in one spelling (`securityNameKey`). A mislabelled row takes no part. A ticker alone never merges anything: Vanguard's `T` on Treasuries stays apart from AT&T,
 * MRK GY from MRK, 000100 of Yuhan from 000100 of TCL. The key is the group's first identifier (CUSIP, else ISIN,
 * FIGI, SEDOL), the shown text its main ticker (else the identifier, else the name).
 */
function securityKeys(rows: Array<Record<string, unknown>>): SecurityKey[] {
  const count = rows.length;
  const parent: number[] = new Array(count);
  // per group root: the first CUSIP, ISIN, SEDOL and FIGI key seen in the group ('' = none)
  const cusip: string[] = new Array(count);
  const isin: string[] = new Array(count);
  const sedol: string[] = new Array(count);
  const figi: string[] = new Array(count);
  const strong: boolean[] = new Array(count);
  const primary: string[] = new Array(count);
  // ticker, name and debt or not: with the name as printed, and in one spelling
  const exactPairs: string[] = new Array(count);
  const pairs: string[] = new Array(count);
  const tickers: string[] = new Array(count);
  const names: string[] = new Array(count);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    let at = index;
    while (parent[at] !== root) {
      const next = parent[at];
      parent[at] = root;
      at = next;
    }
    return root;
  };
  const identified = (root: number): boolean => !!(cusip[root] || isin[root] || sedol[root] || figi[root]);
  const union = (a: number, b: number): void => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA === rootB) return;
    const low = rootA < rootB ? rootA : rootB;
    const high = rootA < rootB ? rootB : rootA;
    parent[high] = low;
    if (!cusip[low]) cusip[low] = cusip[high];
    if (!isin[low]) isin[low] = isin[high];
    if (!sedol[low]) sedol[low] = sedol[high];
    if (!figi[low]) figi[low] = figi[high];
  };
  const firstByLink: Map<string, number> = new Map();
  const link = (key: string, index: number): void => {
    const first = firstByLink.get(key);
    if (first === undefined) firstByLink.set(key, index);
    else union(first, index);
  };
  for (let i = 0; i < count; i++) {
    const cells = rows[i];
    parent[i] = i;
    cusip[i] = '';
    isin[i] = '';
    sedol[i] = '';
    figi[i] = '';
    let other = '';
    for (let c = 0; c < SECURITY_ID_COLUMNS.length; c++) {
      const raw = cells[SECURITY_ID_COLUMNS[c]];
      if (raw === undefined || raw === null || raw === '') continue;
      const value = cleanKeyPart(raw);
      if (!value) continue;
      const keys = identifierKeys(value);
      if (!keys.length && !other) other = value;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        const kind = key.charAt(0);
        if (kind === 'C' && !cusip[i]) cusip[i] = key;
        else if (kind === 'I' && !isin[i]) isin[i] = key;
        else if (kind === 'S' && !sedol[i]) sedol[i] = key;
        else if (kind === 'F' && !figi[i]) figi[i] = key;
      }
    }
    const ticker = cleanKeyPart(cells.Ticker) || cleanKeyPart(cells.Symbol);
    const name = String(cells.Name || cells['Security Name'] || cells.Description || '').trim();
    const nameKey = securityNameKey(name);
    strong[i] = identified(i);
    tickers[i] = ticker;
    names[i] = name;
    const debt = ticker && isDebtRow(cells) ? 'debt' : '';
    exactPairs[i] = ticker ? `P:${securityTickerKey(ticker)}|${plainNameKey(name)}|${debt}` : '';
    pairs[i] = ticker ? `P:${securityTickerKey(ticker)}|${nameKey}|${debt}` : '';
    const plain = ticker || strong[i] || other ? '' : plainNameKey(name);
    primary[i] = strong[i] ? '' : other ? `D:${other}` : plain ? `N:${plain}` : '';
    if (cusip[i]) link(cusip[i], i);
    if (isin[i]) link(isin[i], i);
    if (sedol[i]) link(sedol[i], i);
    if (figi[i]) link(figi[i], i);
    if (primary[i]) link(primary[i], i);
  }
  // the ticker most rows of an identifier group carry names the group. One brand's mislabelled row (GOOGL on the GOOG
  // CUSIP) is a rare ticker there that is another group's own: it takes no part in the ticker+name match
  const tickerCounts: Array<Map<string, number> | undefined> = new Array(count);
  for (let i = 0; i < count; i++) {
    if (!tickers[i]) continue;
    const root = find(i);
    const counts = tickerCounts[root] || (tickerCounts[root] = new Map());
    const ticker = securityTickerKey(tickers[i]);
    counts.set(ticker, (counts.get(ticker) || 0) + 1);
  }
  const mainTicker: string[] = new Array(count);
  const mainCount: number[] = new Array(count);
  // per ticker the most rows an identified group whose own ticker it is has of it
  const ownCount: Map<string, number> = new Map();
  tickerCounts.forEach((counts, root) => {
    let best = 0;
    counts?.forEach((n, ticker) => {
      if (n > best) {
        best = n;
        mainTicker[root] = ticker;
      }
    });
    mainCount[root] = best;
    if (identified(root)) ownCount.set(mainTicker[root], Math.max(best, ownCount.get(mainTicker[root]) || 0));
  });
  const mislabelled: boolean[] = new Array(count);
  for (let i = 0; i < count; i++) {
    if (!tickers[i]) continue;
    const root = find(i);
    const ticker = securityTickerKey(tickers[i]);
    const here = tickerCounts[root]!.get(ticker)!;
    mislabelled[i] = here * 4 < mainCount[root] && (ownCount.get(ticker) || 0) > here * 10;
  }
  const nameOfPair = (pair: string): string => pair.split('|')[1];
  const tickerOfPair = (pair: string): string => `${pair.slice(0, pair.indexOf('|'))}${pair.slice(pair.lastIndexOf('|'))}`;
  const identifiedByKey = (keys: string[]): Map<string, number[]> => {
    const groups: Map<string, number[]> = new Map();
    for (let i = 0; i < count; i++) {
      if (!keys[i] || !strong[i] || mislabelled[i]) continue;
      const list = groups.get(keys[i]);
      if (list) list.push(i);
      else groups.set(keys[i], [i]);
    }
    return groups;
  };
  // ticker and name join identified groups of different identifier kinds, unless two of them disagree (then none join)
  const joinIdentified = (groups: Map<string, number[]>): void => groups.forEach(list => {
    if (list.length < 2) return;
    let seenCusip = '';
    let seenIsin = '';
    let seenSedol = '';
    for (let n = 0; n < list.length; n++) {
      const root = find(list[n]);
      if (cusip[root] && seenCusip && cusip[root] !== seenCusip) return;
      if (isin[root] && seenIsin && isin[root] !== seenIsin) return;
      if (sedol[root] && seenSedol && sedol[root] !== seenSedol) return;
      seenCusip = seenCusip || cusip[root];
      seenIsin = seenIsin || isin[root];
      seenSedol = seenSedol || sedol[root];
    }
    for (let n = 1; n < list.length; n++) union(list[0], list[n]);
  });
  // the name as printed first, then in one spelling: a looser name only adds matches, it never undoes an exact one
  const exactGroups = identifiedByKey(exactPairs);
  joinIdentified(exactGroups);
  const looseGroups = identifiedByKey(pairs);
  joinIdentified(looseGroups);
  // the identified rows by ticker and debt or not, for the other-spelling match below
  const groupsByTicker: Map<string, number[]> = identifiedByKey(pairs.map(pair => (pair ? tickerOfPair(pair) : '')));
  // the one group all these rows are in, else -1
  const onlyGroup = (list: number[] | undefined): number => {
    if (!list || !list.length) return -1;
    const target = find(list[0]);
    for (let n = 1; n < list.length; n++) if (find(list[n]) !== target) return -1;
    return target;
  };
  // a row without identifiers joins the one identified group of its ticker and name (else of its ticker and another
  // spelling of the name), else the other such rows
  const firstWeakByPair: Map<string, number> = new Map();
  for (let i = 0; i < count; i++) {
    if (!pairs[i] || strong[i] || identified(find(i))) continue; // its group may already have joined an identified one
    let list = exactGroups.get(exactPairs[i]);
    if (onlyGroup(list) < 0) list = looseGroups.get(pairs[i]);
    if (!list && !OTHER_ISSUE.test(names[i])) {
      list = groupsByTicker.get(tickerOfPair(pairs[i]))?.filter(n => !OTHER_ISSUE.test(names[n]) && isSameCompanyName(nameOfPair(pairs[n]), nameOfPair(pairs[i])));
    }
    const target = onlyGroup(list);
    if (target >= 0) {
      union(target, i);
      continue;
    }
    const first = firstWeakByPair.get(pairs[i]);
    if (first === undefined) firstWeakByPair.set(pairs[i], i);
    else union(first, i);
  }
  const byRoot: Array<SecurityKey | undefined> = new Array(count);
  const groupTicker: string[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const root = find(i);
    if (tickers[i] && !groupTicker[root] && (!mainTicker[root] || securityTickerKey(tickers[i]) === mainTicker[root])) groupTicker[root] = tickers[i];
  }
  const out: SecurityKey[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const root = find(i);
    let resolved = byRoot[root];
    if (!resolved) {
      const id = cusip[root] || isin[root] || figi[root] || sedol[root] || primary[root];
      const ticker = groupTicker[root] || '';
      resolved = { key: id || pairs[root] || `R:${root}`, shown: ticker || id.replace(/^[A-Z]:/, '') || names[root], ticker };
      byRoot[root] = resolved;
    }
    out[i] = resolved;
  }
  return out;
}

export { OTHER_ISSUE, SECURITY_ID_COLUMNS, cleanKeyPart, firstCell, identifierKeys, isDebtRow, isSameCompanyName, numberOrNull, securityKeys, securityNameKey };

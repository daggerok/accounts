# ARENA.md: handoff for the next session

**Contents**

- [English](#english)
  - [1. Context](#1-context)
  - [2. The user's rules](#2-the-users-rules-from-the-user-messages)
  - [3. What has happened so far](#3-what-has-happened-so-far-history-and-incidents)
  - [4. How to set up and verify](#4-how-to-set-up-and-verify-sandbox-facts)
  - [5. Pattern used so far](#5-pattern-used-so-far-follow-it)
  - [6. Status table](#6-status-table)
  - [6a. Changes already made](#6a-changes-already-made-findings-1-and-2)
  - [7. Details per open finding](#7-details-per-open-finding)
  - [8. Pending corrections](#8-pending-corrections-do-these-first-as-their-own-commit-or-pr-edit)
  - [9. What the next session should do first](#9-what-the-next-session-should-do-first)
- [Русский](#русский)
  - [1. Контекст](#1-контекст)
  - [2. Правила пользователя](#2-правила-пользователя-из-его-сообщений)
  - [3. Что уже произошло](#3-что-уже-произошло-история-и-инциденты)
  - [4. Как настроить и проверить](#4-как-настроить-и-проверить-факты-о-песочнице)
  - [5. Используемый шаблон работы](#5-используемый-шаблон-работы-следуй-ему)
  - [6. Таблица статусов](#6-таблица-статусов)
  - [6a. Уже сделанные изменения](#6a-уже-сделанные-изменения-находки-1-и-2)
  - [7. Детали по открытым находкам](#7-детали-по-открытым-находкам)
  - [8. Ожидающие исправления](#8-ожидающие-исправления-сделать-первыми-отдельным-коммитом-или-правкой-pr)
  - [9. С чего начать следующей сессии](#9-с-чего-начать-следующей-сессии)

---

# English

Read this file fully before touching anything. It is the single source of truth for the review work on this branch.

## 1. Context

- Repository: `daggerok/accounts` (own viewer of your accounts). A Tampermonkey userscript reads Fidelity and ADP pages read-only into the user's own Google Sheet; the viewer is served from GitHub Pages. No server, no API keys.
- Version at base: `0.1.166`.
- Base commit of this work: `82be652` on `main` (`fix(scroll): ... (#892)`).
- Working branch: `arena/60a124de-accounts`. Never switch branches, never rename it, never push elsewhere. Open PRs only from this branch.
- Pull request: **#893** (`https://github.com/daggerok/accounts/pull/893`), base `main`, state OPEN.
- Language: the user talks to you in **Russian**. Final answers to the user are in Russian. Code, commit messages, and this file stay in English (the Russian part of this file is a translation).
- The user reviews what you did. Do not change files, create branches, or open PRs unless asked. For this task the user has asked for the fixes, so fixes are expected, but only the listed ones.

## 2. The user's rules (from the user's messages)

1. **One finding = one fix = one commit.** Do not batch findings.
2. **Commit and push as you go.** Finish a fix, run the checks, commit, push to `origin arena/60a124de-accounts`, and only then start the next finding. The user needs the work saved if the session stops.
3. Each commit marks its own row in the table below as `done`.
4. Before a new session starts work, it should report status back to the user in Russian, short and factual.
5. If something fails or the history looks wrong, stop and tell the user. Do not silently rebuild or force-push.

## 3. What has happened so far (history and incidents)

- Commits made in order (current hashes on the branch):
  - `6c442bd` docs: add arena agentic setup with the review findings
  - `069d8e1` fix(userscript): take a page message only from the browser itself (finding 1)
  - `cda3664` test(userscript): cover the portfolio read decision (finding 2)
  - `54731da` docs(arena): write down the remaining work for findings 3-12
  - `0f1856d` docs(arena): make the handoff self-contained for a new session
- **Incident:** during the session the first three commits (`5346f83`, `0d3bc17`, `15bea64`) disappeared from git history. The branch fell back to `82be652`, and the objects could not be found. The working-tree files were still there. The content was rebuilt as `6c442bd`, `069d8e1`, `cda3664`. The cause is unknown. The new session should check `git reflog` and `git cat-file -t 15bea64` once at the start, and report the result. Do not force-push.
- **Overstated claim in PR #893:** its body says "each commit was tested on its own". That is not accurate. Commit `6c442bd` is docs only (nothing run). Commit `069d8e1` was checked with the relevant test files (`message-trust`, `bridge`, `inject`) plus a per-file typecheck, not the full suite. Commit `cda3664` was checked with the full suite (2508 pass). Correct the PR body (see section 8, item A).
- **CI failure on PR #893 (run `52398754780`, job `build`):** only the `version-guard` step failed. Tests, typecheck and build passed. The guard compares the built userscript with the live one on Pages; the body had changed but `version` in `package.json` was still `0.1.166`. Fix: commit `470340c` bumps it to `0.1.167`. Local `version-guard` cannot prove this (the live script is unreachable from the sandbox: `ECONNRESET`), so only CI can confirm it. Lesson: after every push, check CI with `gh run list --branch arena/60a124de-accounts` and read the failing step.
- **Second CI run (`52601844532`):** the `bun test` step failed once in `src/viewer/ui/use-outside-copied.test.tsx:75`, a timing test (real `sleep(40)` / `sleep(60)`). It passed on re-run (`gh run rerun --failed`). It is a flaky test, not caused by this PR. Recorded as an open item in section 8.
- **Local branch divergence:** the sandbox's local branch fell back to `82be652` again before the version commit; the remote had all commits up to `bf9ca5d`. The version commit was rebased onto the remote head (no force-push). The local working tree was checked against the remote before anything was removed.
- The user asked (message 2 of the session) for the status of finished and unfinished work. The honest answer is: 2 of 12 findings are fixed, and the work is saved in the PR.

## 4. How to set up and verify (sandbox facts)

Environment quirks seen in this sandbox:
- `bun` may be missing from PATH after a restart. Fix: `npm install -g bun` (gave bun 1.5.0). The repo pins `.bun-version` 1.4.5, but 1.5.0 works.
- `node_modules` may be missing after a restart. Fix: `bun install --frozen-lockfile --use-system-ca`. **Plain `bun install --frozen-lockfile` fails** with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` for `scores-core@github:...`; the `--use-system-ca` flag is required because the sandbox proxy CA is not in Bun's store.
- GitHub SSH (`git@github.com`) is blocked here. Use HTTPS. `git push origin <branch>` works over HTTPS.
- `gh` is `/usr/bin/gh` (v2.23). `gh pr` works with the configured auth. Never ask for tokens.

Checks (run what the step needs; the full set before every push of a code change):

| Check | Command | Time | Expected |
| --- | --- | --- | --- |
| Full tests | `bun test` | ~80-90 s | `2508 pass, 0 fail` at `cda3664`. Bigger after new tests. |
| Per-file tests | `bun test <path>` | seconds | pass |
| Typecheck, changed files | `bun src/build/typecheck.ts <files...>` | seconds | `typecheck: N files clean` |
| Typecheck, full | `bun run typecheck` | ~330 s | `typecheck: 1036 files clean` at base (per-file `tsc`, not a tsconfig; `src/build/typecheck.ts` is the only type gate) |
| Build | `bun run build-github-pages` | ~1 min | exit 0; produces `dist/` (gitignored) |
| Version guard | `bun src/build/version-guard.ts` | seconds | in the sandbox: `version guard skipped` (live script unreachable). Only CI proves it. Rule: if the userscript body changed, `version` in `package.json` must be newer than the live one (`0.1.166` at base). |
| CI status | `gh run list --repo daggerok/accounts --branch arena/60a124de-accounts --limit 3` | seconds | latest run `conclusion: success`. Failing job: `gh run view <id> --repo daggerok/accounts` (log download may fail; the step list is in `gh api repos/daggerok/accounts/actions/runs/<id>/jobs`). |

Notes:
- Test files need `/// <reference types="bun" />` at the top or typecheck reports `Cannot find module 'bun:test'`.
- `src/test/no-network.ts` is a preload; no test may reach the network.
- Happy-dom is used for DOM tests (`GlobalRegistrator`).
- Running `bun test` on the whole `src/userscript/` folder takes ~15 s. Use it for userscript changes.

## 5. Pattern used so far (follow it)

- When a handler mixes decisions and side effects, move the decision into a pure exported function and test that. Example: `planRead` and `readNotice` in `src/userscript/portfolio.ts` (lines ~75-115). Keep the handler's order exactly as it was.
- A pure function's return type must allow what the caller passes. `readNotice` takes `outage: string | null` (the type `outageText` returns); a `string` type broke typecheck once.
- Each fix that changes behaviour gets a test that fails without the fix. Each finding that only adds tests may not change behaviour; if a real bug is found while testing, it goes into its own commit.
- Do not put `isTrusted` checks into code whose tests dispatch synthetic events to it, unless the tests are changed too (that was tried for `inject.ts` and broke 6 tests; it was reverted).

## 6. Status table

| # | Status | Finding | Path(s) |
| - | ------ | ------- | ------- |
| 1 | done (`069d8e1`) | Page-side `message` handler in `portfolio.ts` took a scripted event as the page reader's copy. Now checks `e.isTrusted` first. `inject.ts` deliberately unchanged (see section 5). | `src/userscript/portfolio.ts`, test `src/userscript/message-trust.test.ts` |
| 2 | done (`cda3664`) | The biggest userscript module had no direct test. Read decision moved to `planRead` / `readNotice`, tested in `portfolio.test.ts`. | `src/userscript/portfolio.ts`, `src/userscript/portfolio.test.ts` |
| 3 | todo | No test of the viewer Google layer | `src/viewer/app/google.ts` (378 lines) |
| 4 | todo | Empty `transactions` / `realized` data can clear sheet tabs | `src/shared/sheets/sync.ts`, `src/shared/sheets/client.ts` |
| 5 | todo | README teaches `gh pr revert`, which does not exist | `README.md` (EN line 244, RU line 478) |
| 6 | todo | README says only the Fidelity tab writes the sheet | `README.md` (EN line 241, RU line 475) |
| 7 | todo | Filter grammar has no direct test | `src/shared/filter-engine.ts` (551 lines) |
| 8 | todo | No CONTRIBUTING / SECURITY docs; localhost OAuth origin not documented | `README.md` (~line 229-246), new `CONTRIBUTING.md`, `SECURITY.md` |
| 9 | todo | Large modules without direct tests: `common.ts`, `login.ts`, `mykplan.ts` | `src/userscript/` |
| 10 | todo | SSH-only clone and bump instructions | `README.md` (EN 242, RU 479), `package.json` line 18 (`bump-core`) |
| 11 | todo | README is 126 KB with 7.8 KB lines; no CHANGELOG | `README.md`, new `CHANGELOG.md` |
| 12 | todo | Page reader polls every 3 s even when the tab is hidden | `src/userscript/inject.ts` (~line 141) |

Line numbers are as of base `82be652` unless marked. `portfolio.ts` has changed since (planRead and readNotice added, the handler changed); re-grep before editing.

## 6a. Changes already made (findings 1 and 2)

Both findings marked `done` in section 6. This section shows the code that changed, so a reviewer can see which code fixes which point. All paths are relative to the repository root. Commits are on `arena/60a124de-accounts`.

### Finding 1: `isTrusted` check in the portfolio message handler (commit `069d8e1`)

**Problem.** `src/userscript/portfolio.ts` accepted any `window` `message` whose `origin` and `data.source` looked right. A script on the Fidelity page could post a made-up positions copy and have it written to the sheet. `viewer-bridge.ts` already checks `e.isTrusted` (it is the first check there).

**Changed code** (`src/userscript/portfolio.ts`, inside `onPortfolio()`):

```diff
  window.addEventListener('message', (e) => {
+    // a message the browser delivered (postMessage), never an event a page script built and dispatched itself:
+    // anything else could hand this tab a made-up positions copy and have it written to the spreadsheet
+    if (!e.isTrusted) return;
     if (e.origin !== location.origin || !e.data || e.data.source !== PAGE_TAG) return;
     if (e.data.type === 'error') {
```

**Test.** `src/userscript/message-trust.test.ts` (new, 28 lines):
- `portfolio.ts drops a message nobody posted: isTrusted is the first check of its handler` — checks that the `isTrusted` line is the first statement of the handler, before the origin check.
- `a dispatched message event is not trusted, a real one is` — checks that `new MessageEvent(...).isTrusted` is `false`.

**Not changed:** `src/userscript/inject.ts`. Its `ask` only triggers a read of the page's own grid. Adding `isTrusted` there broke six tests that dispatch synthetic events, so it was reverted.

### Finding 2: decision after a positions read moved into pure functions (commit `cda3664`)

**Problem.** The handler for a positions copy in `portfolio.ts` mixed the decision (store or fail, write or not, tell or not, which sets, which notice) with side effects. It had no direct test.

**Changed code** (`src/userscript/portfolio.ts`): two new exported pure functions, placed above `onPortfolio()`.

```ts
/** what a read of the grid leaves: the stored copy or a failure, the sets offered to the sheet, what the viewer is told */
export interface ReadPlan {
  /** the rows are trusted and go to the stored copy and the sheet */
  store: boolean;
  /** this read writes the sheet (a sync, the first read or a watched read, and the rows are trusted) */
  write: boolean;
  /** the viewer and the panel hear about this read (a sync or the first one, not the watched reads between them) */
  told: boolean;
  /** the data sets offered to the sheet, in the order of DATA_SETS */
  sets: DataSet[];
  /** the run state the viewer shows */
  run: RunState;
}

/**
 * The decision after a positions copy came in, pure so it can be tested (the handler keeps the same order: the stored
 * copy first, then the write, then the notice). `broken` are the error findings of this read, their ids in the message
 */
export function planRead(o: {
  store: boolean; wasAsked: boolean; first: boolean; watching: boolean; now: number; lastWrite: number;
  accounts: number; positions: number; asOf: string | null; broken: readonly string[];
}): ReadPlan {
  const write = o.store && sheetsDue({ asked: o.wasAsked, watching: o.watching, now: o.now, lastWrite: o.lastWrite });
  const told = o.wasAsked || o.first;
  return {
    store: o.store,
    write,
    told,
    sets: write ? setsAfterRead(told) : [],
    run: o.store
      ? { status: 'done', at: o.now, accounts: o.accounts, positions: o.positions, message: o.asOf }
      : { status: 'failed', at: o.now, message: `Fidelity changed: ${o.broken.join(', ')}` },
  };
}

/** the notice of one read, or none; a read with no problem and no reason to speak is silent */
export type ReadNotice = { level: NoticeLevel; words: Word[] } | null;
/**
 * What the viewer is told about a read: the site's own outage first (never "Fidelity changed"), then a broken read,
 * then the missing columns of the view (once a day), else the numbers when the read was worth a notice. `outageDue` and
 * `viewDue` are the once-a-day marks the caller reads from storage
 */
export function readNotice(o: {
  outage: string | null; problems: readonly string[]; viewMissing: boolean; told: boolean; saved: boolean;
  accounts: number; positions: number; outageDue: boolean; viewDue: boolean;
}): ReadNotice {
  if (o.outage) return o.outageDue ? { level: 'warning', words: siteOutage('Fidelity', o.outage) } : null;
  if (o.problems.length) return { level: 'error', words: fidelityChanged(o.problems) };
  if (o.viewMissing) return o.viewDue ? { level: 'warning', words: VIEW_MISSING } : null;
  return o.told ? { level: 'ok', words: positionsRead(o.accounts, o.positions, o.saved) } : null;
}
```

**Handler change.** The `if (store) { ... } else { ... }` block that wrote `RUN_KEY` became one call of `planRead`:

```diff
-      if (store) {
-        const merged = mergeDatasets(storedDataset(), ds);
-        gmSet(DATASET_KEY, JSON.stringify(merged));
-        gmSet(RUN_KEY, JSON.stringify({ status: 'done', at: Date.now(), accounts: merged.accounts.length, positions: merged.positions.length, message: ds.asOf } satisfies RunState));
-      } else {
-        gmSet(RUN_KEY, JSON.stringify({ status: 'failed', at: Date.now(), message: `Fidelity changed: ${mine.filter((f) => f.level === 'error').map((f) => f.id).join(', ')}` } satisfies RunState));
-      }
+      const merged = store ? mergeDatasets(storedDataset(), ds) : null;
+      const plan = planRead({
+        store, wasAsked, first, watching: watching(), now, lastWrite,
+        accounts: merged ? merged.accounts.length : ds.accounts.length,
+        positions: merged ? merged.positions.length : ds.positions.length,
+        asOf: ds.asOf, broken: mine.filter((f) => f.level === 'error').map((f) => f.id),
+      });
+      if (merged) gmSet(DATASET_KEY, JSON.stringify(merged));
+      gmSet(RUN_KEY, JSON.stringify(plan.run));
```

The notice block after `void (async () => {` changed the same way: `saveSets(plan.sets)`, and the `if (outage) ... else if ...` chain became one `readNotice({...})` call followed by `if (notice) announce(notice.level, notice.words);`.

**Tests.** `src/userscript/portfolio.test.ts` (new, 59 lines, 5 tests):
- `planRead: a sync or a first read writes the sheet and tells the viewer, with every set`
- `planRead: a watched read between two syncs writes nothing and says nothing`
- `planRead: rows that cannot be trusted are kept out of the stored copy and the sheet, and the run says failed`
- `readNotice: the site outage wins over a broken read, and a read with no reason to speak is silent`
- `readNotice: a broken read is an error, and the missing view is said once a day`

**Check.** The new code is meant to keep the old behaviour and the handler's order. Still, the tests cover the decisions, not the whole handler; a full handler test is not in place.

## 7. Details per open finding

Each step: change, commit with the message pattern `<type>(<scope>): <what>`, mark the row `done` in the same commit, run the checks, push.

### Finding 3: tests for the viewer Google layer
- File: `src/viewer/app/google.ts`. Exports (from the current file): `auth`, `config`, `setConfig`, `TOKEN_KEY`, `forgetSharedToken`, `sheets` store, `handOff`, `connectGoogle`, `disconnectGoogle`, `switchSpreadsheet`, `createSpreadsheet`, `autoConnectGoogle`, `loadFromSheets`.
- Read the file before writing tests. The details of each function were not re-read in this session.
- Test: `switchSpreadsheet` resets state for the new spreadsheet; a read started for the old spreadsheet does not write into the new one (generation check); `forgetSharedToken` removes the legacy `localStorage` token and leaves `sessionStorage`; `autoConnectGoogle` only connects with a stored config.
- Existing related tests: `src/viewer/app/google-token.test.ts` (token storage). Check it first; do not duplicate.
- Commit: `test(viewer): cover the Google layer`. If a real bug shows up, a separate `fix(...)` commit.

### Finding 4: empty data must not clear sheet tabs
- `src/shared/sheets/sync.ts` `fingerprint()` (line ~324 onward). For `set === 'realized'` it checks only `if (!data.realized) return null;` (line ~365). For the default branch (used by `transactions`) it checks only `if (!data.store) return null;` (line ~373). Other sets check emptiness, e.g. `if (!data.ds?.positions.length) return null;`.
- Fix: add the same emptiness guard for `realized` (`!Object.keys(data.realized.years).length`) and for `store` (`!data.store.rows.length`). Careful: `store.rows` empty may be a legitimate state of the transactions tab after the user clears it; check the sync code path first (`pushTransactions`, `sync.ts` ~line 150) and the `writeRows` tail-clear in `client.ts` (~line 495) before deciding. If a legitimate empty write is needed, document why and test that case instead.
- Test: a fingerprint of an empty set is `null` (nothing written).
- Commit: `fix(sheets): an empty read does not write an empty tab`.

### Finding 5: `gh pr revert` does not exist
- `README.md` line 244 (EN) and 478 (RU): `Rollback goes through a revert pull request (\`gh pr revert <number>\`)`.
- Verified: `gh pr` has no `revert` subcommand in gh 2.23.
- Fix: document the real procedure: `git revert <merge-commit>` on a new branch, push, `gh pr create`. Keep the version-bump note. Both languages.
- Check: `grep -n "gh pr revert" README.md` returns nothing afterwards.
- Commit: `docs(readme): rollback by git revert and a pull request`.

### Finding 6: README says only Fidelity writes the sheet
- `README.md` line 241 (EN) and 475 (RU). The data-flow bullet says only the Fidelity tab writes the sheet.
- Facts: `src/userscript/mykplan.ts` (`writeAdpSet`, around line 74) writes `adp_mykplan_transactions`; `src/userscript/workforce.ts` (around line 140) writes `adp_workforce_*`; both go through `writeAdpSet` in `src/userscript/common.ts` (~line 385) to `writeKept`. `src/shared/sheets/sync.ts` has `pushAdp` and `pushWorkforce`.
- Fix: say `fidelity_*` tabs are written by the Fidelity pages and `adp_*` tabs by the ADP pages. Both languages.
- Commit: `docs(readme): name the tabs each site writes`.

### Finding 7: filter grammar has no direct test
- `src/shared/filter-engine.ts` (551 lines). No test file of its own; `messages.test.ts` and `guide-compounders.test.ts` only test hint text.
- Read the grammar from the file first. Cover: ranges `10..<50`, `10+`, `50-`, thousands separators, dates `2024-06`, `today`, `-7d`, time values, regex, AND / OR / NOT, and invalid input.
- Commit: `test(filter): cover the filter grammar`.

### Finding 8: contributor and security docs
- New `CONTRIBUTING.md`: how to install (`bun install --frozen-lockfile --use-system-ca` note), run tests, typecheck, build; what CI checks (`.github/workflows/pull-request.yml`: frozen install, `bun test`, typecheck, build-github-pages, version-guard).
- New `SECURITY.md`: how to report a vulnerability in a script that holds login and Sheets access. Do not invent a contact address; ask the user for it, or use GitHub private vulnerability reporting only if enabled (check with `gh api repos/daggerok/accounts --jq .security_and_analysis` before claiming it).
- README (EN ~229-246, RU mirror): document OAuth for `bun run serve` at `http://localhost:1237` (currently only the `https://daggerok.github.io` origin is described).
- Commit: `docs: add contributing and security guides`.

### Finding 9: large userscript modules without direct tests
- Split into three commits, one module each:
  - 9a `src/userscript/login.ts` (about 138 lines): attempt gaps (30 min Fidelity, 10 min ADP), refused login persisted, `surfaceNow`, `retryAt`. Move decisions into pure functions and test them.
  - 9b `src/userscript/mykplan.ts` (about 312 lines): `onMykplan`, `onAdpTimeout` with `LOGOFF_TRIPS` (3 per 10 min), `onSorry` (maintenance until-time, never clicks the page's own link). Same approach.
  - 9c `src/userscript/common.ts` (about 429 lines): shared role infrastructure. Test the pure parts only.
- Commit per module: `test(userscript): cover the login decisions`, etc.

### Finding 10: SSH-only instructions
- `README.md` lines 242 and 479: `git clone git@github.com:...` and `git ls-remote git@github.com:...`.
- `package.json` line 18: `bump-core` uses `git ls-remote git@github.com:daggerok/scores-core.git`.
- Fix: use `https://github.com/...` in the commands; mention SSH as an alternative in the README only. For `bump-core`, change the URL to HTTPS (`https://github.com/daggerok/scores-core.git`). Verify the URL works with `git ls-remote` over HTTPS.
- Commit: `chore: use https for the clone and bump commands`.

### Finding 11: README size and CHANGELOG
- `README.md` is 487 lines, 126 KB, with lines up to 7.8 KB.
- Step 1 (this commit): add `CHANGELOG.md` with an entry for the current version `0.1.166` and a note that earlier history is in `git log`. Do not invent older entries.
- Splitting the README into `docs/` is optional and separate; do not do it in the same commit.
- Commit: `docs: add a changelog starting at 0.1.166`.

### Finding 12: page reader polls while hidden
- `src/userscript/inject.ts` (~line 141): `setInterval(() => tick(false), 3000);` runs in hidden tabs.
- Fix: stop the interval on `document.hidden` (`visibilitychange`), restart on visible. Keep `tick(true)` on ask working.
- Test: `src/userscript/inject.test.ts` (uses happy-dom; `GlobalRegistrator`). Add one test: no tick while hidden, a tick when visible again. Existing tests must still pass.
- Commit: `fix(userscript): the page reader does not poll a hidden tab`.

## 8. Pending corrections (do these first, as their own commit or PR edit)

- **A. PR #893 body.** It says "each commit was tested on its own". Correct it to what was actually run (section 3). Use `gh pr edit 893 --body-file <file>`. Ask the user before editing the PR body, since it is visible to the user.
- **C. Flaky test** `src/viewer/ui/use-outside-copied.test.tsx` (`useCopied`) uses real timers (`sleep(40)`, `sleep(60)`). It failed once in CI and passed on re-run. Fix with fake timers in its own commit, or record it as a separate finding.
- **B. `ARENA.md` itself** is the handoff. Keep it current in each commit (row status). Keep the Russian part in sync with the English part.

## 9. What the next session should do first

1. Read this file.
2. `git status --short` (should be clean), `git log --oneline 82be652..HEAD` (expect the commits in section 3), `git reflog -5`.
3. Check the PR: `gh pr view 893 --json state,headRefOid`.
4. Make sure tools work: `bun --version` (if missing, `npm install -g bun`), `ls node_modules` (if missing, `bun install --frozen-lockfile --use-system-ca`).
5. Report the status to the user in Russian: done rows, open rows, any history problems. Then ask which item to take, or continue with finding 3 if the user has said so.
6. For each finding: change, test, commit, push, mark the row `done` in the same commit.

---

# Русский

Прочитайте этот файл целиком, прежде чем что-либо менять. Это единственный источник правды по работе над ревью в этой ветке.

## 1. Контекст

- Репозиторий: `daggerok/accounts` (собственный просмотрщик ваших счетов). Userscript для Tampermonkey читает страницы Fidelity и ADP только на чтение и переносит данные в личную Google-таблицу пользователя; просмотрщик отдаётся через GitHub Pages. Сервера нет, API-ключей нет.
- Версия на базе: `0.1.166`.
- Базовый коммит работы: `82be652` в `main` (`fix(scroll): ... (#892)`).
- Рабочая ветка: `arena/60a124de-accounts`. Никогда не переключайтесь на другие ветки, не переименовывайте её, не пушьте никуда, кроме неё. PR открываются только из этой ветки.
- Pull request: **#893** (`https://github.com/daggerok/accounts/pull/893`), база `main`, состояние OPEN.
- Язык: пользователь общается с вами **по-русски**. Итоговые ответы пользователю — на русском. Код, сообщения коммитов и этот файл остаются на английском (русская часть этого файла — перевод).
- Пользователь проверяет сделанное. Не меняйте файлы, не создавайте ветки и не открывайте PR без запроса. Для этой задачи пользователь попросил исправления, поэтому они ожидаются, но только перечисленные.

## 2. Правила пользователя (из его сообщений)

1. **Одна находка = одно исправление = один коммит.** Не объединяйте находки.
2. **Коммитьте и пушьте по ходу.** Закончили исправление, прогнали проверки, закоммитили, запушили в `origin arena/60a124de-accounts`, и только потом начинаете следующую находку. Пользователю нужно, чтобы работа была сохранена, если сессия прервётся.
3. Каждый коммит отмечает свою строку в таблице ниже как `done`.
4. Перед началом работы новая сессия докладывает пользователю статус по-русски, коротко и по делу.
5. Если что-то сломалось или история выглядит неправильно, остановитесь и сообщите пользователю. Не пересобирайте историю молча и не делайте force-push.

## 3. Что уже произошло (история и инциденты)

- Коммиты в порядке создания (текущие хэши на ветке):
  - `6c442bd` docs: add arena agentic setup with the review findings
  - `069d8e1` fix(userscript): take a page message only from the browser itself (находка 1)
  - `cda3664` test(userscript): cover the portfolio read decision (находка 2)
  - `54731da` docs(arena): write down the remaining work for findings 3-12
  - `0f1856d` docs(arena): make the handoff self-contained for a new session
- **Инцидент:** во время сессии первые три коммита (`5346f83`, `0d3bc17`, `15bea64`) пропали из истории git. Ветка откатилась к `82be652`, объекты найти не удалось. Файлы в рабочей копии остались. Содержимое пересоздано как `6c442bd`, `069d8e1`, `cda3664`. Причина неизвестна. Новой сессии стоит один раз проверить `git reflog` и `git cat-file -t 15bea64` и сообщить результат. Не делайте force-push.
- **Завышенное утверждение в PR #893:** в описании написано, что «каждый коммит проверен отдельно». Это неточно. Коммит `6c442bd` — только документация (ничего не запускалось). Коммит `069d8e1` проверен релевантными тестами (`message-trust`, `bridge`, `inject`) и typecheck по файлам, но не полным набором. Коммит `cda3664` проверен полным набором (2508 pass). Исправьте описание PR (см. раздел 8, пункт A).
- **Падение CI на PR #893 (запуск `52398754780`, job `build`):** упал только шаг `version-guard`. Тесты, typecheck и сборка прошли. Guard сравнивает собранный userscript с живым на Pages; тело изменилось, а `version` в `package.json` остался `0.1.166`. Исправление: коммит `470340c` поднимает его до `0.1.167`. Локальный `version-guard` этого не докажет (живой скрипт недоступен из песочницы: `ECONNRESET`), подтвердить может только CI. Урок: после каждого пуша проверять CI командой `gh run list --branch arena/60a124de-accounts` и читать упавший шаг.
- **Второй запуск CI (`52601844532`):** шаг `bun test` один раз упал на `src/viewer/ui/use-outside-copied.test.tsx:75` — это тест на таймерах (реальные `sleep(40)` / `sleep(60)`). После повторного запуска (`gh run rerun --failed`) прошёл. Это нестабильный тест, а не следствие этого PR. Записан как открытый пункт в разделе 8.
- **Расхождение локальной ветки:** локальная ветка песочницы снова откатилась к `82be652` до коммита с версией; на remote были все коммиты до `bf9ca5d`. Коммит с версией перебазирован на голову remote (без force-push). Перед удалением локальных файлов их содержимое сверили с remote.
- Пользователь просил (сообщение 2 сессии) статус сделанной и несделанной работы. Честный ответ: исправлено 2 из 12 находок, работа сохранена в PR.

## 4. Как настроить и проверить (факты о песочнице)

Особенности окружения, замеченные в песочнице:
- `bun` может пропасть из PATH после перезапуска. Решение: `npm install -g bun` (получился bun 1.5.0). Репозиторий фиксирует `.bun-version` 1.4.5, но 1.5.0 работает.
- `node_modules` может пропасть после перезапуска. Решение: `bun install --frozen-lockfile --use-system-ca`. **Обычный `bun install --frozen-lockfile` падает** с `UNABLE_TO_VERIFY_LEAF_SIGNATURE` для `scores-core@github:...`; флаг `--use-system-ca` обязателен, потому что CA прокси песочницы нет в хранилище Bun.
- SSH до GitHub (`git@github.com`) здесь заблокирован. Используйте HTTPS. `git push origin <ветка>` по HTTPS работает.
- `gh` — `/usr/bin/gh` (v2.23). `gh pr` работает с настроенной авторизацией. Токены никогда не запрашивайте.

Проверки (запускайте то, что нужно шагу; полный набор — перед каждым пушем изменения кода):

| Проверка | Команда | Время | Ожидаемо |
| --- | --- | --- | --- |
| Все тесты | `bun test` | ~80-90 с | `2508 pass, 0 fail` на `cda3664`. Больше после новых тестов. |
| Тесты файла | `bun test <путь>` | секунды | pass |
| Typecheck изменённых файлов | `bun src/build/typecheck.ts <файлы...>` | секунды | `typecheck: N files clean` |
| Typecheck полный | `bun run typecheck` | ~330 с | `typecheck: 1036 files clean` на базе (поштучный `tsc`, не tsconfig; `src/build/typecheck.ts` — единственный шлюз типов) |
| Сборка | `bun run build-github-pages` | ~1 мин | код выхода 0; создаёт `dist/` (в gitignore) |
| Version guard | `bun src/build/version-guard.ts` | секунды | в песочнице: `version guard skipped` (живой скрипт недоступен). Подтвердить может только CI. Правило: если тело userscript изменилось, `version` в `package.json` должен быть новее живого (на базе `0.1.166`). |
| Статус CI | `gh run list --repo daggerok/accounts --branch arena/60a124de-accounts --limit 3` | секунды | последний запуск `conclusion: success`. Упавший job: `gh run view <id> --repo daggerok/accounts` (скачивание логов может падать; список шагов — `gh api repos/daggerok/accounts/actions/runs/<id>/jobs`). |

Заметки:
- В тестовых файлах нужна строка `/// <reference types="bun" />` в начале, иначе typecheck выдаст `Cannot find module 'bun:test'`.
- `src/test/no-network.ts` — препроцессор; ни один тест не должен ходить в сеть.
- Для DOM-тестов используется happy-dom (`GlobalRegistrator`).
- `bun test` по всей папке `src/userscript/` занимает ~15 с. Используйте её для изменений userscript.

## 5. Используемый шаблон работы (следуй ему)

- Если обработчик смешивает решения и побочные эффекты, вынесите решение в чистую экспортируемую функцию и протестируйте её. Пример: `planRead` и `readNotice` в `src/userscript/portfolio.ts` (строки ~75-115). Порядок действий в обработчике сохраняйте точно.
- Тип возврата чистой функции должен допускать то, что передаёт вызывающий. `readNotice` принимает `outage: string | null` (тип, который возвращает `outageText`); однажды тип `string` сломал typecheck.
- Каждое исправление, меняющее поведение, получает тест, который без исправления падает. Находка, которая только добавляет тесты, не должна менять поведение; если при тестировании найден реальный баг, он идёт в отдельный коммит.
- Не добавляйте проверки `isTrusted` в код, чьи тесты отправляют ему синтетические события, если тесты не меняются тоже (так пробовали для `inject.ts`: сломалось 6 тестов, откатили).

## 6. Таблица статусов

| № | Статус | Находка | Путь(и) |
| - | ------ | ------- | ------- |
| 1 | done (`069d8e1`) | Обработчик `message` на странице в `portfolio.ts` принимал скриптовое событие за копию от читалки страницы. Теперь первым делом проверяет `e.isTrusted`. `inject.ts` намеренно не менялся (см. раздел 5). | `src/userscript/portfolio.ts`, тест `src/userscript/message-trust.test.ts` |
| 2 | done (`cda3664`) | У самого большого модуля userscript не было прямого теста. Решение о чтении вынесено в `planRead` / `readNotice`, покрыто в `portfolio.test.ts`. | `src/userscript/portfolio.ts`, `src/userscript/portfolio.test.ts` |
| 3 | todo | Нет тестов слоя Google у просмотрщика | `src/viewer/app/google.ts` (378 строк) |
| 4 | todo | Пустые данные `transactions` / `realized` могут очистить вкладки таблицы | `src/shared/sheets/sync.ts`, `src/shared/sheets/client.ts` |
| 5 | todo | README учит команде `gh pr revert`, которой не существует | `README.md` (EN строка 244, RU строка 478) |
| 6 | todo | README пишет, что таблицу заполняет только вкладка Fidelity | `README.md` (EN строка 241, RU строка 475) |
| 7 | todo | Грамматика фильтров не имеет прямого теста | `src/shared/filter-engine.ts` (551 строка) |
| 8 | todo | Нет документов CONTRIBUTING / SECURITY; origin localhost для OAuth не описан | `README.md` (~строки 229-246), новые `CONTRIBUTING.md`, `SECURITY.md` |
| 9 | todo | Большие модули без прямых тестов: `common.ts`, `login.ts`, `mykplan.ts` | `src/userscript/` |
| 10 | todo | Инструкции клонирования и bump только через SSH | `README.md` (EN 242, RU 479), `package.json` строка 18 (`bump-core`) |
| 11 | todo | README 126 КБ со строками до 7.8 КБ; нет CHANGELOG | `README.md`, новый `CHANGELOG.md` |
| 12 | todo | Читалка страницы опрашивает каждые 3 с даже в скрытой вкладке | `src/userscript/inject.ts` (~строка 141) |

Номера строк даны на базе `82be652`, если не указано иное. `portfolio.ts` с тех пор изменился (добавлены planRead и readNotice, обработчик изменён); перед правкой выполните поиск заново.

## 6a. Уже сделанные изменения (находки 1 и 2)

Обе находки отмечены `done` в разделе 6. Этот раздел показывает код, который изменился, чтобы ревьюер видел, какой код исправляет какой пункт. Все пути — от корня репозитория. Коммиты — в ветке `arena/60a124de-accounts`.

### Находка 1: проверка `isTrusted` в обработчике сообщений portfolio (коммит `069d8e1`)

**Проблема.** `src/userscript/portfolio.ts` принимал любое `window`-сообщение, у которого `origin` и `data.source` выглядели правильно. Скрипт на странице Fidelity мог отправить выдуманную копию позиций, и её записали бы в таблицу. `viewer-bridge.ts` уже проверяет `e.isTrusted` (это первая проверка там).

**Изменённый код** (`src/userscript/portfolio.ts`, внутри `onPortfolio()`):

```diff
  window.addEventListener('message', (e) => {
+    // a message the browser delivered (postMessage), never an event a page script built and dispatched itself:
+    // anything else could hand this tab a made-up positions copy and have it written to the spreadsheet
+    if (!e.isTrusted) return;
     if (e.origin !== location.origin || !e.data || e.data.source !== PAGE_TAG) return;
     if (e.data.type === 'error') {
```

**Тест.** `src/userscript/message-trust.test.ts` (новый, 28 строк):
- `portfolio.ts drops a message nobody posted: isTrusted is the first check of its handler` — проверяет, что строка с `isTrusted` — первый оператор обработчика, до проверки origin.
- `a dispatched message event is not trusted, a real one is` — проверяет, что `new MessageEvent(...).isTrusted` равно `false`.

**Не изменено:** `src/userscript/inject.ts`. Его `ask` только запускает чтение сетки страницы. Добавление `isTrusted` туда сломало шесть тестов, которые отправляют синтетические события, поэтому изменение откатили.

### Находка 2: решение после чтения позиций вынесено в чистые функции (коммит `cda3664`)

**Проблема.** Обработчик копии позиций в `portfolio.ts` смешивал решение (сохранить или отказать, писать ли в таблицу, сообщать ли, какие наборы, какое уведомление) с побочными эффектами. Прямого теста не было.

**Изменённый код** (`src/userscript/portfolio.ts`): две новые экспортируемые чистые функции, над `onPortfolio()`.

```ts
/** what a read of the grid leaves: the stored copy or a failure, the sets offered to the sheet, what the viewer is told */
export interface ReadPlan {
  /** the rows are trusted and go to the stored copy and the sheet */
  store: boolean;
  /** this read writes the sheet (a sync, the first read or a watched read, and the rows are trusted) */
  write: boolean;
  /** the viewer and the panel hear about this read (a sync or the first one, not the watched reads between them) */
  told: boolean;
  /** the data sets offered to the sheet, in the order of DATA_SETS */
  sets: DataSet[];
  /** the run state the viewer shows */
  run: RunState;
}

/**
 * The decision after a positions copy came in, pure so it can be tested (the handler keeps the same order: the stored
 * copy first, then the write, then the notice). `broken` are the error findings of this read, their ids in the message
 */
export function planRead(o: {
  store: boolean; wasAsked: boolean; first: boolean; watching: boolean; now: number; lastWrite: number;
  accounts: number; positions: number; asOf: string | null; broken: readonly string[];
}): ReadPlan {
  const write = o.store && sheetsDue({ asked: o.wasAsked, watching: o.watching, now: o.now, lastWrite: o.lastWrite });
  const told = o.wasAsked || o.first;
  return {
    store: o.store,
    write,
    told,
    sets: write ? setsAfterRead(told) : [],
    run: o.store
      ? { status: 'done', at: o.now, accounts: o.accounts, positions: o.positions, message: o.asOf }
      : { status: 'failed', at: o.now, message: `Fidelity changed: ${o.broken.join(', ')}` },
  };
}

/** the notice of one read, or none; a read with no problem and no reason to speak is silent */
export type ReadNotice = { level: NoticeLevel; words: Word[] } | null;
/**
 * What the viewer is told about a read: the site's own outage first (never "Fidelity changed"), then a broken read,
 * then the missing columns of the view (once a day), else the numbers when the read was worth a notice. `outageDue` and
 * `viewDue` are the once-a-day marks the caller reads from storage
 */
export function readNotice(o: {
  outage: string | null; problems: readonly string[]; viewMissing: boolean; told: boolean; saved: boolean;
  accounts: number; positions: number; outageDue: boolean; viewDue: boolean;
}): ReadNotice {
  if (o.outage) return o.outageDue ? { level: 'warning', words: siteOutage('Fidelity', o.outage) } : null;
  if (o.problems.length) return { level: 'error', words: fidelityChanged(o.problems) };
  if (o.viewMissing) return o.viewDue ? { level: 'warning', words: VIEW_MISSING } : null;
  return o.told ? { level: 'ok', words: positionsRead(o.accounts, o.positions, o.saved) } : null;
}
```

**Изменение обработчика.** Блок `if (store) { ... } else { ... }`, который писал `RUN_KEY`, стал одним вызовом `planRead`:

```diff
-      if (store) {
-        const merged = mergeDatasets(storedDataset(), ds);
-        gmSet(DATASET_KEY, JSON.stringify(merged));
-        gmSet(RUN_KEY, JSON.stringify({ status: 'done', at: Date.now(), accounts: merged.accounts.length, positions: merged.positions.length, message: ds.asOf } satisfies RunState));
-      } else {
-        gmSet(RUN_KEY, JSON.stringify({ status: 'failed', at: Date.now(), message: `Fidelity changed: ${mine.filter((f) => f.level === 'error').map((f) => f.id).join(', ')}` } satisfies RunState));
-      }
+      const merged = store ? mergeDatasets(storedDataset(), ds) : null;
+      const plan = planRead({
+        store, wasAsked, first, watching: watching(), now, lastWrite,
+        accounts: merged ? merged.accounts.length : ds.accounts.length,
+        positions: merged ? merged.positions.length : ds.positions.length,
+        asOf: ds.asOf, broken: mine.filter((f) => f.level === 'error').map((f) => f.id),
+      });
+      if (merged) gmSet(DATASET_KEY, JSON.stringify(merged));
+      gmSet(RUN_KEY, JSON.stringify(plan.run));
```

Блок уведомлений после `void (async () => {` изменён так же: `saveSets(plan.sets)`, а цепочка `if (outage) ... else if ...` стала одним вызовом `readNotice({...})` и затем `if (notice) announce(notice.level, notice.words);`.

**Тесты.** `src/userscript/portfolio.test.ts` (новый, 59 строк, 5 тестов):
- `planRead: a sync or a first read writes the sheet and tells the viewer, with every set`
- `planRead: a watched read between two syncs writes nothing and says nothing`
- `planRead: rows that cannot be trusted are kept out of the stored copy and the sheet, and the run says failed`
- `readNotice: the site outage wins over a broken read, and a read with no reason to speak is silent`
- `readNotice: a broken read is an error, and the missing view is said once a day`

**Проверка.** Новый код должен сохранить прежнее поведение и порядок обработчика. Тесты покрывают решения, а не весь обработчик целиком; теста на весь обработчик пока нет.

## 7. Детали по открытым находкам

Каждый шаг: изменение, коммит по шаблону `<type>(<scope>): <что>`, отметка строки `done` в том же коммите, проверки, пуш.

### Находка 3: тесты слоя Google у просмотрщика
- Файл: `src/viewer/app/google.ts`. Экспорты (по текущему файлу): `auth`, `config`, `setConfig`, `TOKEN_KEY`, `forgetSharedToken`, хранилище `sheets`, `handOff`, `connectGoogle`, `disconnectGoogle`, `switchSpreadsheet`, `createSpreadsheet`, `autoConnectGoogle`, `loadFromSheets`.
- Перед написанием тестов прочитайте файл. Детали каждой функции в этой сессии не перечитывались.
- Тесты: `switchSpreadsheet` сбрасывает состояние для новой таблицы; чтение, начатое для старой таблицы, не пишет в новую (проверка поколения); `forgetSharedToken` удаляет старый токен из `localStorage` и оставляет `sessionStorage`; `autoConnectGoogle` подключается только при сохранённой конфигурации.
- Связанные тесты: `src/viewer/app/google-token.test.ts` (хранение токена). Сначала проверьте его; не дублируйте.
- Коммит: `test(viewer): cover the Google layer`. Если найдётся реальный баг, отдельный коммит `fix(...)`.

### Находка 4: пустые данные не должны очищать вкладки таблицы
- `src/shared/sheets/sync.ts`, функция `fingerprint()` (строка ~324 и далее). Для `set === 'realized'` проверяется только `if (!data.realized) return null;` (строка ~365). В ветке по умолчанию (её использует `transactions`) проверяется только `if (!data.store) return null;` (строка ~373). Остальные наборы проверяют пустоту, например `if (!data.ds?.positions.length) return null;`.
- Исправление: добавить ту же проверку пустоты для `realized` (`!Object.keys(data.realized.years).length`) и для `store` (`!data.store.rows.length`). Осторожно: пустой `store.rows` может быть законным состоянием вкладки транзакций после того, как пользователь её очистил; сначала проверьте путь синхронизации (`pushTransactions`, `sync.ts` ~строка 150) и очистку хвоста в `writeRows` (`client.ts` ~строка 495). Если пустая запись законна, опишите причину и протестируйте этот случай.
- Тест: отпечаток пустого набора равен `null` (ничего не записывается).
- Коммит: `fix(sheets): an empty read does not write an empty tab`.

### Находка 5: `gh pr revert` не существует
- `README.md` строка 244 (EN) и 478 (RU): `Rollback goes through a revert pull request (\`gh pr revert <number>\`)`.
- Проверено: в `gh pr` (версия 2.23) нет подкоманды `revert`.
- Исправление: описать реальную процедуру: `git revert <merge-commit>` в новой ветке, пуш, `gh pr create`. Заметку о повышении версии сохранить. На обоих языках.
- Проверка: после правки `grep -n "gh pr revert" README.md` ничего не находит.
- Коммит: `docs(readme): rollback by git revert and a pull request`.

### Находка 6: README пишет, что таблицу заполняет только Fidelity
- `README.md` строка 241 (EN) и 475 (RU). Пункт потока данных говорит, что таблицу пишет только вкладка Fidelity.
- Факты: `src/userscript/mykplan.ts` (`writeAdpSet`, около строки 74) пишет `adp_mykplan_transactions`; `src/userscript/workforce.ts` (около строки 140) пишет `adp_workforce_*`; оба идут через `writeAdpSet` в `src/userscript/common.ts` (~строка 385) и далее в `writeKept`. В `src/shared/sheets/sync.ts` есть `pushAdp` и `pushWorkforce`.
- Исправление: написать, что вкладки `fidelity_*` заполняют страницы Fidelity, а вкладки `adp_*` — страницы ADP. На обоих языках.
- Коммит: `docs(readme): name the tabs each site writes`.

### Находка 7: грамматика фильтров без прямого теста
- `src/shared/filter-engine.ts` (551 строка). Собственного тестового файла нет; `messages.test.ts` и `guide-compounders.test.ts` тестируют только текст подсказок.
- Сначала прочитайте грамматику в файле. Покрыть: диапазоны `10..<50`, `10+`, `50-`, разделители тысяч, даты `2024-06`, `today`, `-7d`, значения времени, регулярные выражения, AND / OR / NOT и некорректный ввод.
- Коммит: `test(filter): cover the filter grammar`.

### Находка 8: документы для участников и безопасности
- Новый `CONTRIBUTING.md`: как установить (заметка про `bun install --frozen-lockfile --use-system-ca`), запустить тесты, typecheck, сборку; что проверяет CI (`.github/workflows/pull-request.yml`: установка с frozen lockfile, `bun test`, typecheck, build-github-pages, version-guard).
- Новый `SECURITY.md`: как сообщать об уязвимости в скрипте, который хранит доступ к логинам и таблицам. Не придумывайте адрес для связи; спросите пользователя или используйте приватное сообщение об уязвимости GitHub, только если оно включено (проверьте `gh api repos/daggerok/accounts --jq .security_and_analysis` перед тем, как утверждать это).
- README (EN ~229-246, зеркало в RU): описать OAuth для `bun run serve` на `http://localhost:1237` (сейчас описан только origin `https://daggerok.github.io`).
- Коммит: `docs: add contributing and security guides`.

### Находка 9: большие модули userscript без прямых тестов
- Разбить на три коммита, по одному модулю:
  - 9a `src/userscript/login.ts` (около 138 строк): интервалы попыток (30 мин Fidelity, 10 мин ADP), сохранённый отказ входа, `surfaceNow`, `retryAt`. Вынести решения в чистые функции и протестировать.
  - 9b `src/userscript/mykplan.ts` (около 312 строк): `onMykplan`, `onAdpTimeout` с `LOGOFF_TRIPS` (3 за 10 мин), `onSorry` (техработы до указанного времени, никогда не нажимает собственную ссылку страницы). Тот же подход.
  - 9c `src/userscript/common.ts` (около 429 строк): общая инфраструктура ролей. Тестировать только чистые части.
- Коммит на модуль: `test(userscript): cover the login decisions` и т. д.

### Находка 10: инструкции только для SSH
- `README.md` строки 242 и 479: `git clone git@github.com:...` и `git ls-remote git@github.com:...`.
- `package.json` строка 18: `bump-core` использует `git ls-remote git@github.com:daggerok/scores-core.git`.
- Исправление: в командах использовать `https://github.com/...`; SSH упомянуть как альтернативу только в README. Для `bump-core` поменять адрес на HTTPS (`https://github.com/daggerok/scores-core.git`). Проверить, что адрес работает с `git ls-remote` по HTTPS.
- Коммит: `chore: use https for the clone and bump commands`.

### Находка 11: размер README и CHANGELOG
- `README.md`: 487 строк, 126 КБ, строки до 7.8 КБ.
- Шаг 1 (этот коммит): добавить `CHANGELOG.md` с записью для текущей версии `0.1.166` и заметкой, что более ранняя история — в `git log`. Старые записи не выдумывать.
- Разбивка README на `docs/` необязательна и выполняется отдельно; в этом же коммите её не делать.
- Коммит: `docs: add a changelog starting at 0.1.166`.

### Находка 12: читалка страницы опрашивает скрытую вкладку
- `src/userscript/inject.ts` (~строка 141): `setInterval(() => tick(false), 3000);` работает и в скрытых вкладках.
- Исправление: останавливать интервал при `document.hidden` (`visibilitychange`) и возобновлять при появлении вкладки. `tick(true)` по запросу должен продолжать работать.
- Тест: `src/userscript/inject.test.ts` (happy-dom; `GlobalRegistrator`). Добавить один тест: при скрытой вкладке тиков нет, при возврате тик есть. Существующие тесты должны проходить.
- Коммит: `fix(userscript): the page reader does not poll a hidden tab`.

## 8. Ожидающие исправления (сделать первыми, отдельным коммитом или правкой PR)

- **A. Описание PR #893.** Там сказано, что «каждый коммит проверен отдельно». Исправьте на то, что реально запускалось (раздел 3). Используйте `gh pr edit 893 --body-file <файл>`. Сначала спросите пользователя перед правкой описания PR, так как оно видно пользователю.
- **C. Нестабильный тест** `src/viewer/ui/use-outside-copied.test.tsx` (`useCopied`) использует реальные таймеры (`sleep(40)`, `sleep(60)`). В CI упал один раз и прошёл при повторном запуске. Исправить фейковыми таймерами отдельным коммитом или оформить как отдельную находку.
- **B. Сам `ARENA.md`** — это передача работы. Обновляйте его в каждом коммите (статус строк). Русская часть должна соответствовать английской.

## 9. С чего начать следующей сессии

1. Прочитать этот файл.
2. `git status --short` (должно быть чисто), `git log --oneline 82be652..HEAD` (ожидаются коммиты из раздела 3), `git reflog -5`.
3. Проверить PR: `gh pr view 893 --json state,headRefOid`.
4. Убедиться, что инструменты работают: `bun --version` (если нет — `npm install -g bun`), `ls node_modules` (если нет — `bun install --frozen-lockfile --use-system-ca`).
5. Доложить пользователю статус по-русски: выполненные строки, открытые строки, проблемы с историей. Затем спросить, какую находку брать, или продолжить с находки 3, если пользователь так решил.
6. Для каждой находки: изменение, тест, коммит, пуш, отметка строки `done` в том же коммите.

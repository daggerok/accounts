# ARENA.md: handoff for the next session

Read this file fully before touching anything. It is the single source of truth for the review work on this branch.

## 1. Context

- Repository: `daggerok/accounts` (own viewer of your accounts). A Tampermonkey userscript reads Fidelity and ADP pages read-only into the user's own Google Sheet; the viewer is served from GitHub Pages. No server, no API keys.
- Version at base: `0.1.166`.
- Base commit of this work: `82be652` on `main` (`fix(scroll): ... (#892)`).
- Working branch: `arena/60a124de-accounts`. Never switch branches, never rename it, never push elsewhere. Open PRs only from this branch.
- Pull request: **#893** (`https://github.com/daggerok/accounts/pull/893`), base `main`, state OPEN.
- Language: the user talks to you in **Russian**. Final answers to the user are in Russian. Code, commit messages, and this file stay in English.
- The user reviews what you did. Do not change files, create branches, or open PRs unless asked. For this task the user has asked for the fixes, so fixes are expected, but only the listed ones.

## 2. The user's rules (verbatim intent, from the user's messages)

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
- **Incident:** during the session the first three commits (`5346f83`, `0d3bc17`, `15bea64`) disappeared from git history. The branch fell back to `82be652`, and the objects could not be found. The working-tree files were still there. The content was rebuilt as `6c442bd`, `069d8e1`, `cda3664`. The cause is unknown. The new session should check `git reflog` and `git cat-file -t 15bea64` once at the start, and report the result. Do not force-push.
- **Overstated claim in PR #893:** its body says "each commit was tested on its own". That is not accurate. Commit `6c442bd` is docs only (nothing run). Commit `069d8e1` was checked with the relevant test files (`message-trust`, `bridge`, `inject`) plus a per-file typecheck, not the full suite. Commit `cda3664` was checked with the full suite (2508 pass). Correct the PR body (see section 8, item A).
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
- **B. `ARENA.md` itself** is the handoff. Keep it current in each commit (row status).

## 9. What the next session should do first

1. Read this file.
2. `git status --short` (should be clean), `git log --oneline 82be652..HEAD` (expect the 4 commits above), `git reflog -5`.
3. Check the PR: `gh pr view 893 --json state,headRefOid`.
4. Make sure tools work: `bun --version` (if missing, `npm install -g bun`), `ls node_modules` (if missing, `bun install --frozen-lockfile --use-system-ca`).
5. Report the status to the user in Russian: done rows, open rows, any history problems. Then ask which item to take, or continue with finding 3 if the user has said so.
6. For each finding: change, test, commit, push, mark the row `done` in the same commit.

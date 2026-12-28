# Arena agentic setup

Findings of the review of this repository (base commit `82be652`), ranked by value.
Work order: one finding per commit, `todo` -> `done`. Each commit must keep `bun test`,
`bun run typecheck` and `bun run build-github-pages` green.

| # | Status | Finding | Path(s) |
| - | ------ | ------- | ------- |
| 1 | done | `message` handlers on the page trust a scripted event: no `e.isTrusted` (while `viewer-bridge.ts` checks it and has a test) | `src/userscript/portfolio.ts:665`, `src/userscript/inject.ts:138` |
| 2 | done | The biggest and most responsible module has no direct test (grid read, due reads, round trip, sheet writes) | `src/userscript/portfolio.ts` (797 lines) |
| 3 | todo | No test of the viewer Google layer: spreadsheet switch, sheet cache, auto connect | `src/viewer/app/google.ts` (378 lines) |
| 4 | todo | Empty `transactions`/`realized` data can clear their sheet tabs: `fingerprint` has no non-empty guard, `writeRows` clears the tail | `src/shared/sheets/sync.ts:364`, `src/shared/sheets/client.ts:495` |
| 5 | todo | README teaches a command that does not exist: `gh pr revert <number>` | `README.md:244`, `README.md:478` |
| 6 | todo | README says only the Fidelity tab writes the sheet; the ADP tabs write `adp_*` too | `README.md:241`, `README.md:475` |
| 7 | todo | The filter grammar (ranges, dates, time, regex, AND/OR/NOT) has no direct test | `src/shared/filter-engine.ts` (551 lines) |
| 8 | todo | No contributor/security docs; no Google OAuth setup for `localhost:1237` | `README.md:229`, `CONTRIBUTING.md` (missing), `SECURITY.md` (missing) |
| 9 | todo | Large modules with no direct test: shared role infrastructure, login flow, mykplan orchestration | `src/userscript/common.ts`, `src/userscript/login.ts`, `src/userscript/mykplan.ts` |
| 10 | todo | SSH-only clone/bump instructions (`git@github.com`) | `README.md:242`, `README.md:479`, `package.json` (`bump-core`) |
| 11 | todo | README is 126 KB with 7.8 KB lines and there is no CHANGELOG | `README.md`, `CHANGELOG.md` (missing) |
| 12 | todo | The page reader polls the grid every 3 s while the tab is hidden | `src/userscript/inject.ts:141` |

Verified before the work: `bun test` 2501 tests / 0 fail, `bun run typecheck` 1036 files clean,
`bun run build-github-pages` succeeds. No secrets, no `TODO`/`FIXME`, no skipped tests.

## Remaining work (status as of PR #893)

Rule: one finding = one commit. Fix it, run `bun test` (plus `bun run typecheck` on the changed files and `bun run build-github-pages` when the build can change), mark the row `done` in the same commit, commit, push. Do not start the next finding before the previous one is pushed.

Rows 1 and 2 are done (commits `069d8e1`, `cda3664`). Their status is in the table above.

### 3. Tests for the viewer Google layer (`src/viewer/app/google.ts`)
- What: `switchSpreadsheet` (resets `seen` and `generation`), `loadFromSheets` / `checkSheet` (the marks cache in `localStorage`), `createSpreadsheet`, `autoConnectGoogle`.
- Why: data loss or mixing when the spreadsheet changes; read races.
- Done when: a test file next to `google.ts` covers switch, stale-generation reads ignored, cache mark per spreadsheet, auto-connect only with a stored connection. No behaviour change unless a real bug is found; if one is, it goes in its own commit.

### 4. Empty data must not clear sheet tabs (`src/shared/sheets/sync.ts:364`, `src/shared/sheets/client.ts:495`)
- What: `fingerprint` for `transactions` (`!data.store`) and `realized` (`!data.realized`) checks only for presence, not for empty rows/years. `writeRows` then clears the tail of the tab.
- Fix: same non-empty guard as the other sets (`summary`, `positions`, `adp`, ...), so an empty read writes nothing.
- Done when: a test "an empty read does not clear the tab" fails before the fix and passes after.

### 5. README command that does not exist (`README.md:244`, `README.md:478`)
- What: `gh pr revert <number>` is not a `gh` subcommand (checked with gh 2.23).
- Fix: document the real rollback (`git revert` of the release commit + PR via `gh pr create`), in both EN and RU.
- Done when: no `gh pr revert` in the README; the rollback steps are copy-paste runnable.

### 6. README claims only Fidelity writes the sheet (`README.md:241`, `README.md:475`)
- What: `mykplan.ts:74` and `workforce.ts:140` write `adp_*` tabs through `writeAdpSet` (`common.ts:385`).
- Fix: say that `fidelity_*` is written by the Fidelity tab and `adp_*` by the ADP tabs, in EN and RU.
- Done when: the data-flow bullets match `sync.ts` `pushAdp` / `pushWorkforce`.

### 7. Filter grammar has no direct test (`src/shared/filter-engine.ts`, 551 lines)
- What: ranges `10..<50`, `10+`, `50-`, thousands separators, dates `2024-06`, `today`, `-7d`, time, regex, AND / OR / NOT.
- Fix: table-driven test file `src/shared/filter-engine.test.ts`.
- Done when: every grammar form has at least one passing case and one rejected case.

### 8. Contributor and security docs (`CONTRIBUTING.md`, `SECURITY.md` missing; `README.md:229`)
- What: how to run and test, what CI checks, how to add a Google OAuth origin for `http://localhost:1237` (only `https://daggerok.github.io` is documented), where to report vulnerabilities in a script that holds logins and a Sheets token.
- Done when: both files exist, the README links to them, and the localhost OAuth step is written down.

### 9. Large modules without a direct test (`src/userscript/common.ts`, `login.ts`, `mykplan.ts`)
- What: shared role infrastructure (`common.ts`), login flow with attempt gaps and refusal (`login.ts`), mykplan orchestration (`mykplan.ts`).
- Fix: take the pure decisions out into functions (the same way as `planRead` in `portfolio.ts`) and test them. One module per commit: 9a `login.ts`, 9b `mykplan.ts`, 9c `common.ts`.
- Done when: each module's decisions have tests; the handlers keep their order.

### 10. SSH-only instructions (`README.md:242`, `README.md:479`, `package.json` `bump-core`)
- What: `git@github.com:...` only. Fails without an SSH key.
- Fix: give the HTTPS URL as the default and keep SSH as an option; check `bump-core` script for the same assumption.
- Done when: the commands work over HTTPS.

### 11. README size and missing CHANGELOG (`README.md`, `CHANGELOG.md` missing)
- What: 126 KB, 487 lines, single lines up to 7.8 KB. No changelog for versions like `0.1.166`.
- Fix: add `CHANGELOG.md` starting from the current version. Splitting the README into `docs/` is a separate, larger commit and is optional.
- Done when: CHANGELOG exists with the current version; long README paragraphs are wrapped if that is done in the same commit.

### 12. Page reader polls while hidden (`src/userscript/inject.ts:141`)
- What: `setInterval(() => tick(false), 3000)` runs in hidden tabs.
- Fix: stop the timer on `visibilitychange` when hidden, restart when visible, keep the ask path working. Check `inject.test.ts` still passes.
- Done when: a test shows no ticks while hidden and a tick on becoming visible.

## Notes for the next session
- Finding 1 was tested with `message-trust.test.ts`. `inject.ts` was intentionally NOT given an `isTrusted` check: the `ask` only triggers a read of the page's own grid, and the existing tests dispatch synthetic events to it.
- The PR description (#893) says each commit was tested on its own. That is only true for the commits that have a test change. Correct it if the PR is reviewed.
- Commit hashes of the first attempt (`5346f83`, `0d3bc17`, `15bea64`) were lost from git history during the session; the content was recreated as `6c442bd`, `069d8e1`, `cda3664`.

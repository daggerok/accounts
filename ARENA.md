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

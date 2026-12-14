# Development

Bun, Parcel, React 19, TypeScript, Tailwind 4. All code lives in `src/`:

- `src/viewer` the React app (`app/` state, Google, i18n; `ui/` screens)
- `src/shared` framework-free code used by the viewer and the script: data model, parser, Google Sheets client and tabs (ready for a Solid 2.0 viewer later)
- `src/userscript` the Tampermonkey script: page reader, corner panel, login, Sheets writes
- `src/build` userscript bundle, CSP

```bash
bun install
bun run serve        # http://localhost:1237, with a dev userscript at /accounts-sync.user.js
bun test
bun run build        # dist/: the viewer and the userscript
```

Pull requests run the tests and the build; main deploys GitHub Pages. Bump `version` in `package.json` on every script change, Tampermonkey updates by it

## Rollback

A bad change goes back the same way it came in, through a pull request: there are no release tags, and the Pages environment deploys only from `main`, so starting the workflow by hand on an older commit does not deploy it

1. Open a revert pull request of the bad one: `gh pr revert <number>` (or `git revert <sha>` of its squash commit on a new branch)
2. If the reverted change touched the userscript, bump `version` in `package.json` to the next number above the live one: the build refuses a changed script whose version is not newer than the live one, and Tampermonkey only updates to a higher version
3. Merge it once its checks pass; about two minutes later the deploy job confirms that the live `version.json` carries the new commit and the live script its version

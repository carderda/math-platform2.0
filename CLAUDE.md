# Project rules

## Spec progress (global rule, applies to every spec-driven project)
- `docs/SPEC.md` section 10 is the list of spec items, each with a stable ID. Add a row before building anything new.
- Tests cite the ID in a describe/it title as `[ID]`. Code in progress cites `// @spec ID`.
- Before opening a PR run `npm run spec:status`. It writes `docs/spec-board.html` and `docs/spec-status.json` locally (gitignored, never committed); the global board in `~/projects/rules/status/ALL.md` reads the JSON. Never edit those by hand.
- CI runs `npm run spec:check`, which fails on unspecced IDs and failing tagged tests.
- The PR description lists the IDs the PR moves (for example "E-TERM: building to done").
- Decisions go in the PR description under "Decisions". Never create a decision-log file.
- Never add Claude as a co-author on commits. Never manually edit CHANGELOG.md or auto-generated files.

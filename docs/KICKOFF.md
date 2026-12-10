# Claude Code kickoff

Read `CLAUDE.md`, `docs/SPEC.md` (esp. section 10), then run `npm install && npm test && npm run spec:status`.

State: 73 tests pass; board 7/33 (M1 6/7, M3 1/9).

Do first (small, one PR):
1. `git init`, first commit of what's here. Commit message comes from Carson's tracker row; ask him for it. No Claude co-author. No secrets.
2. E-TERM: engine function returning which term of a wrong line differs, plus a yellow follow-through verdict if not exposed.
3. Update SPEC.md section 5: guided-question templates and generator-first next problems are APPROVED.

Then M2 (C-* items: classifier prompt, `Domain` interface, eval harness with 95% CI, false-alarm rate, confusion matrix), then M3 student view, M4 teacher view, M5 README/CI/demo/live link. M6 only after M5.

Student UI: read `docs/ui-handoff/README.md` and `docs/ui-handoff/ui-ux.md` first; the locked notebook look overrides older feedback. NO red or alarm colours on student screens: box every working line K3-style with a green / accent / yellow hard shadow and an icon mark; never mark the wrong term itself (see SPEC section 2). Still true: previous line always shown; lines 4 to 12 fade, later lines erased; new-problem screen shows just the problem plus a Start button; ink composer (`packages/ink`) is approved.

Repo name is undecided (Carson floated `math-platform2.0`; "2.0" may read as a successor to his edexia work, which this must not use). Repo must be public under carderda when created.

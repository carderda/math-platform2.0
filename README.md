# Misconception finder

A student solves a linear equation line by line. The app finds the first wrong line, names the misconception behind it, and walks the student through finding and fixing the wrong term. The teacher watches the whole class live and can send help to anyone who is stuck.

> **Simulated handwriting, no OCR.** Every student in this demo is simulated. Their handwriting is drawn from their typed working (a glyph font in `packages/ink`), and the checker grades the typed text underneath. Nothing reads real handwriting. A real person trying the app types their lines.

## Try it

| Screen | URL |
|---|---|
| Student, one problem | `/student` |
| Student, in a class | `/student?class=8B&name=Sam` |
| Teacher board (24 simulated students plus any real tabs in the class) | `/teacher?class=8B` |
| Simulated workings, as handwriting | `/sim` |

Open the teacher board and a student tab side by side to see a mistake arrive and to send help.

## How it works

```
 student types or "writes" a line
            │
            ▼
 packages/engine ── deterministic checker: first wrong line, the wrong term, follow-through lines
            │
            ▼  (only when there is a mistake, at Submit)
 /api/classify ── Claude Haiku 5.5 names the misconception (packages/classifier)
            │     rate limit per client + $1/day spend cap; on any miss the tutor uses generic wording
            ▼
 tutor ── Find it (tap the wrong term) → Fix it (pick the right term) → line fixed, carry on
            │
            ▼
 teacher board ── per question, mistakes grouped by misconception, "Go and see", Help
```

| Part | What it does |
|---|---|
| `packages/engine` | Parses and solves linear equations, checks a working line by line, finds the wrong term, generates problems and simulates each misconception. No LLM. |
| `packages/classifier` | One Haiku call with a structured-output schema that can only answer a label from the taxonomy. Recorded answers make the tests and eval free to run. |
| `packages/ink` | Turns text into handwriting strokes for the simulated students. |
| `apps/web` | Next.js app: student notebook, tutor, teacher board. Tabs in one class talk over `BroadcastChannel`, so the live class works with no server state. |

The LLM never decides whether a line is right. The checker does that deterministically, and the classifier is only asked to name a mistake the checker already found.

Classifier eval (`data/eval/report.md`): 10/10 on the held-out set (Wilson 95% CI 72%–100%), and no false alarms on correct work when the checker gates it.

## Run it locally

```bash
npm install
npm run web          # http://localhost:3100
```

With no `ANTHROPIC_API_KEY`, everything works and the tutor uses its generic wording. To name misconceptions, put the key in `apps/web/.env.local`:

```
ANTHROPIC_API_KEY=...
```

## Checks

```bash
npm test             # unit and component tests (the classifier replays recorded answers: no key, no cost)
npm run typecheck
npm run spec:check   # every spec ID is real and its tests pass
npm run eval         # classifier eval from the recording
```

CI runs the build, tests, typecheck and spec check on every push and pull request (`.github/workflows/ci.yml`).

## Deploy (Netlify)

`netlify.toml` builds `apps/web`. In Netlify: add the site from this GitHub repo, then set `ANTHROPIC_API_KEY` under Site configuration → Environment variables. The daily spend cap keeps its count in Netlify Blobs, which needs no setup.

Spend cap: at most 440 classifier calls per Brisbane day. One call costs at most about $0.00225 (2k input and at most 4,096 output tokens at Haiku 5.5's $0.10 / $0.50 per million), so a full day stays under $1. If the count can't be read, no call is made.

## Spec

`docs/SPEC.md` is the source of truth. Every requirement has an ID, and the tests cite it.

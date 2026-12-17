# P1 misconception finder: spec v1

Status: draft for Carson's approval. Engine (M1) is built; everything below the engine is not.

## 1. What it is

A student writes a worked solution to a linear equation line by line. The app finds the first wrong line with a deterministic checker, names the misconception (LLM, M2), guides the student to find and fix the wrong term, fixes the line, and sets a fresh problem. The teacher sees all of it live.

Scope: one-variable linear equations, 3 to 5 line solutions, 8 misconceptions plus arithmetic slip (taxonomy `linear-misconceptions-0`).

Audience: US Grade 8, Common Core 8.EE.C.7 (Carson, 12 Dec 2026; was Year 7): rational coefficients, brackets to expand, like terms to collect, x on both sides, and equations with one solution, no solution or infinitely many (8.EE.C.7a).

## 2. Student flow

1. **Work.** Lines are written with no marking. The app checks every line silently; the student sees nothing.
2. **Submit.** The whole working is shown with a colour per line, never colour alone (mark beside each):
   - The problem line is shown plain, not boxed. No line numbers.
   - Every working line is a 2px ink box with a hard offset shadow (the K3 box). All boxes take the width of the widest line, and the `=` signs line up in one column.
   - The shadow colour is the verdict, with a mark in the margin (marks line up in one column). Icons only, no words, except where noted:
     - green `#2f9e44`, green square with a white tick: correct given the problem
     - dark orange `#e8590c`, orange square with a white ✕: a mistake. That is every line that does not follow from the line before it: the first wrong line, any later independent mistake, and a right value reached by a wrong step.
     - yellow `#f5cf4a`: follow-through, a correct step from the student's own wrong line. Each such line gets two small yellow squares with words: a green tick "STEP" and an orange ✕ "RESULT" (rev: was an orange up-arrow; Carson, 10 Dec 2026: an ✕ is clearer). These are the only working-line labels; to be revisited for an icon-only signal (Carson, 10 Dec 2026).
     - all lines correct: the last line gets the green tick plus the word "SOLVED", with no box around it.
   - The wrong term is **not** marked. The student finds it; that is the point (Carson, 10 Dec 2026). No red anywhere on student screens.
3. **Guided questions (the tutor, on the right page).** Two steps about the first mistake, worded from a template per misconception (Carson, 10 Dec 2026; was one question). No skip, no "tell me".
   - **Find it:** the student taps the term on the crossed line that went wrong. A wrong tap gets a nudge that narrows where to look; the student taps again. Each sign is a tile of its own ([6x] [−] [5x] = [8] [+] [3]; a leading term with no sign has none). When the mistake is only the sign, the sign tile is the right tap; otherwise the term's own tile (Carson, 14 Dec 2026).
   - **Fix it:** the tile row from Find it stays in the top half of the page, the tapped tile marked and nothing tappable; below it the student types what that term should be; it is checked exactly (any equal form counts: 7, +7). A wrong answer gets a hint from the template, never the answer; the student tries again. No choices (Carson, 12 Dec 2026: choices could be guessed by clicking through them).
   - The misconception is named by a live classifier call (M2, Haiku) made at Submit, while the student does Find it (Carson, 10 Dec 2026). If the call fails, or the label is arithmetic slip or unclear, the tutor uses generic wording.
   - If no single term can be blamed (E-TERM returns none), Find it is skipped and the student rewrites that line.
   - On a solved line "x = c" Find it is skipped (one term to tap). For combine-unlike, Fix it asks for the whole side (4x + 3), not one term. A wrong tap greys that tile out.
   - Wording per misconception lives in `apps/web/lib/tutor-wording.ts` (teacher pass, 10 Dec 2026).
4. **Auto-fix.** On the chosen answer the wrong term fades out and the corrected term fades in. Lines below are erased. The student continues from the next line.
5. **Re-submit.** If correct, a new problem (the generator picks one where repeating the misconception gives a different answer). Otherwise back to 2.

Every attempt is kept (attempt 1, attempt 2). Only the teacher sees earlier attempts, in the M4 views; the student sees only the current working (Carson, 10 Dec 2026).

## 2a. Steps and finishing (Grade 8; Carson, 11 and 12 Dec 2026)

The learner is a Grade 8 student: full working, every move shown, plain wording. Adaptive help for stronger students is later.

- **Two kinds of step.** An equation line, and a both-sides line: what the student does to each side, written as one line with two parts and no `=` (typed `-8x  -8x`, drawn as two parts). It sits between the equation it acts on and the result, the left part centred under the term it acts on on the left, the right part likewise on the right; every `=` on the page shares one column. Rendered exactly as written, so a badly written one can be marked.
- **Every move on both sides needs its row.** An equation line whose sides change (not just collecting, reordering or swapping sides) with no both-sides row before it is right but not shown: a dashed "? What did you do to both sides?" gap above it. Answer-only work gets the same gap. Not solved until it is filled.
- **A both-sides row is marked on its own**, only when something is off (a right row has no mark; Carson, 11 Dec 2026): ✕ ONE SIDE ONLY when one part is missing, ✕ NOT THE SAME when the two parts differ, ✕ for × 0 or ÷ 0. A row that is right but brings the equation no closer to solved gets the words EXTRA MOVE, no tick.
- **A row that undoes the wrong way is wrong** (reviewers, 11 Dec 2026): −3 on 3x, ÷2 on x/2. It gets ✕ WRONG OPPOSITE with the move that would undo it; the line written from it is follow-through. EXTRA MOVE is only for a row that cancels no term.
- **Not finished means nothing is marked** (Carson, 12 Dec 2026). Submit stays disabled until the last line is an answer: `x = number`, `number = x`, `no solution` or `all x`, or a line that can't be read (so the student learns what to fix). No ticks, no crosses, no NOT FINISHED message: the student knows they aren't done. An answer that only needs simplifying (`x = 8/4`) can be submitted and shows SIMPLIFY. A teacher's Help still opens the tutor mid-working (T-PUSH); only then can the dashed `x = ?` line with NOT FINISHED appear.
- **No solution or every x (8.EE.C.7a).** When the x terms cancel, the working reaches a line with numbers only: false (`3 = 5`) means no solution, true (`6 = 6`) means every x. The student then writes the answer in words on its own line: `no solution`, or `all x` (also accepted: `infinitely many solutions`, `every x`, `all real numbers`). That line needs no both-sides row and is crossed if it disagrees with the line above. Without it the work is NOT FINISHED, with a dashed line asking what that tells you about x. A numbers-only line in such a working is a step, not a check line.
- **Quicker way.** After SOLVED only, one rule-based note when the working took more lines or moves than needed (a line left uncollected after a move, an extra move). No note when the working is complete and short.

## 3. Handwriting and typed

- Handwriting is the input layer; text is the transcription. A line is stored as `ink` plus its transcription (`text`, and `latex` derived from it). The checker reads only `text`.
- Simulated students: **all** student data is simulated (every benchmark and generated working). The flow is three bookends: (1) the student's handwriting goes in; (2) it is transcribed to text/LaTeX, which the checker grades and nobody is shown; (3) the student gets their own handwriting back, graded in the boxes (Carson, 10 Dec 2026). There is no OCR or real transcription step, and the README says so (Carson, 10 Dec 2026).
- "Test as student" (a real person trying the app) is **typed only**: lines are typed as text and shown as typed math. No handwriting and no transcription step.
- Colours and marks are identical for handwritten and typed lines.
- Ink comes from a **glyph library**: Carson handwrites about 20 symbols (0 to 9, x, + − × ÷ = ( ) / .) several times each, in 2 to 3 hands. Lines are assembled with small jitter in baseline, size and spacing. A capture page records strokes to `glyphs.json`.

## 4. Teacher views (all MVP)

- **Layout (Carson, 10 Dec 2026):** one screen for the whole worksheet (direction 2, "progress bars"), plain words, no line-level detail. Header chips: working, finished, need you.
- **3A Where students are (rev 1):** one row per question on the worksheet, not per line (Carson: "want insight into what problem they're on, don't care about what line"). Each row: the problem, a bar (finished it / has a mistake on it / not there yet), how many are on it, who is stuck. Clicking a row lists the names on it.
- **3B Mistakes (rev 1):** grouped by misconception across the whole worksheet, biggest first: count, plain-words name, which questions, an example (previous line green, wrong line with the wrong term in red), the students, and Help all. A repeat flag on students who made the same mistake on more than one question.
- **3C Needs attention (rev 1, "Go and see"):** one card per student with an unfixed mistake on any question, longest on the slip first, with the question, time, previous line and wrong line together, and Help.
- **S3 Student panel:** the student's work up to the first mistake, the diagnosis, and Push question.
- **Push question:** from 3A, 3B, 3C or S3, to one student or to everyone in a mistake group. It appears on the student's screen as step 3 above, even mid-working. The teacher sees the answer live.
- Sync for the demo: BroadcastChannel between tabs. A real server for teachers' problem sets comes in M10 (Carson, 16 Dec 2026); the live board across devices is the milestone after.
- **The class (Carson, 10 Dec 2026):** about 24 simulated students on one shared worksheet (3 generator problems), each carrying at most one misconception, written in handwriting by the ink composer. They replay their working line by line on a timer so the views move like a live lesson. Any /student tab joins as one more student. A shared worksheet is needed for 3B to group (the 50 benchmark students each have their own problem).
- **Diagnosis for simulated students:** the classifier's recorded label when one exists; until recordings are made (needs the API key), the generator's injected label stands in and is marked as such in code. Real tabs use the live label (S-LABEL).
- **Push question (Carson, 10 Dec 2026):** sends the tutor (Find it, Fix it) for the student's first crossed line. The student's screen jumps to it even mid-working; the teacher sees each tap and pick live.
- **Attempts** reach the teacher over the same channel (closes the S-ATTEMPTS sessionStorage gap).

## 5. Decisions so far

- Deterministic checker finds the first wrong line; the LLM only names the misconception.
- Engine is a reusable package; the classifier and eval take a `Domain` interface. A second domain is M6, after M5.
- Guided questions come from templates, one per misconception. APPROVED by Carson (9 Dec 2026).
- Next problems come from the M1 generator for the MVP (generator-first). LLM variety later. APPROVED by Carson (9 Dec 2026).
- Student gets no feedback before submit.
- Classifier model is `claude-haiku-5-5`, pinned. Carson's choice (9 Dec 2026), for the per-call cost on the live link.
- The classifier must think before answering (Carson, 9 Dec 2026). Haiku 5.5 has no switch for that; effort `high` is the lever (thought on 37/40 items vs 6/40 at `low`; every wrong label came from a call that did not think). The eval report tracks the thinking rate.
- Classifier answers are recorded once and replayed by tests and CI; re-recording is a deliberate step when the prompt or model changes. Replaces "temp 0", which current models reject.
- The classifier is given the checker's first wrong line and E-TERM's wrong term, not just the raw working.
- Devices: laptop and iPad (768px wide and up), both screens. Phones are out of scope for now (Carson, 11 Dec 2026).
- The live classifier sends the whole working, the same prompt the eval measures (review, 11 Dec 2026).

## 6. MVP and later

MVP: section 2 in full, section 3 (simulated), section 4 in full, eval harness, README, live link, 60 to 90 s demo.
Later: LLM-written problem variety, groups, second domain, real stylus capture and OCR.

## 7. Milestones

- M1 engine: done (checker, simulator, generator; needs the "which term differs" addition for term highlighting).
- M2 classifier and eval harness (Domain interface).
- M3 student view, auto-fix, problem picker, glyph capture and ink composer.
- M4 teacher views, push question, sync.
- M5 README, CI, demo, live link with rate limit and daily spend cap.
- M6 optional second domain.
- M7 step grader (PR A): both-sides rows, every move shown, not-finished and simplify states, quicker-way note (section 2a).
- M8 taxonomy v1 (PR B): four new Year 7 mistake types, an honest no-match, a new blind held-out eval.
- M9 Grade 8 (Carson, 12 Dec 2026): retarget to Common Core 8.EE.C.7, including equations with no solution or every x.
- M10 teachers set the problems (Carson, 16 Dec 2026): sign in, make a problem set, share a class code; any letter as the variable. Section 11.
- M11 two equations (Carson, 17 Dec 2026): elimination and substitution, ahead of the rest of M10. Section 12.

## 8. Evaluation

Top-1 label accuracy on the 10 held-out items with a Wilson 95% interval (n = 10 is wide). False-alarm rate on the 10 correct items. Confusion matrix. The 360 simulated items measure the pipeline only; the labeler of the held-out set was an LLM.

Taxonomy v1 (Carson, 11 Dec 2026): a second held-out set of 50 items (39 wrong across 13 labels, 5 no-match, 6 correct) was written by a separate agent that never saw the prompt or the recordings; Carson spot-checks it. Both held-out sets are reported.

## 9. Open

- Final names for the colour labels, the exact guided-question wording for all 8, the teacher-side wording of diagnoses.
- RESOLVED: the live link makes real classifier calls at Submit, under the M5 rate limit and spend cap (Carson, 10 Dec 2026).

## 10. Spec items (source of truth for the progress board)

Every row has a stable ID. Tests cite it in a `describe`/`it` title as `[ID]`; code in progress cites it in a `// @spec ID` comment. `npm run spec:status` reads this table and regenerates `docs/spec-board.html` and `docs/spec-status.json`. Do not edit those two files by hand. Add a row here before building something new.

| ID | Milestone | Item |
|---|---|---|
| E-PARSE | M1 | Parser reads implicit multiplication, brackets, fractions, unary minus |
| E-SOLVE | M1 | Exact rational solver |
| E-CHECK | M1 | Checker finds the first wrong line, follows through, never marks unreadable as wrong |
| E-TAXON | M1 | Taxonomy `linear-misconceptions-0` (8 misconceptions plus labels) |
| E-SIM | M1 | Buggy-procedure simulator with verified items per label |
| E-GEN | M1 | Problem generator and correct-solution generator |
| E-TERM | M1 | "Which term differs", for the guided question, auto-fix and teacher views (rev 1: not shown to the student at submit) |
| C-PROMPT | M2 | LLM classifier prompt, pinned model `claude-haiku-5-5` at effort `high` so it thinks before answering, structured JSON, given the checker's wrong line and wrong term; answers recorded and replayed (rev 2: temp 0 is not available on current models; effort high added) |
| C-DOMAIN | M2 | `Domain` interface (taxonomy, checker, simulator) |
| C-EVAL | M2 | Eval harness: top-1 accuracy on the 10 held-out items |
| C-CI95 | M2 | Wilson 95% interval reported |
| C-FALSEALARM | M2 | False-alarm rate on the 10 correct items, both for the pipeline (checker gates the LLM) and for the LLM alone (rev 1) |
| C-CONFUSION | M2 | Confusion matrix |
| S-INK | M3 | Ink composer from Carson's glyph library; simulated students see their own handwriting graded in the boxes; the text/LaTeX transcription is internal, not shown (rev 2) |
| S-WORK | M3 | Student writes lines with no marking; silent check |
| S-SUBMIT | M3 | Submit shows per-line colour plus mark; problem line unboxed; no line numbers (rev 2) |
| S-COLOURS | M3 | Each working line in an equal-width K3 box, `=` aligned, shadow green (correct) / orange (mistake: any line not following from the one before) / yellow (follow-through); icon-only marks, STEP (tick) / RESULT (✕) on yellow lines, SOLVED on an all-correct last line; wrong term not marked (rev 3) |
| S-GUIDED | M3 | rev 4 (Carson, 16 Dec 2026): the tiles always stay on one line. rev 3 (Carson, 14 Dec 2026): signs are their own tiles, the sign tile is the right tap for a sign mistake, and the tiles stay above Fix it. rev 2 (12 Dec 2026): two-step tutor on the right page: tap the wrong term (nudge on a wrong tap), then type its fix, checked exactly; a wrong answer gets the hint, never the answer, and there are no choices to click through; wording per misconception from templates, generic fallback; no skip |
| S-LABEL | M3 | Live classifier call (Haiku) at Submit names the misconception for the tutor; a failed call, arithmetic slip or unclear falls back to generic wording. rev 1 (Carson, 14 Dec 2026): wording never changes on screen; each piece (nudge, Fix it prompt and answer, hint after a miss, rewrite hint) takes the label known when it first shows, so a late label shapes only what shows after it lands |
| S-AUTOFIX | M3 | Wrong term fades out, corrected term fades in, later lines erased |
| S-NEXT | M3 | Re-submit leads to a generator problem where the misconception gives a different answer |
| S-ATTEMPTS | M3 | Every attempt kept for the teacher views; the student sees only the current working (rev 1) |
| S-TYPED | M3 | "Test as student" is typed text only, shown as typed math (rev 1: was typed display for the held-out items) |
| S-LONG | M3 | A line of working is never cut short while typing (second review: a 32-character cap cut a right line with the move written in and it was crossed); the field takes 64 characters, the same as the API |
| S-KEYS | M3 | Keyboard and screen reader (UX review, 12 Dec 2026): the line field takes typing the moment Start is pressed; after Submit focus moves to the result (the tutor, or the next button) and a live region says the outcome in words; every marked line is in the tab order and reads its verdict |
| S-WHY | M3 | A line that can't be read says why in plain words: a move in words (divide by 4) → write it as symbols; a number in words → digits; "check:" → just the equation; x used as times → × or *; a near-miss of no solution / all x → those words; another letter → use x (M10: in a question with another letter, "This question uses y."); no = → needs an = sign |
| S-SPREAD | M3 | Both notebook pages are the same width at every screen size, like a real spiral notebook (Carson, 12 Dec 2026). Long working shrinks to fit (never below 14px); below 1180px STEP and RESULT stack so the working keeps its room |
| T-STUCK | M4 | 3A where students are, per question: bar, count, who is stuck (rev 1) |
| T-MISTAKES | M4 | 3B mistakes grouped by misconception across the worksheet, wrong term highlighted, repeat flag (rev 1) |
| T-ATTN | M4 | 3C needs attention: per student, any question, previous and wrong line, time on slip (rev 1) |
| T-PANEL | M4 | S3 student panel with diagnosis |
| T-PUSH | M4 | Push question to one student or a mistake group, answer seen live |
| T-SYNC | M4 | BroadcastChannel sync between student and teacher tabs |
| T-CLASS | M4 | Simulated class: ~24 students, one 3-problem worksheet, timed replay; real tabs join |
| T-ROWS | M4 | Simulated students write each move as a both-sides row, as a real student must (G-MOVE), so their working reads like a real student's; the slip and its previous equation line are unchanged |
| R-README | M5 | README with architecture and the "simulated handwriting, no OCR" note |
| R-CI | M5 | CI runs tests, typecheck and the spec check |
| R-DEMO | M5 | rev 1: 60 to 90 s demo: Claude writes the shot list (`docs/demo-script.md`), Carson records it with his voice |
| R-LIVE | M5 | rev 1: live link on Netlify with the per-client rate limit and a $1/day spend cap (440 worst-case Haiku calls, Brisbane day, shared count in Netlify Blobs (eventual consistency), fails closed); over the cap the tutor uses its generic wording |
| R-NAV | M5 | The home page links to the teacher view as well as the student; the start note says how to type ÷ (/) and × (*) |
| X-DOMAIN2 | M6 | Optional second domain on the same engine |
| G-OPS | M7 | Both-sides rows: a line with no `=` in two parts (left, right), read, stored and drawn as written; each part centred on the term it acts on in the line above; one `=` column for the page |
| G-MOVE | M7 | A line whose sides change with no both-sides row before it is right but gets the dashed "? What did you do to both sides?" gap (answer-only too); collecting, reordering and swapping sides need no row; not solved until filled |
| G-ONESIDE | M7 | A both-sides row is marked on its own: ✕ ONE SIDE ONLY, ✕ NOT THE SAME, ✕ for × 0 / ÷ 0; a right row has no mark (rev 2) |
| G-UNFINISHED | M7 | rev 4 (third review): after the tutor fixes a line and an answer is already last, the note says "Fixed. Submit when you're ready.", not "carry on". rev 3: a check line after the answer (6(5) + 3 = 5(5) + 8) can be submitted too. Submit is disabled until the last line is an answer (x = number, number = x, no solution, all x) or can't be read; unfinished work is never marked by the student's own Submit and no "not finished" note is shown. SIMPLIFY for an unsimplified answer; never SOLVED; `number = x` counts as finished |
| G-EXTRA | M7 | rev 3 (reviewers, 11 Dec 2026): a right both-sides row that cancels no term gets EXTRA MOVE, no tick; moving x to the other side or ÷ first is not extra |
| G-TIP | M7 | After SOLVED only, one rule-based QUICKER WAY note (line left uncollected after a move, extra move); none for complete, short working |
| G-ALIGN | M7 | Measured headless: every both-sides part centred on its term (within 1px) and every `=` of a page in one column |
| G-KEEP | M7 | Keep going clears every mark: nothing says how the work is going until it is submitted again (Carson, 12 Dec 2026). A gap opened for the missing row keeps its question as the field's placeholder. A row under a line that can't be read is still drawn as its two parts (×2 ×2, never ×2×2) |
| T-TYPES | M8 | Taxonomy `linear-misconceptions-1` adds wrong-inverse-op, divide-wrong-way, detached-minus, equals-chain; old ids unchanged |
| T-SIM | M8 | The simulator produces verified items for the three new types it can (equals-chain is written by the checker rule) |
| T-CHAIN | M8 | A line with two or more = signs that reads as a chain is a mistake labelled equals-chain by the checker, never "can't read", and needs no classifier call |
| T-NOMATCH | M8 | The classifier may answer no-match; the teacher sees "Didn't match a known mistake" and the student goes on the needs-attention list; the student gets the generic wording |
| T-MISCOPY | M8 | A number or term copied down wrong with no calculation behind it is its own label, not a misconception; the teacher sees "Miscopied a number"; arithmetic slip now means a calculation that came out wrong (Carson, 11 Dec 2026) |
| T-EVAL | M8 | Held-out v1 (50 items, blind agent): top-1 accuracy with Wilson 95% CI, no-match recall, false alarms; the old 10-item set still reported |
| G-WRONGOP | M7 | A row aimed at a term but using the wrong opposite (−3 on 3x, ÷2 on x/2, ×3 on 3x, +8x where 8x is) gets ✕ WRONG OPPOSITE and names the move that undoes it; the line under it is follow-through, not the first mistake |
| G-UNDO | M7 | A wrong-opposite row opens the tutor (Carson, 12 Dec 2026): it asks for the move that undoes the term ("3x means 3 × x. What do you do to both sides to undo × 3?"); the student types it, checked exactly; the right move rewrites the row and the line under it and erases the lines below; nothing on the page names the move before the student types it |
| G-ROWREF | M7 | With rows above a crossed line, the tutor and the teacher panel find the wrong term against what those rows give (−4x − 1 = −9, +1 +1 → −4x = −8), so the fix never contradicts the row |
| G-YEAR7 | M7 | Accepted as Year 7 write it: dividing in place (4x/4 = 8/4) shows the move; a check line (x put back in, both sides equal) is right and doesn't stop SOLVED; two moves in one row (−4x − 9  −4x − 9) |
| G-ONE | M7 | One grader (Carson, 12 Dec 2026): the checker behind the classifier and the eval is the screen's step grader, fed the whole working (rows too), so the first mistake, "finished" (x = 4 and 4 = x) and "correct" never disagree between what the student sees and what is labelled or measured |
| G-METHOD | M7 | rev 2: A right value reached by a wrong move is a mistake (Carson, 12 Dec 2026): a move written into the line (x = 4 − 2 under 2x = 4) must do the same to both sides of the line above, or the line is crossed even though x is right. Also when the move written in is the wrong kind for what the line shows was done (x = 4 − 3 under 4x = 4: −3 written, ÷4 done; x = 8 ÷ 2 under x + 4 = 8). Doubling written as adding (x = 7 + 7 under x/2 = 7) stays right |
| G-ROW | M7 | rev 2 (third review, 12 Dec 2026): checked across every row since the last line, not just one (×2 then −3 where −6 was needed is crossed). Flipping every sign needs no row, so ÷4 on −4x = −8 straight to x = 2 is right, the same as with −x = −2 written between. A + or − row that really cancels a term, under a line that did another kind of move (+4 then the line divided by 4), is right and the line gets the gap; a × or ÷ row is never let off that way (÷5 to cancel +5 stays crossed). rev 1: A both-sides row must give the line under it (second review, 12 Dec 2026). When that line follows from the equation above by one move and the row is not that move, the row is the wrong opposite and the tutor asks for the move: ÷3 to undo +3, +1 where +9 was needed, −3 to undo 4x. A right row followed by a line that skips more moves keeps the dashed gap |
| G-INLINE | M7 | Any single move written into the line shows the move and needs no row: 8/4, 4 − 2, 2·7, 7(2), (2)x/2; multiplying the whole equation by −1 (−5 = −x → 5 = x) needs no row |
| G-GRADE8 | M9 | The audience is US Grade 8 (Common Core 8.EE.C.7, Carson, 12 Dec 2026): the problem mix keeps rational coefficients, brackets, collecting and x on both sides; Year 7 rules (G-YEAR7) still hold |
| G-NONE | M9 | rev 3: a bare true or false is not an answer (Carson, 12 Dec 2026): it is not a solution, so it is not read as no solution or all x, as the last line or in the tutor's second question; any wording a Grade 8 student uses for either answer is read (every number, everything, infinite, always true, identity; nothing, never, no x, empty set), from one reader shared by the grader and the tutor. A numbers line with a verdict after the answer (33 = 33 true) is a check line. rev 2: No solution or every x: a numbers-only line (3 = 5, 6 = 6) is a step, not a check; a final words line (no solution; all x, infinitely many solutions, every x, all real numbers) finishes it, needs no row, and is crossed when it disagrees with the line above; until it is written Submit stays disabled (G-UNFINISHED). Also read: there are no solutions, no real solution, x = no solution, x = all real numbers, x can be any real number, true for all x, and a false or true numbers line said so in words (5 = 9 false, 5 ≠ 9 so no solution, true, all x). After a numbers-only line, a wrong answer (x = 0 under −8 = −8, all x under 5 = 9) opens a typed talk with the tutor, never a number to fill in and never the rule up front (Carson, 12 Dec 2026): first "is −8 = −8 true or false?", then "which values of x make it true?"; a wrong answer gets a nudge to try values of x, and the right answer is written into the line, as Fix it does |
| G-MIX | M9 | About 1 in 8 new problems has no solution or every x (half each); after a misconception (S-NEXT) the next problem always has one answer |
| V-LETTER | M10 | The grader accepts any single letter a-z as the variable and gives the same marks as for x; two letters in one question are refused: "Two letters, so there's no single answer. Use one." (section 11) |
| V-SCREENS | M10 | Student, tutor and teacher screens use the question's own letter; a line in another letter says "This question uses y." and is not marked wrong; mistake naming is the same whatever the letter (section 11) |
| W-SIGNIN | M10 | A teacher signs in with a one-time link sent to any email address (section 11) |
| W-SETS | M10 | A teacher creates, renames, reopens and deletes their own problem sets (section 11) |
| W-TYPE | M10 | Type or paste up to 20 questions, each checked as it is written (section 11) |
| W-MAP | M10 | The mistake map: which mistakes each question can catch (section 11) |
| W-GENERATE | M10 | Generate questions by type, count and letter (section 11) |
| W-SHARE | M10 | Share freezes a copy and gives a class code and a link (section 11) |
| W-JOIN | M10 | A student opens a class code on any device without signing in (section 11) |
| W-CLASS | M10 | The class board shows the teacher's own questions (section 11) |
| W-CAP | M10 | One shared $1 a day limit for mistake naming and uploads (section 11) |
| W-UPLOAD | M10 | Upload a photo or PDF and confirm the equations found in it (section 11) |
| SOE-MARK | M11 | Marks a two-equation working: a line is right if it is true at the answer; later lines that follow from the first mistake are follow-through; finished when both letters have a value (section 12) |
| SOE-MAKE | M11 | Makes two-equation problems from a seed, `/student?type=systems&seed=4`: one whole-number answer, no 0, x not equal to y (section 12) |
| SOE-SCREEN | M11 | One column student screen for two equations: numbered pair with a brace, lines below, maths never under 20px at the listed sizes (section 12) |
| SOE-MOVES | M11 | Students can write how they got a line, shown as written: `(1) + (2)`, `(1) into (2)`, moves on both sides (section 12) |
| S-FULL | M11 | The teacher chooses whether full working is required (`working=full` or `working=equations`), for one-letter and two-equation questions; it never changes whether a line is right (section 12) |
| SOE-NAME | M11 | The app names the mistake when exactly one known mistake gives the line, asks the student when two or more do, and asks Claude when none do; five new names (section 12) |
| SOE-RENAME | M11 | Four teacher-facing names change: Joined unlike terms, Minus only hit the first term, Multiplied only the first term, Moved a term, kept its sign; ids stay the same (section 12) |
| SOE-FIX | M11 | The tutor helps fix the wrong line in a two-equation working, with a nudge only after a miss (section 12) |
| SOE-RETHINK | M11 | Two-part help for a cancelled letter that doesn't cancel: fix the line, then rethink the move; then two narrower questions, then stuck (section 12) |
| SOE-BOARD | M11 | The teacher's board for two equations, with Stuck as its own group, not a mistake (section 12) |
| SOE-CLAUDE | M11 | Claude names the two-equation lines the app can't explain; answers recorded once, the paid run needs Carson's yes (section 12) |

## 11. Teachers set the problems (M10; Carson, 16 Dec 2026)

The full text of the M10 items. V-LETTER and V-SCREENS are approved to build; the rest are specced only.

```text
LARGE. Repo: ~/projects/maths-platform2.0. Teachers set the problems (milestone M10).
Design reference: https://claude.ai/artifact/3jz7SmvVmUJWfSjoSKp1nQ

GOAL
A teacher signs in, makes a problem set (typing, generating or uploading), sees which
mistakes it can catch, and shares a class code. Students on any device open that code
and work through exactly those problems.

OUT OF SCOPE
- Live teacher board across devices (next milestone). It stays same-browser.
- Student accounts; storing student names or work on the server.
- Equations that aren't linear, or that have more than one letter.
- Phones.

DEVICES
Laptop 1280x800, iPad 768x1024 and 1024x768. No sideways page scroll at any of them.

GLOSSARY
- Problem set: a teacher's saved, editable list of questions. Not "worksheet" or "quiz".
- Shared set: the frozen copy a class code opens. Not "published set".
- Class code: 6 characters that open one shared set. Leave out 0, O, 1, I and L.
- Mistake map: the grid of questions against the mistakes each can catch.
- Catches: a student making only that mistake would have a line crossed by the grader.
- Letter: the one variable in a question. Not "x" in wording about questions in general.

SLICES

V-LETTER  mode: AFK  critical: yes  blocked-by: none
The grader accepts any single letter a-z as the variable.
- 3y + 2 = 11 solves to y = 3.
- Test: every existing grader case, rewritten in another letter, gets the same marks.
- Two letters in one question is refused: "Two letters, so there's no single answer.
  Use one."
- Existing x questions and seeded links behave exactly as before.

V-SCREENS  mode: AFK  critical: yes  blocked-by: V-LETTER
Student, tutor and teacher screens use the question's own letter.
- On a question in y, the student types y, tiles and hints show y, and "all y" is
  accepted where "all x" is today.
- A line in the wrong letter says "This question uses y." It is not marked wrong.
- "no solution" and the other accepted answer words are still read as words.
- "Joined x and a number" becomes "Joined letter and number".
- Mistake naming gives the same label for a question whatever its letter. Recorded
  classifier answers still replay, with no new paid recording.

W-SIGNIN  mode: HITL  critical: yes  blocked-by: none
A teacher signs in with a link sent to any email address. No approval or allow-list.
- The link works once and expires after 15 minutes. A used or expired link says so and
  offers a new one.
- The teacher stays signed in on that browser and can sign out.
- Sign-in emails are limited per address and per visitor. Over the limit, the page says
  when to try again.
- The page never reveals whether an email already has an account.
- Local runs and tests capture the email instead of sending it.
  Test accounts: teacher-a@example.test and teacher-b@example.test, seeded locally only.

W-SETS  mode: AFK  critical: yes  blocked-by: W-SIGNIN
A teacher sees their problem sets, and can create, rename, reopen and delete them.
- Edits save by themselves and the screen shows "Saved". If a save fails it says so and
  the typed work stays on screen.
- Deleting asks first. Class codes already shared keep working.
- Teacher B can't open, change or list teacher A's sets, even with the direct URL.

W-TYPE  mode: AFK  blocked-by: W-SETS, V-LETTER
Type or paste questions, one per line, up to 20.
- Each line shows its answer, or a plain reason it can't be marked: no equals
  sign, two letters, not linear, or a symbol the app can't read.
- Pasted numbering such as "1)" or "a." is removed.
- No solution and every value are valid answers and are shown in words.
- Questions can be edited, reordered and removed.
- Share is disabled while any line can't be marked, and says how many to fix.

W-MAP  mode: HITL  blocked-by: W-TYPE
The mistake map, matching the design reference.
- Headings lean 30 degrees from vertical, up and to the right (60 degrees above
  horizontal). Equations and answers use JetBrains Mono. No heading is clipped or
  overlaps another at any listed width.
- A square is filled only when the question catches that mistake. Build this test first.
  Expected results, where every question also catches "Didn't flip the sign", "Changed
  one side only" and "Joined letter and number":
    5x + 8 = 3x + 24     nothing more
    4(x + 1) = 7x - 17   Bracket: first term only; Lost the sign dividing by a negative
    3 - (2x + 6) = -17   Minus not carried into the bracket; Lost the sign dividing by
                         a negative
    3y + 2 = 11          nothing more
    3 + n/4 = 10         Cleared only the fractions
    8x + 8 = 6x + 24     Divided only some terms
- It works for typed and uploaded questions, not only generated ones. If one can't be
  mapped, its row says "Can't map this one" and it can still be shared.
- Mistakes nothing catches are shaded, show 0 and offer Add, which adds a generated
  question that catches that mistake.
- The map can be read by keyboard and screen reader, not by colour alone.

W-GENERATE  mode: AFK  blocked-by: W-TYPE
Choose how many, which type and which letter, then add them.
- Types use plain names for the 6 the generator already makes.
- Every added question can be marked. Swap replaces one with another of the same type
  and letter. No duplicates within a set.

W-SHARE  mode: AFK  critical: yes  blocked-by: W-TYPE
Share freezes a copy and gives a class code and a link.
- Editing the set afterwards never changes what an existing code opens.
- Sharing again after an edit gives a new code. Sharing with no edits shows the same one.

W-JOIN  mode: AFK  critical: yes  blocked-by: W-SHARE, V-SCREENS
A student enters a code or opens the link, without signing in, and works through it.
- Works in a second browser with no shared storage. Questions match in text and order.
- An unknown code says so and lets them try again. Guessing codes is rate limited.
- A name typed by the student stays in the browser and is not stored on the server.
- The built-in class and single-problem links still work.

W-CLASS  mode: AFK  blocked-by: W-JOIN, W-MAP
"Open the class board" shows the teacher's own questions.
- Simulated students work on them and make only mistakes those questions can catch.
- A question that can't be mapped is marked "Simulated students skip this one".
- The board stays readable at 1, 6 and 20 questions.
- A student tab in the same browser still appears live, and Help still works.

W-CAP  mode: AFK  critical: yes  blocked-by: W-SIGNIN
One shared limit of $1 a day covers mistake naming and uploads.
- Calls made at the same moment can't go past it. If the count can't be read, no paid
  call is made, and the request gives up quickly instead of hanging.
- Reproduce the live site's known counter hang before changing it, and confirm it is
  gone afterwards.

W-UPLOAD  mode: HITL  critical: yes  blocked-by: W-TYPE, W-CAP
Upload a photo or PDF, and Claude pulls out the equations.
- Signed-in teachers only, with a size limit, a page limit and a per-teacher limit.
- Found equations appear beside the uploaded sheet, for the teacher to check and edit.
  None can be shared until the teacher confirms them.
- Text inside the sheet is never followed as an instruction.
- The file isn't kept after it has been read.
- At the daily limit, upload says it's back tomorrow. Typing and generating still work.
- Measure accuracy and cost on at least 10 sample sheets (printed, handwritten, skewed)
  and report both before this ships.

No slice is marked parallel-safe: they share the grader, the set screen or the database.

OPEN DECISIONS
1. Which database and email service to use. Propose one of each that works with Netlify,
   with its cost, before building W-SIGNIN. Create no accounts without Carson's yes.
2. The address sign-in emails come from. This needs a domain Carson controls.
3. Whether the map also shows the 3 newer mistakes: Undid it the wrong way, Divided the
   wrong way round, Dropped a minus sign. Default: no, show the original 8.

DROPPED OR SHORTENED
- Live board across laptops: moved to the next milestone (Carson, 16 Dec 2026).
- Ready-made problem sets: not chosen.
- The worksheet and type-and-see screens: not chosen. The type-and-see font was kept.

Update docs/SPEC.md first. Its "A real server is out of scope" line and the rule telling
students to use x both change. Never read or commit .env.
```

CHANGE 16 Dec 2026: V-SCREENS adds `letter=` to the student and teacher addresses (`/student?seed=4&letter=y`, `/teacher?letter=y`), which rewrites the built-in questions in that letter. Until W-TYPE exists there is no other way to open a question that isn't in x.

CHANGE 16 Dec 2026: V-SCREENS also covers the tutor's answer boxes (three reviewers): an answer in the wrong letter says "This question uses y.", keeps what was typed and is not logged as a wrong answer. Questions in x keep their old behaviour there.

CHANGE 16 Dec 2026: W-TYPE and W-MAP show no tick beside an answer (Carson: it serves no practical purpose). The answer itself says the question can be marked.

CHANGE 16 Dec 2026: V-SCREENS has a gate (Carson): a test walks the student, tutor and teacher screens in y and in x, and fails if anything but the letter differs. It runs on every PR.

CHANGE 17 Dec 2026: the four teacher-facing names in SOE-RENAME (section 12) replace the old ones quoted above in V-SCREENS and W-MAP.

## 12. Two equations (M11; approved by Carson, 17 Dec 2026)

Design: One column, https://claude.ai/artifact/Fu6N39WrgCDPtNtUjzRZjr

### Goal

A student solves two equations in x and y, by adding or subtracting them or by substituting. The app marks every line, names the mistake, and helps without giving the answer away. One-letter questions keep working as they do now, apart from the new full-working setting and four renamed mistakes.

### Not in this build

- Equations that must be multiplied first, and pairs with no solution or endless solutions. A student may still multiply or rearrange on their own, and a true line gets ✓.
- Teachers typing their own pairs, and letters other than x and y. Both come with the teacher problem-set screens.
- Reading handwriting. This build only leaves room for it.
- The problem-set sign-in and sharing pieces (M10). They stay specced and not started.
- Phones.

**Devices:** laptop 1280×800, iPad 768×1024 and 1024×768. No sideways page scroll.

### Words

- **System**: two equations with one answer pair. Screens say "two equations".
- **Move**: what the student says they did to get a line, such as `(1) + (2)`, `x = 3 into (2)` or `÷2  ÷2`.
- **Full working**: the teacher's setting for whether missing moves must be filled in.
- **Stuck**: every line is right, but the student missed both follow-up questions. Not a mistake.

### The rules behind it

**Marking**
- A line is right if it is true at the answer. Both letters are kept; nothing is swapped.
- The first line that isn't true is the mistake.
- A later wrong line that follows from the mistake and at most one other line above it gets ✓ STEP ✕ RESULT.
  Example: `4x = 16` is wrong. `x = 4` follows from it, and so does `y = 1`, from `x = 4` and equation (2).
- It is finished when both letters have a value, on two lines or one (`x = 3, y = 2`).

**Naming**
- The app works out which known mistakes would give exactly the student's line.
- One fits: name it. None fit: ask Claude, as today. Two or more fit: the tutor asks the student what they did, and their answer decides.
- "Missed a double minus" wins over "Mixed adding and subtracting" and "Cancelled a letter that doesn't cancel" when it gives the same line.

**Ready for handwriting**
- Work shows as written. The app never adds, removes or reorders a line.
- All work comes in one way: a list of lines, each an equation, a move or a note. A whole page can arrive at once.
- "Couldn't read this" is separate from "wrong". Typing never sets it.

### The pieces

Each is one visible behaviour. "Critical" means it must pass before shipping.

#### SOE-MARK · critical · needs nothing
Marks a two-equation working by the rules above.
- For `3x + y = 11` and `x + y = 5`: `4x + 2y = 16`, `2x = 6` and `3 + y = 5` are right. `4x = 16` and `2x = 16` are wrong.
- For `y = 2x − 1` and `3x + y = 9`: `3x + (2x − 1) = 9` is right. `3(2x − 1) + y = 9` is wrong.
- A true line that doesn't help, such as `0 = 0`, is right and doesn't finish the problem.
- Every existing one-letter test gets the same marks as before. One equation with two letters is still refused.
- Generated workings and random input never crash it.

#### SOE-MAKE · critical · needs SOE-MARK
Makes two-equation problems, opened with `/student?type=systems&seed=4`.
- Two kinds: a letter cancels by adding or subtracting straight away, or one letter is already alone.
- Whole-number answers from −6 to 6, never 0, never x = y, and neither equation equals 0.
- Some one-letter-alone problems have a 2 or more in front of the replaced letter, so "Ignored the number in front" can show up.
- A test makes 1,000 and checks every rule. The same address always gives the same problem.

#### SOE-SCREEN · critical · needs SOE-MAKE
The One column screen, from blank to solved.
- The pair sits at the top, numbered (1) and (2), with a brace. Lines run down the page with the `=` signs in one column.
- Submit stays off until both letters have a value, or the last line can't be read (so the student hears what to fix, as in one-letter questions). No marks show before Submit.
- When space is tight, the mark moves below the line. The maths stays at 20px or more at every listed size, including `3x + (2x − 1) = 9`; only a line too long even then shrinks the page further.
- Checked by walking one adding problem and one substitution problem at all three sizes.

#### SOE-MOVES · critical · needs SOE-SCREEN
Students can write how they got a line, and it shows as they wrote it.
- Accepted for combining: `(1) + (2)`, `(1) - (2)`, `add them`, `subtract them`.
- Accepted for substituting: `(1) into (2)`, `x = 3 into (2)`.
- Moves on both sides, such as `÷2  ÷2`, work as they do in one-letter questions.
- A written move helps decide which mistake it was. A move that doesn't give the line below it is marked on the move.

#### S-FULL · critical · needs SOE-MOVES
The teacher chooses whether full working is required, for one-letter and two-equation questions.
- Set in the address for now: `working=full` or `working=equations`. Full is the default, as today.
- With full, the student sees SHOW EVERY MOVE before they start, and a missing move asks "? How did you get this line?" or "? What did you do to both sides?".
- With equations only, a missing move is never asked about.
- It never changes whether a line is right.

#### SOE-NAME · critical · needs SOE-MARK, SOE-MOVES
Names the mistake by the naming rule. New names:

| Name | Equations | Student writes | Should be |
|---|---|---|---|
| Missed a double minus | `x + 2y = 9`, `x − y = 3` | `y = 6` | `3y = 6` |
| Mixed adding and subtracting | `3x + y = 11`, `x + y = 5` | `2x = 16` | `2x = 6` |
| Cancelled a letter that doesn't cancel | `3x + y = 11`, `x + y = 5` | `4x = 16` | `4x + 2y = 16` |
| Replaced the wrong letter | `y = 2x − 1`, `3x − y = 3` | `3(2x − 1) − y = 3` | `3x − (2x − 1) = 3` |
| Ignored the number in front | `y = x + 3`, `3x + 2y = 16` | `3x + x + 3 = 16` | `3x + 2(x + 3) = 16` |

- Existing names still apply: `2x = 7` from `x + y = 7` and `x − y = 3` is "Changed one side only", and `3x − 2x − 1 = 3` is "Minus only hit the first term".
- `2x = 4` from `x + y = 7` and `x − y = 3` has two explanations: mixed adding and subtracting, or `2y = 4` with the wrong letter. The tutor asks "How did you get this line?" first. If the answer doesn't settle it, the student gets the general wording.
- A test simulates every mistake and checks it gets its own name or the question.

#### SOE-RENAME · needs nothing
Four names teachers see change everywhere. The ids underneath stay the same, so past counts still compare.

| Today | New |
|---|---|
| Joined letter and number | Joined unlike terms |
| Minus not carried into the bracket | Minus only hit the first term |
| Bracket: first term only | Multiplied only the first term |
| Didn't flip the sign | Moved a term, kept its sign |

#### SOE-FIX · critical · needs SOE-NAME
The tutor helps fix the wrong line: find the wrong part, then type the fix, as today. A nudge comes only after a miss:

| Mistake | Nudge, in the student's own numbers |
|---|---|
| Missed a double minus | What is 2y − (−y)? |
| Mixed adding and subtracting | Did you do the same thing to the letters and the numbers? |
| Replaced the wrong letter | Equation (1) tells you what y is worth. Where is y in equation (2)? |
| Ignored the number in front | What does 2y mean if y is x + 3? |

- The fixed line replaces the wrong one, later lines clear, and the student carries on from there.
- If the first wrong line is a final value and no known mistake fits, the tutor asks them to try both values in both equations. This gets no mistake name.

#### SOE-RETHINK · critical · needs SOE-FIX
The two-part help for "Cancelled a letter that doesn't cancel".
1. "You added the two equations together. What does that give you?" After a miss: "What is y + y?"
2. "That's right, but it still has two letters in it, so you can't solve it yet. What else could you do with the two equations?"

- Part 1 says "subtracted" if that is what they did. The fixed line stays, because it is true.
- If their next try still has two letters, two narrower questions follow, one at a time: "Which letter has the same number in front in both equations?" then "What could you do to the two equations so that letter goes?"
- It never tells them which move to make. If they miss both, they show as stuck and can keep working.
- A student who added correctly and didn't get anywhere starts at part 2 when the teacher presses Help. Without Help, the app says nothing.

#### SOE-BOARD · needs SOE-RETHINK, SOE-RENAME
The teacher's board works for two equations, opened with `/teacher?type=systems`.
- The new names group students beside the existing ones. Both equations and the line before the mistake are shown.
- "Stuck" has its own group and isn't counted as a mistake.
- Simulated students cover all five new mistakes, one stuck student and one finished student.

#### SOE-CLAUDE · needs Carson · needs SOE-NAME
Claude names the wrong lines the app can't explain.
- It can answer with the new names, the existing ones or "Didn't match a known mistake".
- Answers are recorded once and replayed by tests. **The recording is a paid run and needs Carson's yes, with the cost shown first.**
- Until then those lines get the general wording.

### Build order

Three pull requests, each from main and merged before the next starts:
1. SOE-RENAME, SOE-MARK, SOE-MAKE, SOE-SCREEN
2. SOE-MOVES, S-FULL, SOE-NAME
3. SOE-FIX, SOE-RETHINK, SOE-BOARD

SOE-CLAUDE follows on its own once the paid run is approved.

### What I checked

- Every example above, by calculation: right lines are true at the answer and wrong lines are false.
- Across 1.4 million made-up wrong lines from adding or subtracting, about 1% had two or more explanations, so the tutor should rarely need to ask. This counts possible lines, not how often real students write them. Substitution wasn't counted.

### Changes to what's already specced

- The "every move needs its row" rule (G-MOVE) now applies only when full working is required.
- The "optional second domain" item (X-DOMAIN2) is delivered by SOE-MARK and SOE-CLAUDE.

### Left out or shortened

- "Combined the letters, not the numbers" and "Only changed the first sign" from the first draft: the first is an existing mistake, and the second was the wrong explanation.
- "Answer fits only one equation" has help but no name.
- "Replaced the wrong letter" and "Ignored the number in front" have no published source, only a reviewer's judgement.

CHANGE 17 Dec 2026: from the review of the first pull request. SOE-MARK reads a copied equation number, `(2) x + y = 5`, as a label, not as times 2, and accepts `(3, 2)` as both values. SOE-MAKE keeps every number standing on its own to 30 or less. SOE-SCREEN lets a line that is too long for 20px, such as `(3x + y) - (x + y) = -22 - (-10)` at 768 wide, shrink (15 to 17px in the lines tried) rather than break it over two rows (Carson).

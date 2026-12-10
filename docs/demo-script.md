# Demo script (R-DEMO): about 75 seconds

Claude wrote this shot list; Carson records it with his own voice. Record on the live Netlify link with `ANTHROPIC_API_KEY` set, so the tutor names the mistake. Without a key the tutor falls back to generic wording.

**Setup (before recording)**
- Window A: the teacher board, `<live link>/teacher?class=8B`, left half of the screen.
- Window B: a student tab, `<live link>/student?class=8B&name=Sam`, right half.
- Let the teacher board run for about a minute, so the simulated class has mistakes on it.
- Question 1 in window B is `4x - 9 = 8x - 5`.

| # | Time | Screen | Do | Say |
|---|---|---|---|---|
| 1 | 0:00–0:08 | A | Hold on the teacher board. | "Maths teachers can't see 25 workings at once. This shows them what the class is getting wrong, live." |
| 2 | 0:08–0:18 | A | Point at the question bars, then at "What the class is getting wrong". | "Each bar is a question. Below, mistakes are grouped by misconception, biggest first, so I know what to reteach." |
| 3 | 0:18–0:24 | B | Click **Start**. | "Now I'm a student." |
| 4 | 0:24–0:34 | B | Type `4x + 8x - 9 = -5`, press Enter, then click **Submit**. | "I move the 8x across and forget to flip its sign." |
| 5 | 0:34–0:40 | B | Hold on the marked working: the line has the orange ✕. | "It finds the first wrong line. It doesn't tell me where; I have to find it." |
| 6 | 0:40–0:48 | B | In the tutor, tap the `+ 8x` term. | "Find it: I tap the term that went wrong." |
| 7 | 0:48–0:56 | B | Pick `- 8x`. The term fades and is replaced. | "Fix it: I pick what it should be. Claude named the misconception, so the hints are about sign flipping, not generic." |
| 8 | 0:56–1:06 | A | Point at Sam under "Go and see" and at the slip in the panel: the line before it, then the wrong line. | "On the teacher side Sam's mistake shows up with the line before it, so I can see what went wrong." |
| 9 | 1:06–1:15 | A | Click **Help** on a stuck simulated student; the log fills in. | "One click sends a stuck student into the tutor for their own mistake. The checker is deterministic; the LLM only names the mistake, for under a dollar a day." |

**After recording**
- Trim to 60–90 s. No music needed.
- If step 7 shows generic wording, the API key is missing or the day's cap is used up: check Netlify's environment variables.

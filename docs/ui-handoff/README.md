# P1 UI handoff: read this first

For the P1 builder. Carson has locked the look of the student screen. This folder is everything you need; no file access to his Mac or the board is required.

## What is locked
The student question screen is a **spiral notebook**: left page = the student's working, right page = the question. Reference implementation: `reference/student-screen.html` (open it; it is interactive, picks an answer and arms Check). Screenshot: `reference/student-screen.png`. Copy its CSS and the coil SVG rather than re-drawing them.

Carson's verdict on the final design: "I LOVE IT."

## What to do
1. Read `ui-ux.md` (the full rules: tokens, type, depth, the notebook recipe, the don'ts, ed-tech constraints).
2. Build P1's student screens from the reference. Keep it a normal React/HTML component with CSS variables for the tokens; the accent is one variable (`--accent`, default `#e8590c`), because Carson has not picked the final accent and will judge it in real screens.
3. Build other screens (teacher view, results, finish) in the same vocabulary: ink borders 2px, hard offset shadows, mono bracket labels, serif content, one tactile touch per screen. "Boxed form" and the notebook are the starting vocabulary, challengeable per screen with a stated reason.

## Hard constraints (from Carson, standing)
- No red or alarm colours on student screens. Rechecks and errors use the accent and neutral ink.
- No escape hatch: no skip, no "I don't know".
- Previous working always stays visible.
- Light theme only. Neutral accent until he picks.
- Never vibe-coded: no pills, gradients, soft shadows, rounded cards, sparkle icons.

## Process
- Reproduce and look at your own work: render it, screenshot it, check at pixel level before showing him. Show proposed on the LEFT and the earlier step or "today" on the RIGHT.
- Replies to him: at most 5 short lines, then a numbered yes/no list.
- Right after he reacts to a design, propose a taste-log entry stating the principle behind his reaction, not the surface feature. He says yes before it is saved.
- If you want to depart from the notebook for a screen, give 3 directions (close to his signals, a stretch, a wildcard that breaks one signal on purpose) and say why.

## Still open (do not decide for him)
Accent colour; exact purple (`#3b1f6e`); phone layout (how the coil and two pages collapse); the wrong-line interaction (physical metaphor or not); post-Check feedback screens; teacher-side metaphor.

## Reference board (for context only)
Style Contrast Board, rounds A to K: https://claude.ai/artifact/EVpqN6DxppNZQcDKARaZFB (final = K3; retired: I2 slide-to-check, I3 tear-off tickets, rectangular and round binder rings).

# Carson's style: UI/UX rules (v1, locked 9 Dec 2026: K3 chosen)

Source: the Style Contrast Board, rounds A to K. Final screen: K3 (https://claude.ai/artifact/EVpqN6DxppNZQcDKARaZFB). Everything below is distilled from what Carson picked and rejected, plus what he said. `[said]` = his words. `[picked]` = inferred from his reactions. Change a rule only when he says so.

---

## 0. The one-line style

**Literal, inventive, printed-form UI. A real physical object, drawn plainly, with one tactile surprise per screen.** 2005 to 2015 craft: iOS 6 skeuomorphism, quirky early-web UI. Hard edges, plain labels, nothing vague.

---

## 1. GLOBAL rules (everything he makes)

### 1.1 Principles
1. **Literal metaphor first.** The screen is a real thing (form, notebook, machine). Name it before designing. [said: "simplistic & literal but inventive"]
2. **One tactile touch per screen** that a user would notice and smile at (the coil spine, the stacked cover). Not five. [picked: H2 beat I2/I3, which stacked decoration]
3. **Inventive in the mechanism, plain in the chrome.** Push the metaphor through how things look and behave, not through extra ornament (screws, glare, label tape all failed). [picked]
4. **Everything is labelled in words.** No icon-only controls. Labels in square brackets or on a border. [picked]
5. **Reference the physical thing, not a "style".** When stuck, find a photo of the real object and copy how it is built (the coil came from a photo of a real spiral notebook). [said: "that's not how rings work"]
6. **Show, don't claim.** Render it and look at it before presenting. Pixel-level review on anything built or changed. [said, standing]

### 1.2 Visual tokens
| Token | Value | Use |
|---|---|---|
| Ground | `#f3f1e8` with dot grid `#cfcbb8`, 1px dot every 16px | page behind everything |
| Ink | `#14161a` | all borders, text, black buttons |
| Surface | `#fff` | panels, option boxes |
| Muted text | `#55523f` (labels), `#6b6a5c` (line numbers) | secondary |
| Disabled | `#9c9a8a`, dashed border | inactive button |
| Accent (one only) | `#e8590c` orange, default | highlight, selected, shadow |
| Accent alternatives | `#1f3a8a` ink blue, `#c9a227` gold, `#0b7a4b` green | exposed as a live "accent" control; final choice to be judged in real screens |
| Cover | `#3b1f6e` deep purple | the "back cover" layer only |
| Rule lines | `#d3dff0`, 1px every 28px | ruled-paper background |

### 1.3 Type
- **UI and labels:** JetBrains Mono. 12px bold, uppercase, `letter-spacing .08em`, wrapped in square brackets or sitting on a border (`[ STEP 2 ]`, `YOUR WORKING`).
- **Content (questions, maths, anything the user reads or writes):** STIX Two Text. Question 21px/1.4; working 30px.
- **Options and buttons:** JetBrains Mono 15px.
- No sans-serif, no Inter. [picked: A and D retired]

### 1.4 Shape and depth
- **Borders:** 2px solid ink on every box. 3px ink rule under the header. 1px ink for a line inside a box.
- **Corners:** square. Only physical round things are round (rings, holes).
- **Shadows:** hard, offset only: `4px 4px 0` ink or accent. Never blurred. Never a gradient.
- **Legends:** panel titles sit ON the top border, on a ground-colour patch (fieldset style), 12px bold.
- **Selected state:** fill with accent, bold text, move up-left 2px, hard ink shadow 4px. It looks like a key that has been pressed or a card pulled out.
- **Primary button:** solid ink, white bold mono, letter-spaced 0.14em, hard accent shadow 4px. Disabled: white, dashed grey border, no shadow.
- **Highlight box:** 2px ink box with a hard accent shadow (used to point at one line).

### 1.5 The "notebook" page (K3 recipe)
- **Spine:** a column of about 34 black coil strokes across the gutter, ~15px pitch, each a slightly curved 4.6px round-capped stroke tilted about -9 degrees, with a punched 5.6px hole at each page edge. Drawn as inline SVG, 80px wide, centred on the gutter. Copy from a real spiral notebook, not a generic "ring".
- **Pages:** white, ruled (1px `#d3dff0` every 28px).
- **Stack:** under each page a second white sheet (offset 3px down-left) then the deep purple cover sheet (offset 9px down-left, 2px ink outline). Both pages stack the same way.
- Never: round "binder rings" floating in the gap, paper-clip-shaped loops, rectangular rings.

### 1.6 Don't (the "vibe-coded" tells)
- Pills, soft rounded cards, gradient fills, glassy blur, soft shadows.
- Purple/blue gradient hero, sparkle icons, emoji as decoration.
- Centred hero blocks with three feature cards.
- Decoration that does nothing (screws, glare, fake texture).
- A second accent colour.

### 1.7 Process (how to design with him)
1. Show the same screen in 3 deliberately different styles; he reacts, rates it ("A-", "C+"), and picks. Do not ask him to describe taste.
2. Take the best one and make 3 variants: one exact copy, two that push one idea further. Repeat until he says "I love it".
3. Compare on a canvas, proposed on the LEFT, today on the RIGHT.
4. Keep previous versions visible. Retire, don't delete.
5. Keep replies to at most 5 short lines plus a numbered yes/no list.

---

## 2. ED-TECH rules (student and teacher screens)

### 2.1 Metaphor
- **Student screens = a notebook.** Left page is the student's own working, right page is the question. Spiral spine, ruled pages, stacked sheets, purple cover.
- Teacher screens: not yet designed. Start from the same global tokens; the metaphor is likely a marked-up worksheet or a gradebook, to be tested. (open)

### 2.2 Student-screen constraints
1. **No red, no alarm colours, no "wrong!" styling.** Errors, misconceptions and rechecks use the accent and neutral ink. [said, standing]
2. **No escape hatch.** No "skip", "I don't know" or exit control on a question. [said, standing]
3. **Previous working stays visible** on the left page while the question is answered. [said, standing]
4. **The line to recheck is boxed, not circled.** 2px ink box with a hard accent shadow; no pencil circle. [said: "prefer a box or underline for neatness"]
   After submit every working line gets that box (equal widths, `=` aligned, no line numbers); the shadow colour is the verdict (green / accent / yellow) with icon-only marks, except STEP / RESULT on follow-through lines and SOLVED on an all-correct last line. The problem line stays unboxed, and the wrong term itself is never marked, so the student has to find it. [said, 10 Dec 2026; SPEC section 2 has the detail]
5. **Check is disabled until an option is picked.** Dashed grey, then solid ink once armed.
6. **Light theme only** for now. [said: "light-only is fine"]
7. **Maths in the serif.** Variables italic, true minus (U+2212), multiplication as x with proper spacing.

### 2.3 Screen anatomy (P1 misconception finder)
```
[ PROBLEM 3 / 8 ]                              [ STEP 2 ]
──────────────────────────────────────────────────────── (3px)
┌ YOUR WORKING ┐ ((coil spine)) ┌ QUESTION ───────────────┐
│ 1  line      │                │ question text           │
│ 2 [boxed]    │                │ [A] option              │
│ LINE 2 IS    │                │ [B] option (selected)   │
│ THE ONE TO   │                │ [C] option              │
│ RECHECK.     │                │ HINT: ...               │
│              │                │ [ CHECK ]               │
└──────────────┘                └─────────────────────────┘
```
Copy style: short, caps for system statements (`LINE 2 IS THE ONE TO RECHECK.`), plain sentence case for the question.

---

## 3. CLIMATE (and other domains)

_Blank on purpose. Develop when he starts that project. Start from section 1, then add domain constraints here._

---

## 4. Open questions
1. **Accent:** orange is the default only because it was first. He wants to judge orange, ink blue, gold and green in real screens, not on a board.
2. **Wrong-line interaction:** should it use a physical metaphor (tab, flag, sticky note)? Test when we build it.
3. **Dark mode:** not needed yet.
4. **Small screens:** how the coil and two-page layout collapse on a phone (likely one page at a time, spine on top).
5. **Purple:** is `#3b1f6e` final? Deeper, lighter or bluer?
6. **Interaction states** still undesigned: after Check, feedback, next problem, a finished set.
7. **Retired experiments to keep in mind:** slide-to-check key and tear-off ticket stubs (I2/I3, "fails" in the form they were built).

---

## 5. Evidence log (what he said and picked)
- "2005-2015 codes, with like simplistic & literal but inventive UI." Reference: his Miro UI/UX taste board (iOS 6 Passbook shredder, Newsstand shelf, quirky early-2000s UI).
- C (technical, mono, 2px borders): liked, "a bit extreme". E (worksheet): liked. Both C+.
- H2 (boxed form): "dope", A-. Became the base.
- I2 and I3 (extra skeuomorphic decoration): "fails".
- Rings: rectangular rings "ugly"; round binder rings "not how rings work"; sent a photo of a real spiral notebook as the reference.
- J2 (dense coil): liked. K3 (ruled pages, stacked sheets, purple cover): "I LOVE IT".

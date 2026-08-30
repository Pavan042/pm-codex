# Handoff: The PM Codex — Lesson Player & Homepage

## Overview

The PM Codex is a library of illustrated product-management lessons. Each lesson is a
fixed sequence of **13 frames** (roughly 7 minutes of reading) built around **one real
product decision**. At frame 9 the reader must make the call before the story reveals
what actually happened. A running **judgment meter** scores how the reader read the
evidence — not whether they agreed with the authors.

This bundle covers two surfaces:

1. **Lesson player** — desktop (16:9) and mobile (9:16). The primary artifact.
2. **Homepage** — the marketing/browse surface the player hangs off (direction `3a`).

## About the design files

The HTML files in this bundle are **design references**, not production code.

They are single-file prototypes written with inline styles on purpose (they stream and
render progressively in the design tool). Do **not** port the markup or the inline
styles directly. The task is to **recreate these designs in the target codebase's
existing environment** — React/Vue/Svelte, SwiftUI, native, whatever is already there —
using its established component patterns, styling solution and state management. If no
codebase exists yet, pick the most appropriate framework and implement there.

Treat the styling as **tokens to extract** (see Design Tokens below and
`tokens.json`), and treat the frame layouts as a **schema** (see
`frame-types.schema.json`) — not as six hand-built pages.

## Fidelity

**High-fidelity.** Colors, typography, spacing, radii and shadows are final and exact.
Recreate pixel-faithfully using the codebase's own primitives.

Two explicit exceptions:

- **Illustrations are placeholders.** Every diagonal-hatch rectangle labelled
  `character`, `scene illustration`, `frame still` etc. is a slot for real artwork.
  See Assets.
- **Copy and numbers are lesson-1 content**, not design. `+5`, `−4`, `1,870`, `2%`,
  "Nobody Turns On Beginner Mode" are data. They come from the lesson record.

---

## Screens / Views

### A. Lesson player — desktop (16:9)

File: `Codex Lesson Player.dc.html`, section `#t1`, option `1a` (six frame types shown
in reading order: 01 opening, 02 scene, 03 evidence, 09 the call, 10 principle,
complete).

**Layout — page shell**

- Page background `--paper` `#fbf7f0`. Content column max width 1240px, horizontal
  padding 40px.
- Lesson header row, 18px top / 16px bottom padding:
  - Left: "← All lessons" pill — 9px/14px padding, radius 999px, 1.5px border
    `--rule` `#ddd3bf`, label 12px/600 Bricolage `--ink`. Then volume/topic in
    11px/500 IBM Plex Mono, uppercase, letter-spacing .14em, `--ink-40` `#a09889`.
  - Right: lesson title 15px/700 Bricolage, letter-spacing −.02em, `--ink`; then a
    duration chip — 7px/12px padding, radius 7px, background `--amber-wash` `#fff0d6`,
    10.5px/600 Mono uppercase ls .1em, `--amber-ink` `#8a6410`.

**Layout — frame row** (this is the repeating unit; every frame type uses it)

Two-column grid: `74px 1fr`, gap 20px, `align-items: start`.

1. **Judgment gutter (74px)** — the meter lives on the paper, *outside* the artwork.
   Rationale: everything inside the 16:9 belongs to the fiction; the meter is the
   reader's own state, and inside the frame it occluded the illustration and had no
   room for a scale.
   - Label "Judgment": 9.5px/600 Mono, uppercase, ls .18em, `--ink-40`.
   - Running total: 32px/800 Bricolage, ls −.04em. Color: `--ink-20` `#c4bcac` when
     unscored, `--ink` when positive-neutral, `--green` `#0b8f6d` on the complete
     frame.
   - Rail: 520px tall container. Track = 9px wide, radius 5px, `--track` `#ece3d2`,
     inset 14px from the left. Fill grows from the bottom in the same 9px width:
     `--amber-strong` `#f0b429` for a gain, `--coral-deep` `#c9552f` for a loss,
     `--green` for the closing gain. A **pending** delta (frame 9, before the reader
     answers) renders as a dashed fill:
     `repeating-linear-gradient(180deg, #0b8f6d 0 6px, transparent 6px 12px)`.
   - Delta chip: sits at the top of the fill, 3px/7px padding, radius 5px, 10px/600
     Mono. Gain chip = `--ink` bg / `--amber` text. Loss chip = `--coral-deep` bg /
     white text. Pending chip = `--green` bg / white text, label suffixed `?`.
   - Scale marks at the track's left: `+30` top, `+15` at 50%, `0` at the bottom —
     9.5px/500 Mono, `--ink-20`.
   - Reason line under the rail: 11px/1.4 Newsreader italic. Color follows the last
     delta's sign (`--ink-40` neutral, `--coral-deep` loss, `--green` gain). Copy
     example: "you read the audience, not the label".

2. **Frame column (1fr)**
   - **Progress ticks**, 12px below-margin: 13 flex children, gap 3px, height 5px,
     radius 3px. Read frames `--coral-deep`; unread `--track-dark` `#e7dfcd`; the
     **decision frame (9) is `--ink`** so the reader can see it coming.
   - **The frame**: 2px solid `--ink` border, radius 14px, `overflow: hidden`,
     `box-shadow: 8px 8px 0 var(--amber)`. Inner stage height **602px** at 1070px wide
     (16:9). Background `--ink` for composed frames, or the placeholder hatch for
     art-led frames.
   - **Control bar**, attached to the frame's bottom edge (not floating — the player
     must read as one object): background `--ink-black` `#0f0d0c`, top border 1px
     `--ink-line` `#2b2520`, 12px/18px padding, three cells:
     - Left: act name — 11px/500 Mono, uppercase, ls .1em, `--ink-50` `#6e675e`
       ("The setup · frames 1–3", "You make the call" in `--amber` on frame 9).
     - Center: `← Back` (10px/18px padding, radius 8px, bg `#1b1815`, 12.5px/500
       Bricolage `--ink-30` `#a29a8e`) and `Advance →` (same metrics, bg `--paper`,
       12.5px/700, `--ink`). Both go to `#4d4741` on `#1b1815` when disabled.
     - Right: aspect toggle — 8px/12px padding, radius 7px, 1px border
       `--ink-line`, 11px/500 Mono, `--ink-50`.
   - Frame counter, bottom-right inside the stage: 5px/11px padding, radius 6px,
     `rgba(255,255,255,.09)`, 11px/500 Mono `#a8a096`, format `09 / 13`.

**Frame-type interiors** (see `frame-types.schema.json` for the data contract)

- **`opening`** — Composed on `--ink`. A floor band occupies the bottom 34%
  (`linear-gradient(180deg,#191613,#221d18)`, 1px top border `--ink-line`) so the
  character is not floating in a void. Character slot: 230×392px, right-inset 96px,
  sitting on the floor line, radius 8px 8px 0 0. Text block vertically centred at
  left 64px, max-width 520px: eyebrow 11px/600 Mono uppercase ls .2em `--amber`;
  title 54px/1.02 800 Bricolage ls −.04em `--paper`, `text-wrap: balance`; standfirst
  17px/1.55 Newsreader italic `#a8a096` at 38ch; primary CTA pill (15px/24px padding,
  radius 999px, `--paper` bg, `--ink` text, 14.5px/700, `box-shadow: 0 4px 0
  var(--coral)`) beside a 12px/500 Mono `--ink-50` hint.
- **`scene`** — Art fills the stage. Two bubble kinds, both with
  `box-shadow: 4px 4px 0 rgba(20,17,15,.5)`:
  - `narration`: bg `--butter` `#f5d76e`, radius 10px, 15px/18px padding,
    16px/1.45 Newsreader **italic**, `#231d0c`, max-width 420px.
  - `dialogue`: bg white, radius 12px, 14px/17px padding, 15px/1.45 Bricolage
    `#1b1b1b`, max-width 300px, with a 14px rotated-45° tail on the speaker side.
  - Bubbles are positioned per frame (authored coordinates), never auto-stacked.
- **`evidence`** — Art plus a **paper** data card (deliberately not another dark box —
  it should read as something handed to the reader): 392px wide, radius 12px, `--paper`
  bg, 2px `--ink` border, `box-shadow: 5px 5px 0 rgba(20,17,15,.55)`. Header bar `--ink`
  bg, 13px/18px padding, title 10.5px/600 Mono uppercase ls .14em `--amber`, right meta
  10px/500 Mono `--ink-50`. Rows: 13px/18px padding, 1px `--divider` `#ece3d2` bottom
  border (last row none), label 14px Bricolage (`500` `--ink-60` `#5d564e`, or `700`
  `--ink` for the row that matters), value 14px/600 Mono — `--ink` neutral,
  `--coral-deep` bad, `--green` good.
- **`decision`** — Stage `--ink`; art keeps a 38% right column at full brightness with
  a left-to-right fade into the ink. The question is a **paper panel**: inset 44px,
  600px wide, radius 14px, `--paper`, 2px `#0a0908` border,
  `box-shadow: 6px 6px 0 rgba(255,201,60,.9)`, 34px/36px padding, flex column.
  Eyebrow 11px/600 Mono uppercase ls .18em `--coral-deep`; question 33px/1.14 800
  Bricolage ls −.03em; options gap 11px, each `min-height: 56px`, radius 11px, white,
  15.5px/600 Bricolage — default 1.5px `--rule` border; **selected** 2px `--ink` border
  + `box-shadow: 3px 3px 0 var(--coral)`. Footer row: 13.5px Newsreader italic
  `--ink-40` hint + "Lock it in" pill (`--ink` bg, `--paper` text, `0 4px 0 --coral`).
  `Advance` is disabled until an option is chosen.
- **`principle`** — Stage splits `1.32fr 1fr`: prose left on `--ink`, art right at full
  brightness (1px `--ink-line` left border). **Never** set prose over a dimmed copy of
  the illustration. Eyebrow `--amber`; heading 40px/1.08 800 ls −.035em `--paper`;
  a 56×4px `--coral` rule; body paragraphs 17px/1.62 Newsreader `#cfc7ba` at 52ch;
  final takeaway pinned to the bottom: 16px/1.5 600 Bricolage `--paper`, 16px/20px
  padding, radius 11px, `rgba(255,201,60,.12)` bg, 4px `--amber` left border.
- **`complete`** — Stage is **paper**, art reduced to a 34% right column. Eyebrow
  `--coral-deep`; title 40px/1.06 800 ls −.038em; score card (white, radius 14px,
  1.5px `--divider` border, 22px/24px padding) pairing a 52px/800 `--green` total with
  a 4-row 12px Mono breakdown; closing line 16.5px Newsreader italic; then the CTA row
  where **the next lesson is the loudest element** (`--ink` pill, `0 4px 0 --coral`),
  followed by "All lessons" (outline) and "Read again" (text).

### B. Lesson player — mobile (9:16)

File: `Codex Lesson Player.dc.html`, section `#t2`, option `2a` (five screens in an
iPhone frame; the `ios-frame.jsx` bezel is a *presentation device for the mock only* —
do not implement it).

Design width 402px, safe areas 62px top / 34px bottom.

Deltas from desktop:

- **No gutter exists**, so the meter collapses: a **5px** rail inset 10px on the
  frame's inside-left edge (`rgba(255,255,255,.1)` track, same fill colors, `z-index`
  above the sheet), and the **running total moves into the top bar** as a pill —
  6px/11px padding, radius 999px, tinted background at 16–18% of the delta color, dot
  + 12px/600 Mono value.
- Top bar: "← All lessons" 12px/500 Mono `--ink-30` left; total pill right.
- Progress ticks compress to 13 × 4px, gap 2px; read `--amber`, unread `--ink-line`,
  decision frame white.
- Frame is inset 12px, radius 12px, 2px `--ink` border,
  `box-shadow: 4px 4px 0 var(--amber)`, and flexes to fill — approximately 9:16.
- **Every text panel becomes a bottom sheet** rather than a side-by-side split:
  - `decision`: sheet occupies from 26% down, radius 14px 14px 0 0, 2px `#0a0908` top
    border, `--paper`. Question 23px/1.16 800; options `min-height: 56px`.
  - `evidence`: the data card anchors to the frame's bottom edge, inset 16px.
  - `complete`: whole frame is paper, art a 34% band at the top.
- **Thumb zone** (12px/16px padding, below the frame): back is icon-only, 52px min
  height, `#1b1815`; the primary is full-width `flex: 1`, 52px min height, radius 12px
  — `--paper`/`--ink` for `Advance →`, `--coral` bg / white text with
  `0 3px 0 #d64f31` for `Lock it in`.
- Type steps down: titles 33px (opening) / 27px (complete); body 14.5px; Mono meta
  9.5–12px. Never below 9.5px, and never a tap target under 48px.

### C. Homepage

File: `Codex Homepage v2.dc.html`, section `#t3`, option **`3a`** — this is the
selected direction and the source of the design language. (Sections `#t2`/`#t1` in that
file are earlier explorations; ignore them.)

Structure, top to bottom:

1. Nav — 20px/44px padding. Logo mark 30px square, radius 9px, `--ink` bg, `--amber`
   glyph 14px/800; wordmark 17px/700 ls −.02em. Right: three 14px/500 links
   `--ink-60`, then a `--coral` pill (12px/20px padding, radius 999px, white 700,
   `box-shadow: 0 3px 0 #d64f31`).
2. **Player first, words second** — the live lesson frame runs full width at the top
   (same frame chrome as the player, 400px stage), so the mechanic is the first thing
   seen rather than the pitch.
3. Headline block below it, grid `1.25fr .75fr`, `align-items: end`: eyebrow chip
   (`--amber-wash` bg, `--amber-ink` text), h1 60px/1.02 800 ls −.038em at 20ch,
   then the standfirst + CTAs in the right column.
4. Stats rule — 4-up grid between two 1px `--divider` rules, 20px vertical padding:
   value 26px/800, label 11.5px/500 Mono uppercase ls .1em `--ink-40`.
5. Shape filter — pill row; active pill `--ink`/white, rest white with 1.5px
   `#e2dbcd` border and a `--ink-30` count.
6. Lesson shelf — 3-column grid, gap 22px. Card: white, radius 16px, 1.5px `#e7e0d2`
   border; 16:9 art top with a number badge (paper, Mono) top-left and a depth badge
   (`rgba(20,17,15,.72)`) top-right; body 18px/20px padding — topic pill (per-topic
   tint pair), title 21px/1.18 700 ls −.02em, the lesson's question in 14.5px
   Newsreader italic, then a dashed-top footer of 12.5px Mono meta with the judgment
   stake in `--green`.
7. Volumes panel — `--ink` block, radius 20px, 3-column list; published volumes get a
   brighter row background and a colored index chip, planned volumes stay muted with an
   em-dash count.
8. Footer — 13px `--ink-40` on paper, 1px top rule.

---

## Interactions & behavior

**Player**

- `Advance →` moves to the next frame; `← Back` to the previous. Disabled at the ends.
  Keyboard: `→`/`Space` advance, `←` back, `Esc` exits to the library.
- On a `decision` frame, `Advance` is **disabled until an option is selected**. Choosing
  an option shows the selected state (2px ink border + coral offset); "Lock it in"
  commits, awards the frame's delta, and unlocks `Advance`. The choice is not revealed
  as right or wrong until the following frames play out.
- The judgment meter animates on frame entry: fill height and the total both transition
  ~420ms `cubic-bezier(.2,.8,.2,1)`; the delta chip fades/rises 8px over ~200ms with a
  ~120ms delay. The pending dashed fill on frame 9 does not animate.
- Progress ticks fill as frames are read; the decision tick stays ink whether read or
  not.
- Aspect toggle switches the stage between 16:9 and 9:16 crops of the same frame — it
  swaps the art crop and the layout variant, it does not letterbox.
- Mobile: tapping the right 60% of the frame advances, the left 40% goes back, in
  addition to the buttons. Horizontal swipe mirrors this. Bottom sheets are static
  panels, not drag-dismissable.
- Progress persists per lesson (frame index + deltas earned + choice made), so a
  half-read lesson resumes where it was left.

**Homepage**

- Shape pills filter the shelf client-side; the active pill inverts to ink.
- Cards link to the lesson player at frame 1, or to the resume point when partly read.
- Hover on a shelf card: 1px lift and border to `--ink-20`. No scale transforms.

**Responsive**

- ≥1240px: desktop layout as specified.
- 1024–1239px: shelf to 2 columns; player gutter narrows to 64px; stage keeps 16:9.
- 768–1023px: gutter collapses to the **inline rail** (mobile treatment) but the stage
  stays 16:9; `principle` keeps its split at `1.1fr 1fr`; `decision` panel goes
  full-bleed inside the stage with 28px insets.
- <768px: the mobile spec (B). `principle` and `complete` become stacked art-over-sheet;
  `decision` becomes the bottom sheet.

## State management

Per reader (persisted server-side if accounts exist, else localStorage):

- `readerScore` — cumulative judgment across lessons (`+31` on the homepage mock).
- `lessonsRead` — count, and per-lesson `{ lessonId, frameIndex, deltas[], choiceId,
  completedAt }`.

Per player session:

- `frameIndex` (0-12), `deltasEarned[]`, `selectedOptionId | null`,
  `locked: boolean`, `aspect: '16:9' | '9:16'`.
- Derived: `runningTotal`, `pendingDelta` (the current frame's `judgmentDelta` when the
  frame is a decision and not yet locked), `lastDeltaSign` (drives the reason line and
  chip colors).

Data fetching: one lesson document per lesson (see `lesson-01.example.json`) plus a
library index for the homepage. Frames are fully authored — no runtime generation.

## Design tokens

Also machine-readable in `tokens.json`.

**Color**

| Token | Hex | Use |
| --- | --- | --- |
| `--paper` | `#fbf7f0` | page + paper panels |
| `--paper-alt` | `#faf5ec` | alternate paper (newsstand variant) |
| `--ink` | `#14110f` | primary ink, frame borders, dark stages |
| `--ink-black` | `#0f0d0c` | control bar |
| `--ink-line` | `#2b2520` | hairlines on ink |
| `--ink-60` | `#5d564e` | body text on paper |
| `--ink-50` | `#6e675e` | muted mono on ink |
| `--ink-40` | `#a09889` | meta on paper |
| `--ink-30` | `#a29a8e` | secondary on ink |
| `--ink-20` | `#c4bcac` | scale marks, disabled numerals |
| `--rule` | `#ddd3bf` | outline buttons |
| `--divider` | `#ece3d2` | row dividers on paper |
| `--track` | `#ece3d2` | meter track |
| `--track-dark` | `#e7dfcd` | unread progress ticks |
| `--coral` | `#ff6b4a` | primary accent, hard shadows |
| `--coral-press` | `#d64f31` | coral button shadow |
| `--coral-deep` | `#c9552f` | eyebrows, losses, read ticks |
| `--amber` | `#ffc93c` | frame offset shadow, eyebrows on ink |
| `--amber-strong` | `#f0b429` | meter gain fill |
| `--butter` | `#f5d76e` | narration bubbles |
| `--amber-wash` | `#fff0d6` | chip backgrounds on paper |
| `--amber-ink` | `#8a6410` | text on `--amber-wash` |
| `--green` | `#0b8f6d` | gains, positive values |
| `--green-bright` | `#4ec9a0` | gains on ink |
| `--violet` | `#7c6cf0` | frame progress bar (player chrome) |
| `--violet-soft` | `#9b93ff` | lesson label on ink |

Topic tints (pill background / text pairs): Identity & Seeing Reality
`#f1ecfd`/`#5340c0`; Why Humans Change & Human Systems & Decision Making
`#e6f3ef`/`#0b6b5f`; Value & Synthesis & Attention `#fff0d6`/`#8a6410`; Trust &
Capstone `#ffe9e3`/`#c04524`; Systems & Jobs & Progress `#e9eefb`/`#33509e`.

**Type**

- Display / UI: **Bricolage Grotesque** — 400, 600, 700, 800. Headings 800 with
  letter-spacing −.03em to −.045em (tighter as size grows); UI labels 600–700.
- Meta / data: **IBM Plex Mono** — 400, 500, 600. Uppercase with letter-spacing
  .1em–.2em for labels; sentence case for figures.
- Narration, questions, editorial asides: **Newsreader** — 400, italic for narration
  and reason lines, roman for principle body copy.
- Scale in use: 60/54/44/40/33/30/27/23/21/17/16.5/15/14.5/13/12.5/11.5/11/10.5/9.5px.
  Never below 9.5px; body copy no smaller than 14.5px.

**Spacing** — 3, 6, 9, 11, 12, 14, 16, 18, 20, 22, 26, 34, 40, 44, 46px (44px is the
canonical page gutter; 40px inside the handoff shell).

**Radius** — 5, 6, 7, 8, 9, 11, 12, 14, 16, 18, 20, 999px.

**Shadows** — hard offsets only, no blur, in this system:
`8px 8px 0 var(--amber)` (desktop frame), `4px 4px 0 var(--amber)` (mobile frame),
`6px 6px 0 rgba(255,201,60,.9)` (decision panel), `5px 5px 0 rgba(20,17,15,.55)`
(data card), `4px 4px 0 rgba(20,17,15,.5)` (bubbles), `3px 3px 0 var(--coral)`
(selected option), `0 4px 0 var(--coral)` / `0 3px 0 #d64f31` (buttons).
The only soft shadow permitted is the shelf-card page-level ambient
`0 3px 14px rgba(0,0,0,.08)`.

## Assets

**None of the artwork is in this bundle.** Every hatched rectangle
(`repeating-linear-gradient(135deg,#1d1f22 0 16px,#181a1d 16px 32px)` and its variants)
is a slot for a real illustration. Required per frame:

- A **16:9** crop and a **9:16** crop of the same scene, plus a focal point (the
  character's head) so intermediate aspects can crop safely.
- Character-only frames (`opening`, `complete`) need a transparent-background cutout so
  the composed stage can place the figure on its own floor band.
- Recommended delivery: WebP/AVIF at 2× the largest rendered size (2140×1204 for 16:9),
  plus a low-res LQIP for frame transitions.
- Illustration style in the reference screenshots: flat vector, muted teal/sage
  interiors, warm neutral light, consistent character across frames.

Fonts: Bricolage Grotesque, IBM Plex Mono, Newsreader — all Google Fonts, currently
loaded via `fonts.googleapis.com`. Self-host in production.

The `ios-frame.jsx` file is a mock-only iPhone bezel. Do not ship it.

## Files

| File | What it is |
| --- | --- |
| `Codex Lesson Player.dc.html` | Player. `#t2`/`2a` = mobile (newest), `#t1`/`1a` = desktop |
| `Codex Homepage v2.dc.html` | Homepage. **`#t3`/`3a` is the chosen direction** |
| `frame-types.schema.json` | The six frame types as a data contract |
| `lesson-01.example.json` | Lesson 1 authored end-to-end against that schema |
| `tokens.json` | Design tokens, machine-readable |
| `ios-frame.jsx` | Mock-only device bezel (not for production) |
| `support.js` | Design-tool runtime so the HTML files open in a browser |

To view: open either `.dc.html` in a browser — `support.js` must sit beside it.

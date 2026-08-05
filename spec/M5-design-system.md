# Milestone 5 — Design System & the Frame Renderer

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first** — it defines the frame kinds, the canonical figures, and what the Judgment meter is. This file is Layer 6: how a frame is drawn, and how everything around it looks.

> **Revision history.** v1 specced a reading-optimised page: capped measure, ~18px serif body, collapsible sections, 1,500–2,500 words of prose. That product no longer exists. A lesson is now a click-through deck of ~16 illustrated frames. Parts 1–3 are rewritten; Part 4 survives and matters more.

## Goal

M3 and M4 spec *what* every screen shows and *what data* it reads. This milestone specs *how it looks and behaves* — one palette, one type scale, one spacing grid, one set of interaction rules — and then specs the single most important component in the product: **the frame renderer**, which composites a photograph, cast cutouts, speech bubbles, a narration box, a meter and a full-screen card into one screen, sixteen times per lesson.

*Why this matters if you're new to this:* deciding look-and-feel once, here, is what stops the dashboard feeling like a different product from the lesson. But there is a second reason now. A frame is not a page with a picture on it — it is a **composite**. A photograph, two transparent cutouts and a speech bubble all have to land in the right places, on a phone and on a widescreen monitor, without a bubble covering a face. That is a specification problem, not a styling problem, and it is most of this file.

---

## Part 1 · Visual Language

### R1.1 — Colour palette

Calm, not aggressive-gamified — per the brief's own direction ("no dopamine traps"). The palette structure is unchanged from v1; what changed is that it now has to work as **chrome around and on top of photographs**, which is a harder job than chrome on a white page.

| Role | Rule |
|---|---|
| Neutral base | 2–3 grays / off-whites carrying most of the UI. On the story stage this is a near-black *stage* colour, so a desaturated photograph reads as the brightest thing on screen |
| One accent | Sparingly — primary buttons, active states, links, the progress bar, card rules. Not a rainbow of category colours |
| Muted success | Soft green for "completed" states. Not a celebratory flash |
| Red | **Genuine error states only** (R3.3.8), with the one narrow exception in R1.2 |
| Narration yellow | A single warm ink used *only* for the narration box. It is a story surface, not UI chrome, and never appears outside the stage |

**Contrast over photography is the new constraint.** Any text that sits on top of a scene must meet WCAG AA against the *darkest and lightest* pixel it can land on, not against an average. Three mechanisms, in order of preference:

1. Put the text on an opaque surface — bubbles are solid white with a hard ink border, the narration box is solid yellow with the same border. This is why bubbles are opaque rather than translucent.
2. Dim the scene behind it — cards use a full-stage dimmer (R3.3.2).
3. Never rely on a scrim gradient alone; scenes vary too much.

Reference values from `prototype/lesson-story.html` (dark theme), for calibration rather than as literal tokens:

```
stage #0C0F14   chrome #1C242E   edge #2A3543
text  #E8EEF5   dim    #8494A5
accent #8B7BF0 / deep #5B47D6
narration #F5E27A on ink #221E08
success #35C48A   warn #E8A93B   error #E4585B
```

### R1.2 — The meter's colour ramp is the one sanctioned exception

The Judgment meter runs red → amber → green as the protagonist's judgment falls and recovers. That red is **narrative colour inside the stage**, not an error signal, and it is the only place red appears outside a genuine error. Keep the two visually distinct: the meter's red is a saturated gradient fill on a 15px column; an error's red is text and a single control. They never appear on the same screen.

### R1.3 — Typography

Typography here is **short strings at a glance**, not long-form reading. Four jobs, and none of them is a 2,000-word body:

| Job | Characteristics |
|---|---|
| Bubble text | ≤ 140 chars (ARCHITECTURE). Medium weight, ~1.4 line-height, fluid size, dark ink on white. Must survive being read in two seconds |
| Narration | ≤ 200 chars. Italic, same fluid size, dark ink on yellow — visually distinct from speech so the learner never confuses the narrator with a character |
| Card copy | The only place with real paragraphs — principle bodies, quiz options, framework rows. Comfortable but still short |
| UI chrome | Counter, kicker, eyebrow, pills, meter label. Small, uppercase, wide letter-spacing, monospace or tight sans |

Three families, at most:

- **Display serif** — lesson titles, card headings. This is where the product's voice lives
- **UI sans** — bubbles, narration, everything interactive
- **Mono** — counters, kickers, eyebrows, labels. Its job is to look like apparatus, so it should never be mistaken for content

**Fluid sizing, not fixed.** Bubble and narration text scale with the viewport (`clamp()`), because they sit inside an image whose size varies enormously. A 16px bubble that is correct on a phone is a postage stamp on a 27-inch display. Keep the type *scale* restrained — 4–5 steps — but let each step be fluid.

### R1.4 — Spacing & layout grid

- One spacing scale (4px base unit, multiples for every margin and pad)
- **Aspect-ratio-constrained, not measure-constrained.** The lesson stage fills the viewport; the composition is governed by the scene's 16:9 frame and the safe areas in R3.3.6. There is no capped reading width on the stage
- Capped measure still applies where there is genuine prose: card bodies, journal entries, settings. Those are the exception now, not the rule
- Mobile-first: every layout designed for a single narrow column / portrait stage first, then widened

### R1.5 — Light + dark mode

Both first-class, defined together, contrast checked in both from the start. System preference by default, manual override in Profile/Settings (M4 R4.1).

The story stage complicates this, so state it plainly:

| Surface | Light theme | Dark theme |
|---|---|---|
| Stage (behind the photograph) | Stays dark. A letterboxed photograph reads better against near-black in both themes, and switching it would change the art direction, not just the chrome | Dark |
| Bubbles, narration, cards | Unchanged in both themes. These are **story ink** — a speech bubble is white with a black border the way a speech bubble has always been | Unchanged |
| Chrome outside the stage | Follows the theme | Follows the theme |
| Dashboard, journal, cards, graph, settings | Follows the theme fully | Follows the theme fully |

The rule underneath: **the stage is a stage.** Everything in the lesson deck is theatre and does not invert. Everything around it is an app and does.

### R1.6 — Compositing rules for scenes and cast

This is new, and it is the requirement that decides whether frames look built or look thrown together. It is the design-system half of [M7](M7-image-pipeline.md) R1.3 and R2.4 — those specify how the assets are *made*; this specifies how the renderer is allowed to *place* them.

| Rule | Why |
|---|---|
| **Scenes are desaturated and darkened** before they enter the library (M7 R1.3). The renderer applies no further filter — treatment is baked, so it is reviewable | A per-frame CSS filter would look different on every photograph |
| **Cutouts are never recoloured, rotated, or flipped** by the renderer | A mirrored character parts their hair on the wrong side, and that is exactly the kind of continuity break the cast exists to avoid |
| **Cutouts anchor to the stage floor** — `bottom: 0`, transform-origin bottom centre | Figures standing at different heights read as floating |
| **Cutouts are trimmed to the figure** before upload (`tools/png_trim.py`), never left on the generation canvas | Measured on the real roster: cutouts arrive as 1408×768 canvases with the figure in ~94% transparent pixels. CSS positions the *canvas*, so `left`/`mid`/`right` silently do nothing and every figure renders near centre. Trimming is what makes the four positions mean anything |
| **Cast is scaled by HEIGHT, never by width** — one shared scale factor applied to each cutout's natural height, not a common target height | Measured: Sam's `happy` is 380px wide (arms raised) and his `neutral` 233px. Sizing by width shrinks `happy` by 39%, so a character **grows and shrinks as their arms move**. And scaling every cutout to the *same* height is the opposite error — it flattens the tall/short differences the roster is built on (sam 633px, priya 602px). Scale by a shared factor and both problems disappear |
| **Feet land a fixed margin above the cutout's bottom edge**, uniform across the whole library | Measured before trimming: feet sat at 697 / 700 / 711 / 715px across the four characters. Two characters in one frame stood on floors 18px apart |
| **Eyeline sits at a fixed fraction of cutout height** | `left` and `right` must appear to look at each other |
| **A drop shadow under each figure**, subtle and identical for all | The cheapest possible cue that a cutout is standing *in* the scene rather than pasted on it |
| **Cast layer is `pointer-events: none`** | Nothing in the cast is interactive; it must never eat a click meant for advancing the frame |

Four positions only — `left`, `mid`, `right`, `corner` — matching `frame_cast.position` in `db/01-schema.sql`. No two cast members may share one (enforced upstream by [M2](M2-generation-engine.md) R4.1), so the renderer can treat position as a slot and never has to resolve a collision.

---

## Part 2 · Interaction Principles

### R2.1 — What "fun" means here (without gamification traps)

The brief is explicit: "subtle progress indicators, not dopamine traps." Unchanged:

- Small, satisfying micro-interactions at genuine milestones — a card slide, a soft checkmark on completion, the flip on a revision card. Reward *finishing something*, never *using the app more*
- Progress bars and streaks are informational. No red "don't break your streak!" pressure, no forced notifications
- **No points, badges, leaderboards, or artificial urgency anywhere in MVP.** This rule stands, unamended

#### The Judgment meter does not violate this, and here is why

The meter is a running gauge with a number on it, which looks exactly like the thing R2.1 forbids. It is not, and the distinction is the one [ARCHITECTURE](ARCHITECTURE.md) makes: **the meter tracks the protagonist's judgment inside the story, not the learner's score.**

Four properties keep it on the right side of the line, and all four are enforceable:

| Property | Consequence |
|---|---|
| It reads from `lesson_frames.meter`, which is **authored content**, identical for every learner | It cannot be a score, because it does not depend on anything the learner did |
| It **never persists to a learner profile** | There is nothing to accumulate, chase, or lose |
| It **never ranks or compares** | There is no second person in the frame of reference |
| It **resets with the lesson and never appears outside it** | It has no existence on the dashboard, in the journal, or anywhere else |

It is a narrative device, the same way a film's score is a narrative device. Label it accordingly — "Judgment", not "Score" — and never phrase its movement as something the learner did. The meter falls because Maya shipped the wrong thing.

If a future change would make the meter depend on learner input, that change turns it into a score and R2.1 forbids it. That is the test.

### R2.2 — What "intuitive" means here

- **One primary action per frame.** On a `panel`, it is advance. On a `quiz`, it is answer — and advance is *blocked* until an option is chosen, which is the only place in the deck where forward motion is gated. On the last frame it is finish the lesson. Never two competing calls to action on one frame
- **One frame-advance affordance set, everywhere it applies.** Replacing v1's collapsible-section rule, which lost its use site when the lesson stopped being a scrolling page:

| Input | Behaviour |
|---|---|
| Click / tap anywhere on the stage | Advance |
| `→` and `Space` | Advance |
| `←` | Back |
| Swipe left / right | Advance / back |
| The `‹` `›` buttons in the HUD | Advance / back, and are the **visible, focusable, screen-reader-reachable** version of all of the above |

  Two sub-rules that are easy to get wrong: back is always available and never destructive (a quiz already answered stays answered when you return to it), and a multi-step frame consumes advance *internally* before it moves on — a `framework` steps one rung per advance, and only then leaves the frame.

- **One loading pattern, one empty pattern, one error pattern**, identical on every screen that has them. A learner should never have to relearn what waiting looks like

### R2.3 — Motion

Restrained, and always optional:

| Rule |
|---|
| Duration 200–400ms **for interface motion** — anything the learner caused and is waiting on (a card arriving, a scene cross-fading, a control responding). Slower than 400ms is felt as lag on the sixteenth repetition |
| **The Judgment meter is the single exception**, at ~550ms (R3.3.2). It is not interface feedback; it is the story turning, and it is the only element carrying meaning *across* frames. At interface speed it reads as a jump rather than a movement, which defeats the point of having it. This exception is deliberate and exhaustive — nothing else may claim it |
| Ease out, not bounce. One easing curve for entrances, one for the meter |
| Motion is only ever **enter** — things arrive, nothing leaves. Exit animation doubles the perceived cost of every advance |
| `@media (prefers-reduced-motion: reduce)` disables every animation and transition wholesale. Not "reduces" — disables. The prototype does this in three lines and the result is still entirely usable |

---

## Part 3 · Screen-by-Screen Treatment

Each screen has its *functional* spec in M3 or M4. This section adds the visual and interaction layer. R3.3 is the substantial one.

### R3.1 — Onboarding (functional spec: M3 R1.1–R1.3)
- One question per screen, not a long form — keeps a first-time user's effort low
- Progress dots at the top (5, matching the 5 questions) so the learner knows how much is left
- Mobile-first, large tap targets for answer choices

### R3.2 — Dashboard (functional spec: M3 R2.1–R2.2)
- Single-column, mobile-first: current position card, then progress bar, then "Next lesson" as the single largest and most prominent element (the primary action, per R2.2)
- Streak and revision-due count as small, quiet secondary elements — never competing with "Next lesson"
- No Judgment meter here, ever (R2.1)

---

### R3.3 — The lesson page: the frame renderer

Functional spec: M3 R3.1–R3.3. Frame vocabulary: [ARCHITECTURE](ARCHITECTURE.md). Data contract: [M2](M2-generation-engine.md) R3.1. Assets: [M7](M7-image-pipeline.md). Working reference implementation: **`prototype/lesson-story.html`**.

A lesson is 12–20 frames, ~16 typical, 4–6 minutes. One frame is one screen. The renderer reads published rows — `lesson_frames`, `frame_cast`, `scenes`, `cast_poses` — and no model runs.

#### R3.3.1 — The stage

```
┌─────────────────────────────────────────────────┐
│  [pill]                                         │ ← chrome, top-left
│                                                 │
│  ┃  ┌── narration ──────────┐                   │ ← narration, top-left of stage
│  ┃  └───────────────────────┘                   │
│  ┃                        ┌── bubble ──┐        │
│  ┃                        └──────┬─────┘        │
│  ┃      [cast:left]        [cast:right]         │ ← cast layer, floor-anchored
│  ┃                                              │
│  meter                          [‹][›]  4 / 16  │ ← HUD, bottom-right
├─────────────────────────────────────────────────┤
│████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ │ ← progress bar
└─────────────────────────────────────────────────┘
      the whole thing is one photograph deep
```

| Property | Value |
|---|---|
| Fills the viewport | `100vh`, `overflow: hidden`. The stage does not scroll — scrolling is what the old lesson page did |
| Layer order, back to front | scene → cast → device mock → bubbles → narration → dimmer → card → meter → HUD |
| Chrome sits **inside** the stage | Overlaid, low-contrast, out of the composition's centre. It should be findable and ignorable |
| Progress bar | A 3px rule at the very bottom, outside the stage, accent-coloured, width = `(ordinal / total)` |

#### R3.3.2 — Shared components

Every frame kind is assembled from these. Specify each once; reuse everywhere.

**Scene layer.** The frame's photograph from `scenes.storage_path`, `object-fit: cover`, positioned by the scene's stored focal point (R3.3.6). No renderer-side filter (R1.6). When `scene_id` is null or the asset is missing, a flat treated background from the palette (M7 R5.4).

**Cast layer.** Absolutely positioned cutouts from `cast_poses.storage_path`, one per `frame_cast` row, placed by `position` per R1.6. Entrance: a short rise-and-settle (`translateY(14px) scale(.97)` → rest, ~340ms). `alt` comes from the pose's stored alt text (M7 R5.3); on a frame where the same information is already in a bubble, the cutout is `aria-hidden` to avoid double-announcing.

**Speech bubble.** Solid white, dark ink, a hard 2px ink border, generous radius, a tail pointing at its speaker.

| Variant | Treatment |
|---|---|
| `speech` | Triangular tail, `tail-left` or `tail-right` depending on the speaker's position |
| `thought` | Larger radius, and the tail becomes two diminishing circles instead of a triangle |

Max width `min(330px, 42vw)`, rising to `62vw` on narrow screens. Multiple bubbles on one frame stack vertically with a fixed offset, in reading order, each tailed toward its own speaker.

**A bubble's vertical position is derived from its speaker's rendered height, not from a stage coordinate.** Park it just clear of that cutout's head — a fixed `top` percentage puts the tail in empty space, and it lands differently for every pose and every character.

The separation rules are more particular than "stack with a fixed offset", and all four were established by building `prototype/composite-test.html` and getting them wrong first:

| Rule | Why |
|---|---|
| **Separate by lifting, never by lowering** | Pushing the second bubble *down* to create reading order lands it on its own speaker's face. Lift the first one instead |
| **Lifting must clamp to the stage** | An unclamped lift pushes the bubble off the top edge, which is worse than the overlap it was solving |
| **Measure, don't offset** | A fixed offset cannot know how tall a bubble is. Text that wraps to four lines on a phone collides where two lines did not. Measure the neighbour's actual top edge |
| **When there is no vertical room, separate horizontally** | Push the bubbles outward, and move each tail the same distance *inward* so it stays over its own speaker's head. Bubbles that shift without their tails point at the wrong character |

Reading order then comes out of geometry rather than a rule: the left speaker's bubble is the one that gets lifted, so it always sits higher regardless of which character is taller. Without this, a tall character replying to a short one reads as having spoken first. **A bubble is always anchored to a speaker who is on screen** — a bubble whose `speaker` is not in `frame_cast` is a data error, caught upstream, not a rendering fallback.

**Narration box.** Solid narration yellow, dark ink, same 2px border, italic. Top-left of the stage by default, max `min(420px, 48vw)`. One per frame. It is the narrator, not a character, so it never has a tail and never sits in the cast band.

**Judgment meter.** A vertical column down the left edge, ~15px wide, ~84% of stage height, with a small uppercase "Judgment" label above it. Fill height maps `meter` from the −20…20 range onto 0–100%. Fill colour: red below −5, amber −5…5, green above. A small tick badge rides the top of the fill showing the signed value; at exactly 0 the badge is suppressed, because "0" reads as a score in a way that "the fill is at the midpoint" does not. Fill height and colour transition together over ~550ms so the movement between frames is legible as a *turn in the story*. Hidden entirely on `title` frames. Narrower and unlabelled below ~46rem. See R2.1 for what it must never become.

**Progress bar + counter.** The bar is the ambient signal; the counter (`4 / 16`, tabular numerals, in the HUD beside the arrows) is the precise one. Both are informational only.

**Card.** The full-screen treatment shared by `principle`, `framework` and `quiz`:

| Element | Treatment |
|---|---|
| Dimmer | A ~72% opaque wash over the entire stage, fading in over ~300ms. The scene stays visible underneath — the learner has not left the story, the story has paused |
| Card surface | Solid white (in both themes — it is story ink, R1.5), a thick accent rule down the left edge, a heavy soft shadow |
| Position | Right-hand side on wide screens (`min(400px, 42vw)`), inset from both edges and full-width on narrow |
| Entrance | Slides in from the right, ~400ms, ease-out |
| Eyebrow | Mono, uppercase, wide-tracked, accent-coloured — "Codex Principle", "Codex Framework", "Your call" |
| Heading | Display serif, balanced wrapping |
| Body | Card copy per R1.3, with a quiet cited-source line above the bottom edge where the payload carries one |

The meter and HUD stay **above** the dimmer. Progress is chrome; it does not pause with the story.

#### R3.3.3 — One component per frame kind

The set is closed. An unknown `kind` is a validation failure upstream ([M2](M2-generation-engine.md) R4.1, [M8](M8-security.md) R3.2) and the renderer has **no fallback component** — if an unknown kind somehow reaches it, it fails loudly in development and skips the frame in production rather than inventing a layout.

| Kind | Component | Composition | Advance |
|---|---|---|---|
| `title` | `<TitleFrame>` | Scene, no meter. Kicker (mono) → title (display serif, fluid to ~3.6rem, one emphasised word permitted) → meta line (duration, difficulty) behind a left accent rule. Protagonist cutout beside the copy on wide screens, hidden below ~46rem | Advance |
| `panel` | `<PanelFrame>` | The workhorse. Scene + 1–4 cast + 0–n bubbles + optional narration + meter | Advance |
| `device` | `<DeviceFrame>` | Scene + **one** cast member in `corner` + a device mock centred on the stage. The mock's chrome is CSS; **its content is rendered from `payload`, never baked into the image** (M7 R3.3). One bubble, tailed toward the corner figure | Advance |
| `principle` | `<PrincipleCard>` | Scene dims, card slides in. Eyebrow, heading, 1–3 body paragraphs, citation | Advance |
| `framework` | `<FrameworkCard>` | Card with an intro, then rows/rungs revealed **one per advance**. Unlit rows stay visible at ~22% opacity so the shape of the whole framework is legible from the first row. An outro paragraph appears once the last row is lit | Steps internally, then advances |
| `quiz` | `<QuizCard>` | Card with a question and 2–4 options as full-width buttons, each with a mono key letter. On selection: the chosen option is marked, the correct one is marked in success green, all options disable, and per-option feedback appears beneath a left accent rule. **Advance is blocked until an option is chosen** | Blocked, then advances |
| `lookahead` | `<LookaheadFrame>` | Reuses `<TitleFrame>`'s layout with a "Next lesson" kicker and a completion meta line. This is deliberate rhyming: the deck opens and closes on the same shape | Finishes the lesson |

A wrong answer is never scolded. Feedback explains *why the thinking lands where it does* — the prototype's "That's the request restated. You haven't moved yet" is the register. There is no retry, no score, and the answer persists (Layer 3) so returning to the frame shows what was chosen.

#### R3.3.4 — Frame transitions

Sixteen transitions per lesson. Anything showy becomes tiresome by the fifth.

| Element | Transition |
|---|---|
| Scene | Cross-fade only, ~250ms — and **no transition at all** when consecutive frames share a `scene_id`, which is common. A photograph that flickers between two identical states looks like a bug |
| Cast | Rise-and-settle on enter, ~340ms, all figures on the frame together (no stagger — it reads as a queue) |
| Bubbles | Same easing, ~300ms, ~100ms behind the cast so the speaker exists before they speak. Multiple bubbles do not stagger further; the vertical offset already carries reading order |
| Narration | Same as bubbles, no delay |
| Cards | Dimmer fades ~300ms; card slides from the right ~400ms |
| Meter | Fill height and colour transition ~550ms — deliberately the slowest thing on screen, because it is the only element that carries meaning *across* frames |
| Backwards | Identical, not reversed. Reverse animation on back-navigation costs implementation and buys nothing |
| Reduced motion | Every one of the above disabled outright (R2.3). Frames simply replace each other |

Do not animate the whole stage as a slide or a page-turn. The composite is the content; moving all of it at once is the one effect that makes sixteen frames feel long.

#### R3.3.5 — Loading, resume and error states

The lesson page no longer waits on a model — content is published (ARCHITECTURE, *Two flows*). The states change accordingly:

| State | Treatment |
|---|---|
| Loading | A calm skeleton of the stage — a dim plate, a bubble-shaped block, the meter column. Never a spinner with "generating your lesson…", which is now not even true |
| Resume | `user_progress.last_frame_ordinal` returns the learner to where they stopped, with a quiet "resuming at 7 / 16" that fades. Never silently, never from the top |
| Missing artwork | Not an error. See R3.3.7 |
| Error | Reserved for a genuine failure to load the lesson at all: a plain honest sentence and one Retry button. No blame, no apology paragraph |
| Completion | On the final frame, one primary action to finish. The completion write and the two revision cards are M3/M4's business; visually it is a soft checkmark, not a fanfare (R2.1) |

#### R3.3.6 — The responsive crop problem

One 16:9 photograph has to work on a 9:19.5 phone held upright and on a 21:9 monitor. This is the hardest layout problem in the product and it cannot be solved by `object-fit: cover` alone.

**Focal point.** Every scene stores a focal point (a normalised x/y) alongside its portrait safe crop (M7 R1.3). The renderer sets `object-position` from it, so cropping eats the edges of the photograph rather than its subject. A scene with no stored focal point defaults to centre and is flagged in the CMS asset-health view, not left to chance.

**Safe areas.** The stage is divided once, and every component is assigned to a band:

| Band | Occupies | Holds |
|---|---|---|
| Meter gutter | Left ~40px (~28px narrow) | Meter only. Nothing else may enter it |
| Narration band | Top ~5–22% | The narration box |
| Bubble band | ~35–70% of stage height | All bubbles |
| Cast band | Bottom ~55%, floor-anchored | Cutouts |
| HUD band | Bottom-right ~120×48px | Counter and arrows |
| Card zone | Right half on wide; full width inset on narrow | Cards, above the dimmer |

**Bubbles must never cover a face.** The mechanism is structural rather than clever: the bubble band's lower edge sits above the head-height of a floor-anchored cutout at its clamped scale, so a bubble can only ever overlap a figure's *lower body*, never the head. Because both the cutout ramp (R1.6) and the band are fixed, this holds at every viewport size without per-frame measurement. Two supporting rules:

- A bubble is horizontally inset from its speaker's edge (~14%), so the tail points at the shoulder, not the ear
- At most three bubbles per frame. A fourth would push the stack into the cast band, and a frame needing four bubbles is a shot-list problem, not a layout problem

**Per-breakpoint behaviour:**

| Breakpoint | Adaptation |
|---|---|
| Wide desktop (> 80rem) | Scene letterboxes rather than cropping past its safe area. The stage's own dark background is the letterbox, and that is a legitimate look, not a failure |
| Standard desktop / tablet landscape | 16:9 fills naturally. The reference case |
| Tablet portrait / phone landscape | Crop to the focal point; cast scale drops to its clamp floor |
| Phone portrait | The portrait safe crop is used. Meter narrows and loses its label; `left` moves in to 3%; bubbles widen to 62vw; the title frame drops its cutout and becomes type-only; cards go full-width, inset both edges |

Everything in that last row exists in the prototype's single `max-width: 46rem` block. Two breakpoints are enough; resist adding a third.

#### R3.3.7 — Image loading and graceful degradation

~16 photographs plus cutouts per lesson, from a private bucket over signed URLs ([M8](M8-security.md) R5.5). Loading strategy is a design requirement because a frame that appears late is a frame the learner watched appear.

| Rule | Detail |
|---|---|
| Preload the next frame | On render of frame *n*, fetch the scene and cutouts for *n+1*. One frame of lookahead, not the whole deck — a learner who quits at frame 3 should not have paid for 16 photographs |
| Also hold the previous | Back-navigation must be instant. Cache *n−1* rather than re-fetching |
| Placeholder | A flat plate in the scene's dominant tone, cross-fading to the photograph when it arrives. **No spinner, no shimmer, no layout shift** — the stage is already the right size, so nothing moves. A shimmer on a full-bleed photograph is far more jarring than a still plate |
| Decode before swap | Await `img.decode()` so the fade begins on a ready image rather than mid-paint |
| Sign URLs per lesson load | Not per frame — sixteen sequential signing round-trips is sixteen stalls |
| Expired URL | Silent re-sign, retry once, then degrade (M7 R5.4) |

**A frame must read without its artwork.** This is the load-bearing rule of the subsection. The meaning of a frame lives in its bubbles, narration and payload — all of which are text the app draws. So:

| Missing | Renders as |
|---|---|
| Scene | Flat treated background from the palette. Bubbles, narration, cast, meter all unchanged |
| One cutout | The figure is absent; its bubble stays, with the tail resolving to that position's anchor point |
| All cutouts | A text-only frame — narration and bubbles on a flat plate. Diminished, still coherent, still advances |
| Device mock image | The CSS chrome alone, with `payload` content inside it. Since the content was never in the image (M7 R3.3), nothing is lost but the surround |

None of these ever shows a broken-image icon, an alt-text box, or an error to the learner. All of them are logged for the CMS asset-health view (R3.8).

#### R3.3.8 — Accessibility

The frame renderer is the one screen where a careless implementation becomes unusable rather than merely awkward.

| Requirement |
|---|
| The stage is a labelled region; each frame announces as an article with its ordinal and total on change (`aria-live="polite"`) |
| Bubbles and narration are **real text in the DOM**, in reading order, never baked into an image (M7 R3.3). This is what makes the deck screen-reader-readable at all |
| Scene and cutout `alt` come from stored alt text (M7 R5.3); decorative repeats are `aria-hidden` |
| The `‹` `›` buttons are the canonical, focusable, labelled controls. Keyboard, swipe and stage-click are conveniences layered on top, never the only route |
| Visible focus ring on every control, meeting contrast against both the chrome and a photograph |
| The meter is `role="img"` with a text label ("Judgment: −15 of 20"). It is not a `progressbar` — it does not measure progress |
| Quiz options are real `<button>`s with keyboard selection and an announced result. Feedback is in an `aria-live` region |
| Tap targets ≥ 44×44px, including the HUD arrows |
| Every animation gated on `prefers-reduced-motion` (R2.3) |

---

### R3.4 — Revision cards (functional spec: M4 R1.1–R1.3)
- Card flip is the core interaction — a smooth, physical flip. One of the few places "fun" is a literal interaction, and it is satisfying without being manipulative
- Difficulty buttons (Again / Hard / Good / Easy) shown only after the flip, clearly differentiated by a muted gradient from Again to Easy rather than four identical buttons

### R3.5 — Journal (functional spec: M4 R2.1–R2.2)
- Simple chronological list; entry type as a small quiet tag, not a loud colour-coded badge
- Search bar always visible at the top, never hidden behind an icon toggle

### R3.6 — Knowledge graph (functional spec: M4 R3.1–R3.2)
- Simple node-link diagram, muted node colours reusing the R1.1 palette — no new colour scheme for one screen
- Pan/zoom on desktop and mobile; this is the densest screen in the app

### R3.7 — Profile / Settings (functional spec: M4 R4.1)
- Plain list of editable preferences, grouped simply (learning preferences, appearance/theme). Nothing more elaborate than a standard settings page is needed

### R3.8 — CMS / admin surface (functional spec: [M9](M9-cms.md))

> If M9 is not yet written, this subsection is the standing instruction until it is.

The CMS is where premises are approved, frames are reviewed and edited, images are generated and regenerated, and lessons are published. It has exactly one user — an admin — who will spend hours in it.

**It is deliberately a different product from the learner app, and should look like one.**

| Principle | Consequence |
|---|---|
| Utilitarian and information-dense | Tables, not cards. Small type, tight rows, many things visible at once. The learner app's generous spacing is wrong here |
| Same tokens, opposite settings | Reuse the palette, type scale and spacing scale — at their smallest steps. This keeps one system while producing a visibly different surface, and it is why a separate admin design system is not needed |
| No polish that costs a click | No animation beyond instant state feedback. No progressive disclosure. Nothing collapsed by default that a reviewer needs |
| Show the data, not a rendering of it | A frame in review shows its JSON payload alongside its rendered preview — the prototype's "Script" toggle is the seed of this |
| The renderer is embedded, not reimplemented | Frame preview in the CMS uses the *same* components as R3.3, at reduced size. Two renderers would drift, and a preview that lies is worse than no preview |
| Status is colour-coded, and this is the one place that is allowed | `draft` / `approved` / `rejected` / `superseded` need to be scannable down a column. Use the muted palette; the R1.1 red-for-errors rule still holds — `rejected` is not an error |
| Asset health is a first-class view | Missing scenes, missing cutouts, missing alt text, missing focal points, expired signed URLs (R3.3.6, R3.3.7). The learner never sees these; the admin must |

---

## Part 4 · Design-to-Build Handoff

### R4.1 — The prototype is the current reference implementation

**`prototype/lesson-story.html` is the visual source of truth for Part 3's frame renderer.** It is a single self-contained file that runs the full sixteen-frame deck: the meter, the bubbles and their tails, the narration box, the cards, the framework's row-by-row reveal, the quiz, the transitions, the keyboard and swipe handling, and the one mobile breakpoint. Where this document and the prototype disagree about a value, read the prototype and fix this document.

**What in it is real, and what is a stand-in** — this distinction matters, because mistaking one for the other is how a prototype becomes a wrong product:

| In the prototype | Status |
|---|---|
| The composition model — layer order, four cast positions, band layout | **Real.** This is the specification |
| Meter, bubbles, narration, cards, HUD, progress bar, transitions, breakpoint | **Real.** Port these |
| The `SCRIPT` array | **Real in shape.** It mirrors [M2](M2-generation-engine.md) R3.1's output contract and `lesson_frames`. In production it comes from the database |
| The SVG cast | **Stand-in.** Placeholder geometry so the composition model is visible. Production uses illustrated transparent-PNG cutouts from [M7](M7-image-pipeline.md) Part 2 |
| The CSS-gradient scenes | **Stand-in.** Production uses treated 16:9 photographs from M7 Part 1. The `scene: … · photo plate` label exists precisely to mark them as fake |
| Light theme | **Absent.** The prototype is dark-only. R1.5 is unbuilt and needs designing before implementation |
| Loading, preload, degradation | **Absent.** R3.3.7 has no prototype behind it and is the largest untested area in this file |

Because the stand-ins are exactly the two things nobody has seen yet — real cutouts and real photographs — the first production frame should be assembled and reviewed *before* the renderer is built out. A composite that works with flat SVG shapes may not work with photographic cutouts on a photographic background.

### R4.2 — Generate mockups for the screens that have none

R3.1, R3.2, R3.4–R3.7 and R3.8 have no prototype. Generate mockups or component code from this file plus M3/M4/M9's functional specs — using a design tool or Claude's artifact tooling — and treat *that* output as the visual source of truth during implementation, rather than having each screen interpreted independently from prose.

### R4.3 — What art direction cannot be judged from prose

The following must be **seen** before they are locked, and no amount of written specification substitutes:

| Decision | Why prose cannot settle it |
|---|---|
| Cutout style against photographic scenes | Flat illustration on a photograph either works or looks pasted on. There is no way to know from a description |
| Scene treatment depth | How far to desaturate and darken is a judgment made by looking at a cutout standing in front of it |
| Bubble weight | A 2px ink border reads as comic-book on some art and as clumsy on other art |
| Meter presence | Whether a 15px column down the left edge reads as narrative apparatus or as a score bar is a *visual* question, even though R2.1 settles it conceptually |
| Card dimmer opacity | 72% is the prototype's number and was reached by eye |

Book a review of one fully-illustrated frame — real photograph, real cutouts, real bubbles — as an explicit gate before the renderer is built.

---

## What Milestone 5 produces

| Output | Mechanism | Used next by |
|---|---|---|
| Visual language | Palette, fluid type scale, spacing grid, both themes, compositing rules (R1.1–R1.6) | Every screen, and every frame |
| Interaction principles | "Fun without gamification" incl. the meter resolution; frame-advance affordances; motion budget (R2.1–R2.3) | Governs every interactive element |
| **The frame renderer** | One component per frame kind + shared bubble / narration / cast / meter / card components, transitions, responsive crop, image loading, degradation, a11y (R3.3.1–R3.3.8) | The lesson page — Layer 6 of ARCHITECTURE |
| Per-screen visual spec | Onboarding, dashboard, revision cards, journal, graph, settings (R3.1–R3.2, R3.4–R3.7) | Whoever builds the frontend |
| CMS visual direction | Utilitarian, dense, deliberately distinct; embeds the renderer rather than reimplementing it (R3.8) | [M9](M9-cms.md) |
| Handoff | The prototype as reference implementation, its stand-ins named, mockups for the rest, an art-direction review gate (R4.1–R4.3) | Implementation |

## Decisions (locked)

| Decision | Value |
|---|---|
| Palette approach | Small neutral base + one sparing accent + muted success + narration yellow; **red only for genuine errors**, plus the meter's narrative ramp (R1.2) |
| Contrast over photography | Opaque surfaces or a full-stage dimmer. Never a scrim gradient alone |
| Typography | Short strings at a glance — bubble / narration / card copy / chrome. Display serif + UI sans + mono, 4–5 fluid steps |
| Layout | **Aspect-ratio-constrained**, viewport-filling, non-scrolling stage. Capped measure only for genuine prose (cards, journal, settings) |
| Theme | Both first-class, defined together. **The stage does not invert** — story ink is the same in both themes; app chrome follows the theme |
| Scene treatment | Baked in at asset time (M7 R1.3). The renderer applies no filter |
| Cast compositing | Floor-anchored, one scale ramp, fixed eyeline, never recoloured / rotated / mirrored, `pointer-events: none` |
| Cast positions | `left · mid · right · corner` — four, matching `frame_cast.position` |
| Gamification | None. No points, badges, leaderboards or urgency |
| The Judgment meter | **Authored, per-story, never persisted, never ranked, never outside the lesson.** Narrative device, not a score — and that is the test any future change must pass |
| Frame advance | Click / tap · `→` / `Space` · swipe · HUD arrows. Back always available and non-destructive |
| Advance gating | Only `quiz` blocks. `framework` steps internally before advancing |
| Frame kinds | One component each; the set is closed and **there is no fallback component** |
| Card treatment | Dims the stage ~72%, slides in from the right, accent rule on the left edge |
| Motion | 200–400ms for interface motion, ease-out, enter-only, no whole-stage slide. The meter is the one sanctioned exception at ~550ms (R2.3, R3.3.2). **`prefers-reduced-motion` disables it entirely** |
| Scene transition | Cross-fade, and **skipped when consecutive frames share a scene** |
| Responsive crop | Stored focal point + portrait safe crop + fixed safe-area bands. Bubbles structurally cannot cover a face |
| Breakpoints | Two. One `~46rem` mobile block, letterboxing above ~80rem |
| Image loading | Preload *n+1*, hold *n−1*, flat tonal placeholder, `decode()` before swap, sign URLs once per lesson |
| Missing artwork | **Never an error.** The frame still reads from its text; logged to CMS asset health |
| Accessibility | Bubbles and narration are real DOM text; arrows are the canonical control; meter is `role="img"`, never `progressbar` |
| CMS surface | Utilitarian and dense, same tokens at their smallest steps, **embeds the renderer rather than reimplementing it** |
| Design-to-build | `prototype/lesson-story.html` is the reference implementation; its SVG cast and gradient scenes are explicit stand-ins |
| Art-direction gate | One fully-illustrated frame reviewed before the renderer is built out |

## How it connects

```
ARCHITECTURE   frame kinds · canonical figures · the meter's meaning
M7             scenes (treated 16:9 + portrait crop) · cast poses (PNG cutouts) · alt text
M2             the frame contract — kind · scene · cast · bubbles · narration · meter · payload
db/01-schema   lesson_frames · frame_cast · scenes · cast_poses
      ↓
┌──────────────────────────────────────────────────────────┐
│  M5 · LAYER 6                                            │
│                                                          │
│  P1  visual language — palette over photography,         │
│      glanceable type, both themes, compositing rules     │
│  P2  interaction — advance affordances, motion budget,   │
│      and the meter reconciled with "no gamification"     │
│  P3  THE FRAME RENDERER                                  │
│        scene → cast → bubbles → narration → dimmer →     │
│        card → meter → HUD                                │
│        7 kind components · transitions · responsive      │
│        crop · preload · degradation · a11y               │
│      + onboarding · dashboard · cards · journal ·        │
│        graph · settings · CMS                            │
│  P4  handoff — prototype/lesson-story.html is the        │
│      reference; SVG cast + gradient scenes are           │
│      stand-ins; art direction reviewed on one real frame │
└──────────────────────────────────────────────────────────┘
      ↓                    ↓                    ↓
M3 core loop          M4 supporting         M9 CMS
lesson page uses      cards · journal ·     embeds the SAME
the renderer;         graph · settings      renderer for frame
resume from           take their look       preview, at reduced
last_frame_ordinal    from P1/P2            size — never a second one

M8 gates all of it: no SVG assets, signed URLs, typed rendering,
   unknown frame kinds rejected before they ever reach the renderer.
```

M5 is what turns "intuitive, fun to learn" into something a builder can execute — and, now, what turns an ordered array of rows in Postgres into sixteen screens that read as one story.

---

*This specification is AI-generated and must be reviewed and approved before business or regulatory use.*

# Scene Generation — Backgrounds

Working prompts for the scene library. The sibling of [`cast-prompts.md`](cast-prompts.md);
see [M7](../spec/M7-image-pipeline.md) for the pipeline this feeds.

**Replaces `assets/scene-sourcing.md`.** Scenes were originally going to be stock photographs
from Unsplash/Pexels. They are now generated, in the cast's register, lazily. The old file's
rejection criteria and safe-area check survive here as prompt clauses and review checks — that
was the genuinely valuable part of it, and the conversion is one-to-one.

## Status — nothing generated yet

| | |
|---|---|
| Scene **index** | 30 keys, closed, seeded in `db/03-seed-scenes.sql` |
| Scene **images** | 0. Lesson 1 needs 5 |
| Anchor | `office-desk-cluster` — not yet generated |

---

## The three ideas this rests on

**1 · Generation is lazy and key-bound.** A scene image is generated only when an authored
lesson references a key that has no image yet, and every generated image binds to a key that
already exists in the seeded 30. Generation never invents a key. So the closed index survives
verbatim, `tools/validate_lesson.py` needs no change, and M2's ~600-token scene index is
untouched.

`storage_path IS NULL` is therefore a **normal steady state**, not a backlog. M7 R5.4 already
says a missing scene degrades to a flat background and never breaks a frame; lazy generation is
that rule used deliberately rather than as an accident.

**2 · The scene must be drawn weaker than the cast.** This is the one that is easy to get
backwards. The cast is a clean uniform 3px dark outline. A background drawn at that same weight
puts everything on one plane and the figures read as stickers on a poster. The scene's line has
to be thinner, softer and lower in contrast than the cast's, and its palette muted.

**3 · Treatment is prompted, not applied.** M7 R1.3's desaturate / darken / lower-contrast step
existed only because photographs arrive at full saturation. There are no photographs. A
generated scene is *born* treated, which is fortunate, because there is no Pillow in this
project and no way to run that step in Python anyway.

---

## The locked style prefix

> **The code is now the source of truth for what is actually sent.**
> `web/src/lib/images/prompt.ts` holds this block as a constant, because M7 R3.1 requires the
> prefix to live in code. It is reproduced there word for word, split at the paragraph boundary:
> the three paragraphs below are `SCENE_STYLE_PREFIX` and the prohibitions paragraph is
> `SCENE_CONSTRAINTS`, which assembly places *after* the subject. **Edit both or neither** —
> and read the table underneath before editing either, because that is the part the code cannot
> carry.

**This block is identical in every single generation. Never edit it per-scene.** It is what
makes thirty rooms look like one world — and, more importantly, like the world the cast lives
in. Same discipline as the cast prefix, different job.

```
Flat vector background illustration of an interior space, empty of people.
Simple flat colour fill, no gradients, no photographic texture, no rendered
lighting. Thin, soft, low-contrast outlines — noticeably lighter and finer
than a foreground character's outline would be. Muted, desaturated palette,
slightly darkened overall, as though the whole image sits one step back from
the viewer. Restrained editorial illustration: shapes and planes, not detail.

Straight-on eye-level view, camera at the eye height of a standing adult.
The horizon line sits about two-fifths of the way down from the top of the
frame. No tilt, no high angle, no low angle, no wide-angle distortion, no
converging verticals. Gentle one-point perspective with the vanishing point
off centre. 16:9 landscape.

The lower third of the frame is continuous, unobstructed floor running the
full width — an uninterrupted walkable surface with nothing standing on it
and nothing in front of it. Keep three vertical bands quiet and low in
contrast: the left band, the centre band, and the right band, from the
middle of the frame down to the bottom edge. Quiet means plain wall, plain
floor, or an even distant surface — no bright window, no lamp, no monitor,
no tall object, no strong edge, no light source. Put every piece of visual
interest either in the upper quarter of the frame or in the two narrow gaps
between those bands. Keep the subject inside the central vertical column so
a tall centre crop of this image still reads as the same room.

No people, no figures, no faces, no human silhouettes, no reflections of
people. No text, letters, numerals, handwriting, signage, labels, logos,
brand marks, book spines, keyboard legends, or screen content of any kind —
every board, screen, page, poster, box, and sign is a blank, empty surface
of flat colour. No hard directional light, no cast shadows, no lens flare,
no bokeh, no photographic depth of field. Avoid large areas of deep teal,
rust orange, or light blue.
```

**Why each rule is there** — worth understanding before anyone "improves" it:

| Rule | If you break it |
|---|---|
| Thinner, softer outline than the cast | Scene and figures sit on one plane; the composite reads as a collage |
| Muted, pre-darkened palette | Reinstates the R1.3 post-process that cannot be run here |
| Eye-level, horizon at ~40% | See the geometry below. A 3/4 or high camera makes a bottom-anchored cutout look pasted on |
| Lower third = continuous floor | The cast's feet land on the bottom edge. Anything there ends up underneath a figure |
| Three quiet vertical bands | These *are* the `left` / `mid` / `right` cast positions |
| Interest in the upper quarter or the gaps | Gives the model somewhere legal to be interesting. A prompt of pure prohibitions produces an empty box |
| Subject inside the central column | Stands in for the portrait safe crop, which cannot be exported yet |
| No people | A drawn person beside a cutout reads as a mistake. The surviving half of the old R1.1 |
| No text, every surface blank | M7 R3.3 — and the `whiteboard` failure mode below |
| Named colour exclusions | Teal, rust-orange and light blue are Maya's jumper, Priya's shirt and Sam's shirt. See the warning on plausible collisions |

### The camera geometry is derived, not guessed

`prototype/lesson-renderer.html` sets `REF_H = 645` and `FIG_PCT = 66`, and cutouts are
bottom-anchored to the stage floor. So on a 16:9 stage a standing figure occupies the bottom
~66% of frame height: **feet at 100%, head top at ~34%, eye level at roughly 38–40% down.**

That is where the two-fifths horizon comes from, and why the bottom third must be clear. If the
scene's horizon and the cast's eyeline disagree, every figure looks like it is floating in front
of the room rather than standing in it. Numbers in the prefix, not adjectives, for this reason.

---

## Deriving a subject prompt from the seed

`db/03-seed-scenes.sql` is already an art-direction document — its header states that every
`description` records where the quiet background is. Derivation is mechanical, and writing the
mapping down is what lets the remaining 25 keys be derived later without re-deciding anything.

| Source | Becomes |
|---|---|
| `title` | The opening noun phrase — the room, and the shot |
| `description`, contents sentence | The object list, expanded into nameable things |
| `description`, narrative sentence ("The room where a decision gets made") | **Discarded.** That is direction for M2's casting, not for the illustrator |
| `description`, quiet clause ("Quiet at left and mid") | A keep-clear instruction naming those exact bands, layered on top of the prefix's generic version |
| `tags[0]` setting | Room family and materials |
| `tags[1]` occupancy | **Not how many people to draw — zero, always.** It sets how wide the clear floor must be: `solo` = centre column, `pair` = two bands, `group` = all three |
| `tags[2]` register | Furniture formality and tidiness |
| `tags[3]` light | Palette temperature and the light-source clause |

---

## How to generate — anchor, layout sheet, finals

The cast's problem was *identity*: the same person twice. The scene's problem is only
*register*. No scene has to be the same room as another scene — except where the index says it
is, which is the wrinkle in step 2.

### Step 1 — the anchor

**`office-desk-cluster` is the style anchor.** It carries 6 of lesson 1's 16 frames, it is the
most-used key in the lesson, and its vocabulary — floor, wall, desks, chairs, screens, daylight
— is reused by more than half the index.

Generate it alone, full frame, and regenerate until it is right. **This single image is the
reference for every scene that follows**, so it is worth ten attempts. Exactly the same reasoning
as Step 1 of the cast method.

### Step 2 — layout sheets, for sibling keys only

Four groups in the index are meant to be *the same place seen twice*:

| Group | Keys |
|---|---|
| The office floor | `office-openplan` · `office-desk-cluster` · `office-empty-evening` |
| The meeting room | `meeting-room` · `meeting-room-empty` · `meeting-room-glass` |
| The home desk | `home-desk` · `home-desk-night` |
| The call setup | `call` · `call-headset-night` |

For these, a scene is as identity-bound as a character, and the mood-sheet logic applies: draw
them together so the model has to hold one room across all of them.

**But the sheet cannot be the final asset.** Seven cutouts fit in one 1408×768 sheet because a
cutout is a tall narrow figure. Three 16:9 rooms in one sheet gives each room ~469×256, and a
scene's whole job is filling a 16:9 stage. So the sheet is a **plan**, generated on the free
tier, never uploaded:

> Draft one image, three panels side by side, same room in three conditions. Confirm the floor,
> the wall colours and the furniture layout are one place. Then throw it away.

### Step 3 — finals, one call each

Full-frame 16:9, one generation per key, with:

1. The approved `office-desk-cluster` anchor — **always**.
2. The group layout sheet, if the key has siblings.
3. 1–2 approved cast cutouts (`maya/neutral`, `sam/neutral`), with this instruction:

> These figures will be placed into this scene. Match their palette and their world, but draw
> the background with a lighter, finer outline than theirs. Draw no people.

Item 3 is the trick worth taking from this file. It binds the scene's palette and line weight to
the actual artwork it has to sit under, rather than to a verbal description of it. The risk is
obvious — the model draws the people anyway — which is why *no people* appears in both the prefix
and every subject block.

**Restate the prefix and the room description verbatim every time.** Never "same style as the
anchor". `cast-prompts.md` cost a full regeneration round learning that words like "from the
reference" are not instructions, they are hopes. That rule did not become less true for rooms.

---

## The worklist

Ten groups, three keys each, in seed order. A row is filled in when that key has been generated
— **the empty rows are the queue.** Only keys an authored lesson actually references get
generated; the rest stay empty, possibly forever, and that is the design.

Record the model and seed on each filled row so a scene can be reproduced or nudged later.

### Lesson 1 needs five

| Key | Frames in L1 | Status |
|---|---|---|
| `office-desk-cluster` | 6 | **Anchor — generate first, alone** |
| `meeting-room` | 4 | Pending anchor |
| `office-openplan` | 2 | Pending anchor · sibling of the anchor |
| `office-empty-evening` | 1 | Pending anchor · sibling of the anchor |
| `whiteboard` | 1 | Pending anchor · **hard case, see below** |

### 1 · `office-desk-cluster` — ANCHOR

Seed row: *"Closer in on a small cluster of desks — the pod a squad actually sits in. Suits a
quick side-conversation between two people. Quiet at left and mid."* · `office·pair·informal·day`

```
[LOCKED STYLE PREFIX — verbatim, unedited]

A small cluster of three or four office desks pushed together into one pod,
seen from a short distance. Plain desk surfaces, a few closed slim monitors
turned away from the viewer with blank dark screens, simple task chairs, a
low cabinet against the far wall. Soft neutral daylight from a window high
on the left, outside the frame. Warm-grey walls, pale grey-green flooring,
light wood desk tops. Relaxed and lived-in rather than formal — a mug, a
plant, a folded jacket over a chair back, all small and low.

Keep the left third and the centre third completely clear and quiet from the
middle of the frame to the bottom edge: unbroken floor below, plain wall
above, nothing standing in either band. The desk pod sits to the right of
centre and its far edge stays above the horizon line. The floor runs
uninterrupted across the full width of the lower third.

Draw no people of any kind. Every screen, board and surface is blank.
```

| Model | Seed | Generated | Approved |
|---|---|---|---|
| — | — | — | — |

### 19 · `whiteboard` — the hard case

Seed row: *"A blank board, nothing written. The natural setting for a `framework` frame, and it
must stay blank."* · `office·pair·neutral·day`

Two things make this the difficult one. The model's prior for "whiteboard" is *whiteboard with
writing on it* — this is the scene equivalent of the checkerboard trap, where the thing you are
trying to exclude is the thing the word means. And `whiteboard-wall` (key 20) deliberately wants
sticky notes at unreadable distance, so the two keys must not converge.

```
[LOCKED STYLE PREFIX — verbatim, unedited]

A small meeting corner with one large wall-mounted board, wiped completely
clean. The board is a single unbroken rectangle of flat off-white with a
thin pale grey frame and a narrow empty tray along its bottom edge. Nothing
is on the board and nothing is on the tray. Plain warm-grey wall around it,
pale grey-green flooring, soft even daylight. One simple chair at the far
right edge of the frame, low and small.

The board occupies the upper half of the frame and is centred slightly left.
Its lower edge sits above the horizon line. The lower third of the frame is
plain, empty floor across the full width. Keep the left, centre and right
bands quiet from the middle of the frame to the bottom edge.

The board surface is absolutely blank. No writing, no handwriting, no marker
strokes, no letters, no numbers, no diagrams, no arrows, no boxes, no grids,
no lines, no sticky notes, no magnets, no smudges, no ghosting or half-erased
ink, no pens, no erasers. It is an empty flat rectangle of colour and nothing
else.

Draw no people of any kind.
```

| Model | Seed | Generated | Approved |
|---|---|---|---|
| — | — | — | — |

Note the escalation. The prefix already says every board is blank; the subject **enumerates
every plausible artefact anyway.** That is not redundancy — enumerating the specific thing you
fear is the technique that caught the bindi. `meeting-room`, `call-multi`, `conference-stage`
and the whole retail group need the same treatment when their turn comes. The other keys do not.

### All five of lesson 1's keys are now authored — in code

`SCENE_SUBJECTS` in `web/src/lib/images/prompt.ts` carries the subject block for each of the
five, and `/cms/scenes/{key}` shows it in an editable textarea. The two written out above are
verbatim; `office-openplan`, `office-empty-evening` and `meeting-room` were derived afterwards
with the mapping table, sharing the anchor's material vocabulary because the index says they are
the same floor and the same building.

**`meeting-room` is the awkward one and deserves attention on review.** A meeting room's own
furniture wants to sit exactly where the cast stands, so the whole table is pushed beyond the
horizon line. That satisfies the continuous-floor rule; whether it still reads as a meeting room
is a judgment call, and the honest fallback is to accept a table edge low in the frame at `mid`
and cast that key with two figures rather than three.

### Remaining keys

Not derived. `deriveSubject()` in that same file produces a first draft from the seed row using
the mapping table above — first sentence as the object list, the quiet clause layered on, the
narrative sentence discarded — and marks it `[DRAFT — ...]`. **Generation refuses while that
marker is present**, so the derived text is a starting point to edit, never something that can be
sent by accident.

*Groups 1–10 as seeded: open-plan office · meeting room · one-to-one · home desk · coffee shop ·
conference stage · whiteboard · video call · factory/warehouse · retail.*

---

## ⚠️ Name the plausible collision, don't ban it generally

The cast run learned this with a bindi: a general "no unrequested props" did not stop it,
because a bindi is a *plausible* thing for the character to have. Only naming it worked.

The scene equivalent is **colour**. A deep-teal accent wall makes Maya vanish into it. A
rust-orange chair swallows Priya. A light-blue partition erases Sam. None of these are strange
choices for an office — they are exactly what an illustrator would reach for, which is precisely
why a general "avoid clashing colours" will not catch them and the prefix names all three.

If a fifth character is ever added, add their dominant garment colour to that line.

## ⚠️ Text is the highest-frequency failure

Offices are made of screens, boards, labels and signage, so a background generator will reach
for text constantly. M7 R3.3 makes any of it fatal: image models render text badly, and text in
an image is untranslatable, unsearchable and silent to a screen reader.

A bare ban is weak, because the model still knows what a whiteboard has on it. **Pair the ban
with a positive replacement** — *every board, screen and sign is a blank, empty surface of flat
colour* — so there is something to draw instead of nothing. Same structure as the cast prefix's
transparency clause: positive instruction plus explicit negative.

Check at 100% **and** at thumbnail size. Pseudo-letters frequently only resolve at full size,
and a scene is approved at the size it renders.

---

## Verification

### Is a generated scene better than the gradient?

This experiment is already built and costs one image. The renderer probes
`assets/scenes/{key}.{webp|jpg|jpeg|png}` per key and silently keeps its CSS gradient when the
probe fails.

1. Save the approved anchor to `assets/scenes/office-desk-cluster.png`.
2. Open `prototype/lesson-renderer.html` and walk lesson 1. **Six frames now show a real scene
   and ten still show gradients, inside the same lesson.** That is a genuine side-by-side, not a
   memory test.
3. Rename the file away, reload, walk it again.

No code change, no build step. This is what answers open question 1 in `STATE.md`, and it is why
nothing else gets generated until it has been answered in writing.

### Is a scene acceptable?

| Check | How |
|---|---|
| No text | Eyeball at 100% **and** at thumbnail |
| No people | Eyeball |
| Camera match | Composite Maya + Sam in `prototype/composite-test.html` and look for lean, float, or a horizon that disagrees with the eyeline |
| Safe areas | Load it in `composite-test.html`, run the `maya-sam` and `tall-short` presets, confirm no figure lands on a bright window, a lamp or a strong edge |
| Portrait survives | Toggle the 9:16 crop; the room must still read as the same room |
| 16:9 and size | Read the PNG header. ≳1408 wide, roughly 16:9 |

**Download as PNG.** The same rule as the cutouts, for a different reason — a screenshot
re-encodes and a JPEG round-trip puts ringing on exactly the flat colour fields this style is
made of.

### The test that actually matters

Every generated scene side by side at thumbnail size, and one honest question:

> **Does a stranger see one world, or a set of unrelated rooms?**

Then composite an approved cutout onto three different scenes and check the figure looks equally
at home in all three. That was the closing test in `scene-sourcing.md` and it survives the
switch to generation completely intact.

---

## Things that will go wrong

| Symptom | Fix |
|---|---|
| Perspective drifts to a slightly-high 3/4 view | The model's default interior. Restate the horizon clause, attach the anchor, reject on sight — a bottom-anchored cutout on a 3/4 floor always looks pasted |
| Scene competes with the cast; composite looks flat | The line weight is too heavy. Push *thinner, softer, lower contrast than a foreground character's outline* harder |
| Pseudo-text on a screen or board | Enumerate the specific artefacts for that key, as `whiteboard` does |
| A bright window lands where a figure stands | The quiet-bands clause was ignored. Name the band explicitly in the subject |
| Sibling keys look like different buildings | Generate a layout sheet for the group first |
| A strong vertical sits exactly at `mid` | Centred vanishing point. The prefix says off centre; restate it |
| Aspect drifts off 16:9 | `background-size: cover` crops silently, so this is invisible until something important is missing. Check the header |
| Saturation still too high | The prefix is not muted enough. The treatment sliders in `composite-test.html` are a **diagnostic for the prompt**, not a pipeline step — whatever you have to dial in there is what the prefix should have done |

---

## Provenance

`scenes.attribution` was specified to hold a stock licence credit. There are no stock images, so
it records generated provenance instead. Uniform format, because code will read it:

```
Generated | nano-banana-pro | seed=<seed> | rev=<asset_revisions.id> | YYYY-MM-DD
```

No migration — the column is `text` and every row is NULL. Two comments describing it as a
licence credit are now wrong: `db/01-schema.sql` on the column, and the `asset_revisions` block
in `spec/M7-image-pipeline.md`.

## Where these land

Staged locally at `assets/scenes/{key}.png`, which is what the renderer probes — mirroring
`assets/cutouts/`. On upload they go to the private `assets` bucket at
`scenes/{scene_key}/{uuid}.png`, served by signed URL (M8 R5.5), with the path recorded in
`scenes.storage_path`.

**Back them up.** Generated scenes are irreplaceable in the same way the 28 cutouts are —
regenerating means redoing the prompt work *and* the review. They belong alongside the cutouts
in the OneDrive backup, per `STATE.md`.

---

*This document is AI-generated and must be reviewed and approved before business or regulatory
use. Third-party model pricing and terms must be verified at source before any spend.*

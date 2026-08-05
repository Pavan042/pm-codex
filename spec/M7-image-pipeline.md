# Milestone 7 — Visual Assets: Cast & Scenes

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first** — it defines frame kinds, arc types, and the canonical figures. This file covers only how the pictures get made.

> **This milestone comes first in build order**, right after M1. Not because it is the most interesting, but because [M6](M6-curriculum-authoring.md) cannot cast a premise and [M2](M2-generation-engine.md) cannot write a shot list against a cast and scene library that does not exist. A premise naming a protagonist who has no artwork is a premise that cannot be rendered.

## Goal

Build the two shared asset libraries every lesson draws on — roughly **30 scene photographs** and a **cast of ~4 characters × 7 moods** — plus the pipeline that generates, reviews, regenerates and versions them. These assets are produced once and reused across thousands of frames; that reuse is the entire economic model.

*Why this matters if you're new to this:* a lesson is an illustrated story, so something has to draw it. There are two very different problems hiding in that sentence. **Backgrounds are easy** — free stock photography sites have thousands of usable office and meeting-room shots, and one photograph can sit behind fifty different frames. **Characters are hard.** You need the same person, recognisably the same, in six different moods, appearing in Lesson 4 and again in Lesson 400. AI image tools are very good at making *a* person and quite bad at making *the same* person twice. That problem — character consistency — is the real work of this milestone, and this file is honest about the fact that it is not fully solved by any single tool.

---

## Part 1 · Scene library

Background photographs. One scene sits behind many frames in many lessons — that is the point of it being a library rather than a per-lesson asset.

### R1.1 — Source: free, commercially licensed stock

Unsplash and Pexels. Both permit commercial use without attribution, but **licence terms are per-image and can change** — verify each image at the point of download and record what you found in `scenes.attribution`, even where credit is not legally required. A library assembled without a paper trail is a library you cannot defend later.

| Rule |
|---|
| Verify licence per image at download time; do not assume the site-wide licence covers every upload |
| Store the source URL, photographer, and licence name in `scenes.attribution` |
| Prefer images with no recognisable faces — the cast is drawn on top, and a photographed face competing with a cutout reads as a mistake |
| Avoid images containing legible text, signage, or brand marks (same reasoning as R3.3) |

### R1.2 — Target coverage: ~30 scenes

Enough for a PM curriculum, small enough to hold in a prompt (see [M2](M2-generation-engine.md) R1.2, where the whole index ships as ~600 tokens).

| Scene group | Example keys | Why the curriculum needs it |
|---|---|---|
| Open-plan office | `office-openplan`, `office-desk-cluster` | The default working backdrop |
| Meeting room | `meeting-room`, `meeting-room-empty` | Stakeholder scenes, decision scenes |
| One-to-one | `one-to-one`, `corridor-chat` | Manager conversations, difficult feedback |
| Home desk | `home-desk`, `home-desk-night` | Solo thinking, late-night realisations |
| Coffee shop | `coffee-shop`, `coffee-shop-window` | Informal, off-the-record conversations |
| Conference stage | `conference-stage`, `conference-audience` | Launches, keynotes, public commitments |
| Whiteboard | `whiteboard`, `whiteboard-wall` | Framework and workshop frames |
| Video call | `call`, `call-multi` | Remote and distributed-team scenes |
| Factory / warehouse | `warehouse`, `factory-floor` | Operations, supply chain, `historical` arcs |
| Retail | `retail-store`, `retail-checkout` | Customer-facing observation lessons |

Add a scene only when three real premises want it. The constraint is the feature: a small index is what stops the model inventing "a rooftop bar in Lisbon at dusk".

### R1.3 — Consistent treatment

Every scene passes through the same processing step before it enters the library. A library of thirty photographs that were each shot differently looks like thirty photographs; a library that shares one treatment looks like one world.

| Step | Value |
|---|---|
| Desaturate | Toward a muted, unified palette — cast cutouts must read as the subject |
| Darken / lower contrast | Slight vignette or exposure pull so foreground figures separate cleanly |
| Format | `webp`, quality tuned for CDN egress, no SVG (M8 R5.5 rejects it) |
| Native ratio | **16:9**, with a stored **portrait safe crop** so the same scene works on a phone |
| Safe area | Left, mid, right and corner cast positions must all land on quiet background, not on a face or a lamp |

### R1.4 — Storage

Private bucket, signed URLs, per [M8](M8-security.md) R5.5. Scenes are not secret, but the bucket policy is uniform across all image assets so there is one rule to get right rather than two. Path scheme carries no user-controlled segment: `scenes/{scene_key}/{uuid}.webp`.

---

## Part 2 · The cast

**This is the genuinely hard problem, and it is worth stating plainly rather than burying in a table: no tool currently solves character consistency reliably.** Everything below is a mitigation strategy, not a solution.

### R2.1 — What a character needs

A **pose sheet**: one image per mood, seven moods, all unmistakably the same person.

| Mood | Story function |
|---|---|
| `neutral` | Establishing, listening, default state |
| `happy` | Agreement, a win, the resolution beat |
| `think` | The turn — the frame where the protagonist reconsiders |
| `worried` | Cost is becoming visible; the meter is falling |
| `shock` | The consequence lands |
| `proud` | Recovery, the end of a `failure_recovery` arc |
| `frustrated` | Blocked — a stakeholder who won't move, a decision relitigated |

These seven are fixed by the `cast_poses.mood` check constraint in `db/01-schema.sql`. Adding an eighth is a migration plus a re-shoot of every existing character, so resist it the same way the frame vocabulary resists new kinds.

`sad` was generated during the cast test and deliberately dropped — it rarely fits a workplace curriculum and `worried` covers most of its uses. `frustrated` was added in `db/migrations/001-add-frustrated-mood.sql`, which is what "a migration plus a re-shoot" looks like in practice: cheap while the roster is one character, and the reason to settle the mood set before the other three are drawn.

### R2.2 — Two viable routes, both honestly

| | Route A · AI generation with reference locking | Route B · Commissioned illustration |
|---|---|---|
| How | Gemini image models with a locked reference set. **Nano Banana Pro accepts up to 14 reference images** for guided generation; **Nano Banana 2 has a free tier around 500 requests/day** for drafting. | Hire one illustrator to draw a fixed pose sheet per character in a defined style. |
| Consistency | Good-to-variable. Drift is the failure mode — the same character reads slightly younger, or the jacket changes colour. | Reliable. It is the same hand drawing the same character. |
| Cost | Near zero to draft; ~$0.134/image on Pro for finals | Real money, quoted per character |
| Lead time | Minutes | Days to weeks, plus revision rounds |
| Extending later | Instant — a new mood is one more generation | Requires going back to the illustrator |
| Mitigation | **Reference locking** (Part 3) — every approved image feeds back into the reference set | None needed |

**Recommendation: start with Route A.** It costs almost nothing to try, and the feedback loop in Part 4 makes consistency improve rather than decay as the library grows. If drift is still visible after ~28 cutouts have been through review, Route B is the fallback and the money is well spent — a cast that does not hold together undermines the serialised feel that is the reason for having a cast at all.

### R2.3 — Starting roster

**4 characters × 7 moods = 28 cutouts.** A protagonist plus three supporting.

| Slot | Purpose | Example |
|---|---|---|
| Protagonist | Carries most lessons; the reader's proxy | `maya` — Product Manager, 3 yrs |
| Supporting · peer | Sales, design, or a fellow PM — the one who brings the request | `sam` |
| Supporting · engineer | The reality check | `dev` |
| Supporting · senior | Manager, exec, or customer — the one who applies pressure | `priya` |

`cast_members.is_recurring` distinguishes the standing roster from one-off characters added later for a specific `historical` or `two_paths` lesson. Grow the roster toward the ~10 characters [M2](M2-generation-engine.md) R1.2 budgets for, but only once the first four are consistent.

### R2.4 — Technical requirements for a cutout

| Requirement | Value |
|---|---|
| Format | Transparent **PNG** — cutouts composite over a scene, so no baked background |
| Framing | **Full body, both feet visible**, with a small even margin above the head and below the feet — consistent across every character and every mood. Cutouts anchor to the stage floor ([M5](M5-design-system.md) R1.6), so a cropped figure floats. An earlier draft of this row suggested a mid-thigh crop; that is superseded by the approved cast artwork. |
| Scale | Consistent pixel height per character so two characters in one frame are plausibly the same size |
| Eyeline | Consistent height and direction, so `left` and `right` positions appear to look at each other |
| Lighting | Neutral, matching the scene treatment in R1.3 — no strong directional light that contradicts the background |
| Edges | Clean alpha, no halo or matte fringe from the original background |
| Storage | Private bucket, signed URLs, per [M8](M8-security.md) R5.5 — the same bucket policy as scenes (R1.4), so there is one rule rather than two. Path scheme carries no user-controlled segment: `cast/{cast_key}/{mood}/{uuid}.png` |

**On the `uuid` segment.** `cast_key` and `mood` are already safe — one is unique-constrained, the other CHECK-constrained — so the uuid is not what keeps a user out of the path. What it buys is **cache busting**: replace a cutout at an unchanged path and a CDN, or a signed URL still inside its hour, can keep serving the old bytes. That reads as "the regeneration didn't work" and is genuinely hard to diagnose.

That makes it a requirement for the CMS, which revises artwork, and overhead for a one-time manual upload of a settled roster. The v1 roster was therefore uploaded flat — `cast/{cast_key}/{mood}.png`, seeded by `db/06-record-cast-paths.sql` — and **the CMS must use uuid paths when it takes over uploads.** Whenever an image is replaced by hand in the meantime, change the path rather than overwriting the file.

Scale and eyeline are the two that get skipped and the two that break composites. A frame with a giant Maya and a tiny Sam is not a rendering bug — it is a pose-sheet bug.

**Transparency has to be verified, not assumed.** The first cast run produced seven cutouts that appeared transparent and were not: the prompts described the *checkerboard* an editor draws to represent transparency, so the model painted one. An opaque image with chequered squares behind the figure passes every casual glance and fails the moment it lands on a photograph.

Every cutout is checked against a dark background before upload — floating figure, or reject. Two failure modes and their fixes:

| Symptom | Cause | Fix |
|---|---|---|
| Chequered rectangle behind the figure | The prompt named the checkerboard | Regenerate with an explicit negative: *do not draw a checkerboard, grid, squares, or any backdrop* |
| White rectangle behind the figure | Model cannot emit alpha for this request | Generate on flat magenta `#FF00FF` and key it out — models are far more reliable at painting an exact colour than at painting nothing |

Working prompts and the full verification protocol live in [`assets/cast-prompts.md`](../assets/cast-prompts.md).

---

## Part 3 · Prompt composition

### R3.1 — Five parts, one immutable

Every image prompt is assembled in code from the same five segments. Only one of them varies.

```
[STYLE PREFIX]   locked, lives in code, never model-written
[SUBJECT]        generated or authored — the only part that varies
[CONSTRAINTS]    locked — no text, aspect, background, framing
[REFERENCES]     3–14 approved images from the reference set
[SEED]           stored with the revision for reproducibility
```

| Segment | Owner | Mutable? |
|---|---|---|
| `[STYLE PREFIX]` | Code constant | **No.** Not by the model, not by a reviewer, not by the feedback loop |
| `[SUBJECT]` | Generated / rewritten from feedback | Yes — this is the only variable |
| `[CONSTRAINTS]` | Code constant | No |
| `[REFERENCES]` | Selected from approved assets | Grows as the library grows |
| `[SEED]` | Captured on generation | Stored, reusable, never silently changed |

Storing the seed is what makes "regenerate that but slightly warmer" a controlled change rather than a fresh roll of the dice.

### R3.2 — Aesthetic register

The style prefix defines an identity of its own. It is **not** a clone of any specific site's characters, mascots, or branding. Reference an aesthetic register — flat editorial illustration, muted palette, restrained detail — never a named property. Copying a recognisable visual identity is a legal exposure and, more prosaically, makes the product look derivative.

### R3.3 — Hard rule: no text inside any generated image

> No words, letters, numerals, logos, brand marks, UI labels, or signage inside any generated image. Ever. This is a constraint in `[CONSTRAINTS]`, and it is also a validation check.

Four reasons, and each is sufficient on its own:

| Reason | Consequence if broken |
|---|---|
| Image models render text unreliably | Garbled pseudo-letters that read as a bug |
| Text in an image is untranslatable | Any future localisation has to regenerate the whole library |
| Text in an image is unsearchable | It never appears in a query, an index, or a page's content |
| Text in an image is inaccessible | A screen reader gets nothing |

The `device` frame kind is the obvious pressure point — a character reacting to a dashboard. **The dashboard's chrome may be suggested; its content is rendered from `payload` by the app, on top of the image.** The picture supplies the shape of a screen; the app supplies what is on it.

---

## Part 4 · Feedback → regenerate loop

The loop is the mechanism that turns an unreliable generator into a usable library.

### R4.1 — The cycle

```
image rendered in the CMS, beside its prompt and its seed
        ↓
reviewer writes plain-language feedback
  "too dark"  ·  "character reads too old"  ·  "she's facing the wrong way"
        ↓
a small text call rewrites ONLY the [SUBJECT] segment
  the style prefix and constraints are never sent to it for editing
        ↓
regenerate  →  stored as a NEW revision, parent recorded, nothing overwritten
        ↓
reviewer approves
        ↓
the approved image JOINS THE REFERENCE SET
```

### R4.2 — Why each step is shaped that way

| Step | Reason |
|---|---|
| Plain-language feedback | The reviewer is an editor, not a prompt engineer. "Too dark" is the correct input; rewriting a 200-word prompt by hand is not. |
| Rewrite the subject only | The locked prefix is what holds the style together. A feedback loop allowed to touch it would erode the very thing it is protecting. |
| New revision, never an overwrite | Revision 3 is sometimes worse than revision 2. Full history means you can go back. |
| Approval feeds the reference set | **Consistency compounds.** Each approved image makes the next generation more likely to match, which is the whole answer to drift. |

### R4.3 — Reference set management

| Rule |
|---|
| Only `approved` revisions may enter the reference set |
| 3–14 references per call; Nano Banana Pro's ceiling is 14 |
| Cast generation references that character's own approved poses first, then the style anchors |
| A rejected or superseded revision is removed from the reference set, so a bad image cannot propagate |
| The reference set is per-character for cast, and global for style anchors |

### R4.4 — Guardrails on the loop

| Rule |
|---|
| Image generation is **admin-role only** and rate-limited at 50/day ([M8](M8-security.md) R3.3) |
| Fetching a generated image to persist it is an SSRF surface — provider-hostname allowlist only ([M8](M8-security.md) R5.4) |
| Every upload: content-type allowlist, magic-byte sniff, size cap, server-side re-encode, randomised filename ([M8](M8-security.md) R5.2) |
| Reviewer feedback text goes into the rewrite call inside a delimited untrusted envelope, same pattern as [M8](M8-security.md) R3.1 |

---

## Part 5 · What is and is not an image

The most consequential rule in this milestone, because getting it wrong quietly degrades quality everywhere.

### R5.1 — Images are for narrative frames only

| Frame kind | Image? | Renders from |
|---|---|---|
| `title` | ✓ | Scene + protagonist cutout |
| `panel` | ✓ | Scene + cast cutouts + app-drawn bubbles |
| `device` | ✓ | Scene + one cutout + **app-drawn** screen content |
| `principle` | ✗ | `payload` — a typed card, scene dimmed behind it |
| `framework` | ✗ | `payload` — rows stepped through by the app |
| `quiz` | ✗ | `payload` — options and feedback as components |
| `lookahead` | ✗ | `payload` text |

### R5.2 — Why frameworks, quizzes, cards and data are never images

| Property | Structured data | An image of the same thing |
|---|---|---|
| Zoom | Sharp at any size | Blurs |
| Dark mode | Correct automatically | Wrong, or a second asset |
| Screen reader | Readable | Silent |
| Selectable / searchable | Yes | No |
| Correctness | Exactly what was authored | **Subtly wrong, plausibly** — a mis-rendered rung in a ladder looks fine and teaches the wrong thing |
| Editing a typo | One field | Regenerate and re-review |

The last row is the dangerous one. A wrong pixel in a background is invisible; a wrong word in a framework diagram is a teaching error that nobody notices.

This is the same reasoning that makes the frame vocabulary closed, and the same reasoning behind [M8](M8-security.md) R3.2's typed rendering. One principle, three consequences.

### R5.3 — Alt text is mandatory

Every image asset carries generated alt text, reviewed alongside the image itself and stored on the revision. It describes what is depicted, not what it means — the narration and bubbles carry the meaning.

### R5.4 — Graceful degradation

A missing, slow, or failed image must never break a frame.

| Failure | Behaviour |
|---|---|
| Scene missing | Frame renders on a flat treated background from the design system |
| Cutout missing | Frame renders without the figure; bubbles and narration still display |
| Signed URL expired | Silent re-sign and retry once, then fall back as above |
| Any of the above | Logged for the CMS asset-health view; **never** an error state shown to a learner |

A lesson with no pictures is a diminished lesson. A lesson that will not render is a broken product.

---

## Part 6 · Schema

Additive only. `scenes`, `cast_members` and `cast_poses` in `db/01-schema.sql` stay exactly as they are — they hold the *current approved* asset. `asset_revisions` holds the history behind it.

### R6.1 — `asset_revisions`

```sql
-- ============================================================
-- M7 · ASSET REVISION HISTORY   (additive — append to db/01-schema.sql)
-- ============================================================
-- scenes / cast_members / cast_poses hold the CURRENT APPROVED asset.
-- This table holds every attempt behind it: the prompt, the seed, the
-- feedback, and the parent it was regenerated from.

create table if not exists asset_revisions (
  id             uuid primary key default gen_random_uuid(),

  -- Exactly one of these is set. Which one also says what kind of
  -- asset this is, so there is no separate type column to drift.
  scene_id       int  references scenes(id)     on delete cascade,
  cast_pose_id   int  references cast_poses(id) on delete cascade,

  revision       int  not null default 1,
  parent_id      uuid references asset_revisions(id) on delete set null,

  -- The only prompt segment that varies (M7 R3.1). Stored separately
  -- from full_prompt so the feedback loop has something to rewrite.
  subject_prompt text,
  full_prompt    text,          -- style prefix + subject + constraints, as sent
  seed           text,          -- reproducibility; text, not int — providers differ

  model          text,          -- 'nano-banana-2' | 'nano-banana-pro'
  reference_ids  jsonb not null default '[]'::jsonb,  -- asset_revisions ids used

  status         text not null default 'draft'
                   check (status in ('draft','approved','rejected','superseded')),
  in_reference_set boolean not null default false,    -- only ever true if approved

  feedback       text,          -- plain-language reviewer note that produced the NEXT revision
  alt_text       text,          -- mandatory before approval (M7 R5.3)
  storage_path   text,
  attribution    text,          -- stock licence credit, for sourced rather than generated

  created_by     uuid references users(id) on delete set null,
  created_at     timestamptz not null default now(),

  constraint asset_revisions_one_target check (
    (scene_id is not null and cast_pose_id is null) or
    (scene_id is null and cast_pose_id is not null)
  )
);

create index if not exists idx_asset_rev_scene   on asset_revisions (scene_id, revision desc);
create index if not exists idx_asset_rev_pose    on asset_revisions (cast_pose_id, revision desc);
create index if not exists idx_asset_rev_status  on asset_revisions (status);
create index if not exists idx_asset_rev_refset  on asset_revisions (in_reference_set)
  where in_reference_set;

-- RLS: revision history is an authoring artifact, not learner-facing.
-- Enabled with no select policy for `authenticated` = denied to learners;
-- the CMS reads it through the service role. This satisfies M8 R4.2's
-- coverage assertion (RLS on, >= 1 policy) without exposing drafts.
alter table asset_revisions enable row level security;

drop policy if exists "asset revisions admin only" on asset_revisions;
create policy "asset revisions admin only" on asset_revisions
  for select to authenticated
  using (exists (
    select 1 from users u
    where u.id = auth.uid() and u.role = 'admin'
  ));
```

### R6.2 — How the two layers relate

| Question | Answered by |
|---|---|
| What does the renderer draw? | `cast_poses.storage_path` / `scenes.storage_path` — one row, always approved |
| How did we get here? | `asset_revisions` — the chain, via `parent_id` |
| What can we send as a reference? | `asset_revisions where in_reference_set` |
| Can we reproduce it? | `seed` + `full_prompt` + `model` on the revision |

On approval the CMS does two writes: set the revision to `approved`, and copy its `storage_path` up onto the live `scenes` / `cast_poses` row. The live tables never carry history; the history table never carries the render path.

---

## Part 7 · Models and cost

### R7.1 — Two-tier model choice

| Stage | Model | Why |
|---|---|---|
| Drafting, iteration, feedback loops | **Nano Banana 2** — free tier around **500 requests/day** | Iteration is where volume happens; paying per attempt discourages the loop that makes quality |
| Finals, and anything joining the reference set | **Nano Banana Pro** — ~**$0.134/image**, up to **14 reference images** | The 14-reference style lock is the consistency mechanism; only finals need it |

### R7.2 — Rough budget

| Item | Count | Note |
|---|---|---|
| Scenes | ~30 | Sourced, not generated — cost is processing time |
| Cast cutouts, first roster | 28 | 4 characters × 7 moods |
| Realistic attempts per final | 3–6 | Drafts free, final on Pro |
| One-off characters, later | As needed | Per `historical` / `two_paths` lesson |

> **Pricing and free-tier figures above are from third-party sources and must be verified against Google's official pricing page before any spend commitment.** Rates and tier limits change without notice. Provider-side spend caps ([M8](M8-security.md) R2.3) are the control that survives a pricing change, not the numbers in this table.

---

## What Milestone 7 produces

| Output | Mechanism | Used by |
|---|---|---|
| Scene library, ~30 photographs | Sourced from Unsplash/Pexels, licence verified, uniform treatment applied | M2 casts frames into them; M5 renders them; M9 browses them |
| Cast roster + pose sheets, 4 × 6 | Reference-locked generation, or commissioned illustration | M6 casts premises; M2 casts frames; M5 composites them |
| Prompt composition contract | Locked style prefix + variable subject + constraints + references + seed, assembled in code | Every image generated from here on |
| Feedback → regenerate loop | CMS review, subject-only rewrite, new revision, approval joins the reference set | M9's asset review surface |
| `asset_revisions` table | Additive SQL block alongside the existing asset tables | M9 shows history; audit shows provenance |
| Alt text on every asset | Generated with the image, reviewed with it | M5's accessible renderer |
| The no-text-in-images rule | A prompt constraint and a review check | Keeps the library translatable, searchable, accessible |

## Decisions (locked)

| Decision | Value |
|---|---|
| Build order | **First, after M1.** Nothing can be authored against an empty library. |
| Scene source | Unsplash / Pexels — free, commercially licensed, **licence verified per image**, `attribution` stored |
| Scene count | ~30, covering the ten situation groups in R1.2 |
| Scene format | 16:9 native `webp` + stored portrait safe crop; uniform desaturated/darkened treatment |
| Cast size, v1 | **4 characters × 7 moods = 28 cutouts** |
| Mood set | `neutral · happy · think · worried · shock · proud · frustrated` — fixed by the schema |
| Cutout format | Transparent PNG, consistent framing, scale and eyeline |
| Primary route | AI generation with reference locking; commissioned illustration is the named fallback |
| Style prefix | **Immutable, lives in code.** Never rewritten by a model or a reviewer. |
| Prompt shape | `[STYLE PREFIX] + [SUBJECT] + [CONSTRAINTS] + [REFERENCES 3–14] + [SEED]` |
| Text in images | **Never.** No words, numerals, logos or brand marks in any generated image. |
| Aesthetic | Its own identity — never a clone of a specific site's characters or branding |
| Feedback loop | Plain-language note → rewrites the **subject only** → new revision, full history retained |
| On approval | Image joins the reference set; consistency compounds |
| Images allowed on | `title`, `panel`, `device` only |
| Frameworks, quizzes, cards, data | **Always** rendered from structured data, never as an image |
| Alt text | Mandatory on every asset, blocking approval |
| Missing image | Degrades gracefully; never breaks a frame |
| Storage | Private bucket, signed URLs, server-side writes only (M8 R5.5); no SVG |
| Draft model | Nano Banana 2 (free tier ~500 req/day) |
| Final model | Nano Banana Pro (~$0.134/image, 14-reference style lock) — **pricing to be verified** |
| Access | Admin role only; 50 generations/day (M8 R3.3) |

## How it connects

```
                  ┌──────────────────────────────┐
                  │  M1 · schema                 │
                  └──────────────┬───────────────┘
                                 ▼
       ┌─────────────────────────────────────────────────┐
       │  M7 · VISUAL ASSETS                             │
       ├─────────────────────────────────────────────────┤
       │  P1  scenes  ← Unsplash/Pexels, licence checked │
       │      treat → 16:9 + portrait crop → private     │
       │      bucket (M8 R5.5)                           │
       │                                                 │
       │  P2  cast    ← 4 chars × 7 moods = 28 cutouts   │
       │      transparent PNG · fixed scale + eyeline    │
       │                                                 │
       │  P3  prompt = [STYLE]+[SUBJ]+[CONST]+[REF]+[SEED]│
       │              locked   varies  locked  3–14      │
       │                                                 │
       │  P4  render → review → "too dark" → rewrite     │
       │      SUBJECT only → new revision → approve      │
       │            └──────────────┐                     │
       │                           ▼                     │
       │              joins the REFERENCE SET  ──────────┼──┐
       │                                                 │  │ consistency
       │  P6  asset_revisions: prompt · seed · parent    │  │ compounds
       │      status · feedback · alt text               │◄─┘
       └───────────────┬─────────────────────────────────┘
                       │
        scenes + cast_members + cast_poses now POPULATED
                       │
       ┌───────────────┼───────────────┬─────────────────┐
       ▼               ▼               ▼                 ▼
  M6 premises     M2 shot list    M9 asset browser   M5 renderer
  cast a          casts frames    "where does        composites
  protagonist     into scenes     Maya appear?"      scene + cutout
  that exists     that exist                         + app-drawn
                                                     bubbles/cards
                       ▲
                       │  frameworks · quizzes · principle cards
                       │  NEVER images — always structured data
                       └──────────────────────────────────────
```

M7 is the constraint that makes everything downstream tractable. A finite cast and a finite scene index are what let M2 be one small validated call instead of an open-ended illustration commission.

---

*This specification is AI-generated and must be reviewed and approved before business or regulatory use. Third-party model pricing and stock-image licence terms must be verified at source before any spend or publication.*

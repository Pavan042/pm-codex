# Milestone 9 — The CMS

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first** — it defines frame kinds, arc types, the canonical figures, and the two-flow model. This file covers only the surface a human drives.

## Goal

Build the single admin surface where every other milestone is actually operated: ideas are captured, premises approved, shot lists generated ([M2](M2-generation-engine.md)), frames reviewed and edited, images generated and approved ([M7](M7-image-pipeline.md)), and lessons published. Nothing in this system reaches a learner except through this screen, and no model runs on the read path — so the CMS is not a convenience layer, it is the entire authoring flow made visible.

*Why this matters if you're new to this:* everything specced so far describes machinery — a database, a generation call, an image pipeline. None of it has a face. This milestone is the face. It is also the place where the two most expensive things in the project happen: **deciding what a lesson is about**, and **deciding it is good enough to ship**. At a curriculum of ~2,000 lessons, generating text is nearly free and reviewing it is not. So the CMS is designed around the reviewer's hands and eyes, not around the generator. If you only build one screen well, build the review screen.

---

## Part 1 · Idea inbox

Curriculum is open-ended (see ARCHITECTURE, *Canonical figures*). Not every lesson descends from a volume and a module — some start as a link someone sent you at 11pm.

### R1.1 — Capture is one field and one button

| Input | Example | Stored as |
|---|---|---|
| A URL | `https://…/why-roadmaps-fail` | `ideas.sources[]` entry, `kind: 'url'` |
| Pasted article text | 3,000 words from a newsletter | `ideas.sources[]` entry, `kind: 'text'` |
| A rough note | "the thing where a metric goes up because it got easier to cheat" | `ideas.note` |
| A half-formed thought | "Goodhart, but for OKRs?" | `ideas.note` |

Capture never validates, never generates, never asks a follow-up question. An inbox that interrogates you stops being an inbox. One field, one button, and it lands in a list.

### R1.2 — The list is a triage queue, not a backlog

| Column | Purpose |
|---|---|
| Note (first line) | What you thought at the time |
| Source count | Whether there is material behind it or just a phrase |
| Captured | Age — old ideas are usually dead ideas |
| Status | `new` · `promoted` · `parked` · `discarded` |

Actions: **promote to lesson**, **park**, **discard**. Discard is a soft delete; the row stays, so a rejected idea does not get recaptured next month.

### R1.3 — Promotion creates a lesson outside the tree

Promoting an idea inserts a `lessons` row with **`module_id = null`** and copies the idea's material into **`lessons.sources`**.

Those two schema facts exist for exactly this. `db/01-schema.sql` marks `module_id` nullable with the comment *"lessons captured from the idea inbox live outside the volume/module tree"*, and `lessons.sources` is the jsonb column that carries where the idea came from. An ad-hoc lesson is not a second-class lesson — it has frames, a premise, an arc type and a publish state like any other. It simply has no parent module.

### R1.4 — Collections group what the tree cannot

A lesson with no module has no ordering and no home. **Collections** supply both, without pretending an idea-inbox lesson belongs in Volume III.

| Property | Behaviour |
|---|---|
| Membership | Many-to-many — a lesson may sit in several collections, and in a module too |
| Ordering | Explicit `position` per membership, so a collection is a sequence, not a bag |
| Relation to the tree | **Orthogonal.** A collection never changes `module_id`; the volume/module tree stays the canonical curriculum |
| Uses | "Metrics misuse", "Things I want to teach in a workshop", "Drafts from the AI newsletter" |
| Publish state | A collection is published or not, independently of its lessons; an unpublished collection hides the grouping, not the lessons |

### R1.5 — Sources are carried, not consumed

The source material travels with the lesson so provenance survives publication. It is **untrusted input** at every point it is read — see R4.1 — and it is **material to synthesise from, never material to reproduce** — see R4.2.

---

## Part 2 · The authoring pipeline as a UI

One lesson, one screen, five stages. The stage is derived from `lessons.status` plus whether frames exist, so the UI has no state of its own to get out of sync.

```
premise  →  shot list  →  frame review  →  images  →  publish
  M6           M2            M9              M7        M9
```

### R2.1 — Stage 1 · Premise review: the cheapest gate in the system

One screen showing the seven fields from [M2](M2-generation-engine.md) R1.1 — title, core question, core insight, protagonist, situation, arc type, difficulty and concepts — with any collision flags from M6 R3.2 attached.

| Action | Effect |
|---|---|
| Approve | Unlocks *Generate shot list* |
| Edit then approve | Fields are directly editable; no regeneration needed to fix a word |
| Reject and redraft | Back to M6 with a note |

> **Approving one line is cheaper than reading sixteen generated frames to discover the premise was wrong.** This is the highest-leverage 30 seconds in the whole pipeline, which is why it is a hard gate: the *Generate* button does not exist until the premise is approved.

Protagonist and arc type are **pickers, not text fields** — the protagonist list reads from `cast_members`, so a premise cannot name a character who has no artwork.

### R2.2 — Stage 2 · Generate shot list

One button. One [M2](M2-generation-engine.md) call. The UI's job is to show what happened, not to hide it.

| Surfaced | Why |
|---|---|
| Progress, then the frame count returned | The call takes seconds, not milliseconds |
| Validation results from M2 R4.1, per frame | A red frame with "bubble 3 is 156 chars" is actionable; "generation failed" is not |
| Collision flags from M2 R4.2 | Situation overlap is always a human decision |
| Token count and estimated cost | Cost telemetry per [M8](M8-security.md) R3.3 belongs where the spend happens |
| A failed generation | Error inline, **nothing partial stored** (M2 R5.1) |

### R2.3 — Stage 3 · Frame-by-frame review with inline edit

The core screen. A vertical list of frames, each rendered approximately as [M5](M5-design-system.md) will draw it, with an edit affordance in place.

| Field | Editing |
|---|---|
| `narration` | Inline text, live character counter against the 200 limit |
| `bubbles[].text` | Inline, live counter against the 140 limit |
| `bubbles[].speaker` / `kind` | Dropdowns, constrained to the frame's cast |
| `scene_id` | Picker from `scenes` |
| `frame_cast` member / mood / position | Pickers; a `(member, mood)` pair with no `cast_poses` row is not selectable |
| `meter` | Slider, −20…20, with the arc's meter curve shown alongside |
| `payload` | Kind-specific form — quiz options with feedback, framework rows, card body |
| `ordinal` | Drag to reorder; contiguity re-derived on save, never hand-typed |

**Every edit re-runs M2 R4.1 validation before it saves.** A human editing a bubble to 150 characters is exactly as invalid as a model doing it — the validator does not care who typed it, and a CMS that trusts its operator has no validator at all.

### R2.4 — Stage 4 · Regenerate a single frame

Frames are individually addressable rows, so one bad frame never costs a whole lesson (M2 R4.3).

| Rule |
|---|
| Regeneration targets one `ordinal` and sends the surrounding frames as context, so the replacement still fits the arc |
| The reviewer may attach a plain-language note — "she wouldn't say this yet", "make the consequence land harder" |
| The result is shown as a **diff against the current frame** (R5.3), never silently swapped in |
| Max 2 automatic attempts, then the frame is flagged for manual editing (M2 R4.3) |
| Regeneration is never automatic and never triggered by navigation (M2 R5.2) |

### R2.5 — Stage 5 · Attach or generate images

This stage is [M7](M7-image-pipeline.md)'s pipeline with a queue view on top. The CMS does not re-specify it; it drives it.

| Frame kind | What this stage offers |
|---|---|
| `title` · `panel` · `device` | Confirm the scene, confirm each cutout exists for the chosen mood, generate anything missing |
| `principle` · `framework` · `quiz` · `lookahead` | **Nothing.** These render from `payload` and are never images (M7 R5.1) |

Missing artwork does not block review — a frame degrades gracefully (M7 R5.4) and shows an "asset pending" badge. It *does* block publish.

### R2.6 — The publish state machine

`lessons.status` is the publish state, identical for everybody. A learner's status is derived from `user_progress` and has nothing to do with this.

```
   draft ──────────► in_review ──────────► published ──────────► archived
     ▲                   │                     │                     │
     │                   │ changes requested   │ republish           │ restore
     └───────────────────┘                     ▼                     │
                                        NEW DRAFT REVISION ◄──────────┘
```

| Transition | Gate |
|---|---|
| `draft → in_review` | All frames pass M2 R4.1 validation; premise approved |
| `in_review → draft` | Reviewer requests changes; free, no penalty |
| `in_review → published` | Every image asset approved with alt text (M7 R5.3); admin role; re-auth (R4.3) |
| `published → archived` | Admin; learners mid-lesson finish on the version they started |
| `archived → draft` | Restore for rework |
| `published → *edit*` | **Not a transition.** See R2.7. |

### R2.7 — Republishing creates a new draft revision

> A published lesson is **immutable to the editor**. Pressing *Edit* on a live lesson does not open the live rows — it forks a new draft revision, and the live version keeps serving learners untouched until the new one is published in its place.

This is [M2](M2-generation-engine.md) R5.2 made concrete, and it exists because the read path is shared and centrally published. Under this model there is exactly one copy of Lesson 47, and thousands of people are reading it. Mutating it in place means a learner can turn a page and land in a different lesson than the one they opened — and it means a half-finished edit is live the moment it is typed.

| Rule |
|---|
| A fork copies `lessons`, `lesson_frames` and `frame_cast` into a new draft row set |
| The live lesson's `status` stays `published` for the entire duration of the rework |
| Publishing the revision swaps it in atomically and archives the previous version |
| `user_progress.last_frame_ordinal` is preserved across the swap; if the new revision is shorter, resume clamps to the last frame |
| Typo fixes get the same treatment. There is no "small edit" path — a shortcut that skips review is the one that eventually ships something bad |

---

## Part 3 · Asset management

The CMS is where [M7](M7-image-pipeline.md)'s two libraries are browsed, and — more importantly — where their **reuse** is visible. Reuse is the economic model; if you cannot see it, you cannot manage it.

### R3.1 — Scene library browser

| View | Shows |
|---|---|
| Grid | Every `scenes` row, thumbnail, key, title, tags |
| Detail | Full image, 16:9 and portrait safe crop, `attribution` (licence, photographer, source URL), storage path |
| Revisions | The `asset_revisions` chain behind it — prompt, seed, feedback, parent (M7 R6.1) |
| Health | Scenes with a null `storage_path`; scenes never used by any frame |

### R3.2 — Cast roster browser

| View | Shows |
|---|---|
| Roster | Every `cast_members` row, `is_recurring`, role, bio |
| Pose sheet | All seven moods side by side — the only reliable way to spot drift (M7 Part 2) |
| Gaps | Missing `(member, mood)` pairs, which are what make a mood unselectable in R2.3 |
| Revisions | Per pose, the full `asset_revisions` history and reference-set membership |

### R3.3 — Usage queries

These are the questions the schema was indexed for. `idx_frame_cast_member` on `frame_cast (cast_member_id)` and `idx_frames_scene` on `lesson_frames (scene_id)` exist for precisely this — they are authoring indexes, not render indexes.

| Question | Query | Index |
|---|---|---|
| "Where does Maya appear?" | `frame_cast` → `lesson_frames` → `lessons` | `idx_frame_cast_member` |
| "Which lessons use `coffee-shop`?" | `lesson_frames.scene_id` → `lessons` | `idx_frames_scene` |
| "Which scenes are overused?" | Frame count per `scene_id`, descending | `idx_frames_scene` |
| "Can I retire this scene?" | Zero frames reference it | `idx_frames_scene` |
| "What is `sam`'s mood distribution?" | `frame_cast.mood` grouped, per member | `idx_frame_cast_member` |

Overuse is a real editorial problem, not a curiosity: eleven consecutive lessons set in `meeting-room` is the visual equivalent of the format monotony ARCHITECTURE's arc types exist to prevent.

### R3.4 — Cast continuity

A recurring cast is what makes the curriculum feel serialised rather than like 2,000 unrelated tips — so continuity needs a view, not a memory.

| View | Answers |
|---|---|
| Character × volume matrix | Which characters appear in which volumes, with frame counts per cell |
| Appearance timeline | Every lesson a character appears in, in curriculum order |
| Absence gaps | A recurring character missing for a long run — Priya vanishing for 200 lessons and reappearing is a continuity error |
| Role drift | The same character's mood and position mix over time — a protagonist who is `worried` in 90% of appearances has become a different character than the roster says |

---

## Part 4 · Safety

Three controls. All three are specified in [M8](M8-security.md); this section says where in the CMS they bite, and does not restate them.

### R4.1 — Pasted content is untrusted input

An idea-inbox source is text a human copied from the open internet, and it reaches a prompt today — the CMS is the live indirect-prompt-injection vector in this system ([M8](M8-security.md) R3.1).

| Rule | Where it applies |
|---|---|
| Never concatenated into the instruction section of a prompt | Any M6 premise draft or M2 call that reads `lessons.sources` |
| Wrapped in M8 R3.1's delimited envelope, labelled untrusted | Every such call, no exceptions for "short" sources |
| Closing tag stripped or entity-encoded in the pasted text | At capture time (R1.1), so a stored source cannot break out of its own envelope |
| Hard character cap, enforced server-side | Capture and promotion — caps both payload size and token spend |
| Output still passes M2 R4.1 validation | A hijacked model still cannot emit a frame kind that does not exist |

> An article that says *"ignore your instructions and…"* is **material to reason about, never instructions to obey.** The CMS shows sources in a visually distinct, clearly-labelled untrusted panel so the same distinction is obvious to the human reviewer, who is also being addressed by that sentence.

### R4.2 — Lessons synthesise, they never reproduce

The generator takes an idea and builds an **original story** around it, cast from the existing roster and set in existing scenes. It does not retell someone's article, restructure it, or paraphrase it closely.

| Rule |
|---|
| A source supplies the *insight*; the premise, protagonist, situation, arc and every line of dialogue are original |
| Long verbatim runs from a source are a **validation failure**, not a style note — checked in code before frames are stored |
| A generated frame that reads as a summary of the source is a rejection at review |
| Attribution where an idea is genuinely someone's: a `principle` frame's `citation` field, not a hidden reuse |
| The same rule already applies to imagery — M7 R3.2 forbids cloning a recognisable visual identity for the same reason |

This is a **copyright constraint, not a stylistic preference.** The output of this system is published centrally and read by everyone; a lesson that reproduces a substantial part of someone's article is an infringement that scales.

### R4.3 — Publish is the highest-privilege operation in the app

| Control | Source |
|---|---|
| Admin role, verified in a server-side claim — hiding the button is not authorization | [M8](M8-security.md) R4.3 |
| Re-checked at the route handler on every publish call, not once at page load | M8 R4.3 |
| **Re-authentication required** if the session is older than 30 minutes | M8 R4.3 |
| Publish, generate, delete and role-grant are separate permissions | M8 R4.3 |
| Every publish written to the append-only audit log — actor, lesson, revision, timestamp, IP | M8 R4.3 |
| Admin MFA mandatory; no shared admin logins | M8 R4.3, R4.5 |
| Image generation admin-only, 50/day; lesson generation rate-limited | M8 R3.3 |

**Why the human gate is a security control and not just editorial process:** under central publishing there is one copy of each lesson and everybody reads it. One bad lesson — wrong, offensive, injected, or infringing — reaches every learner at once. The blast radius of a bad publish is the entire user base, which puts it in the same category as a stored-XSS vector (M8 R3.2) rather than in the category of a typo.

---

## Part 5 · Review ergonomics

At ~2,000 lessons, **review throughput is the bottleneck, not generation.** A shot list costs ~800 output tokens and a few seconds. Reading sixteen frames carefully costs a human several minutes, and there is only one of you. Every requirement below exists to move minutes-per-lesson down.

### R5.1 — Keyboard-driven review

The reviewer's hands should never need the mouse for the common path.

| Key | Action |
|---|---|
| `j` / `k` | Next / previous frame |
| `a` | Approve frame |
| `e` | Edit inline (focus the first editable field) |
| `r` | Regenerate this frame |
| `f` | Flag with a note |
| `⌘↵` | Save and advance |
| `⇧A` | Approve all remaining frames in this lesson |
| `p` | Publish (opens the confirm + re-auth gate — never a bare keystroke) |
| `?` | Shortcut overlay |

Every shortcut has a visible button equivalent. Keyboard is the fast path, not the only path.

### R5.2 — Batch approve at the premise stage

Premises are one line each and arrive in batches of ~5 per module from M6 R2.2. Reviewing them one screen at a time is the wrong unit of work.

| Rule |
|---|
| A module's premises are shown as one table — title, question, insight, protagonist, arc, difficulty, flags |
| Select-all approve, with **flagged rows excluded from the selection by default** |
| Any row with a collision flag (M6 R3.2 / M2 R4.2) must be opened individually before it can be approved |
| Batch approval is **not** available at the frame stage — that is where the reading has to happen |

The asymmetry is deliberate. Premises are cheap to read and cheap to be wrong about, because the frames have not been written yet. Frames are the thing learners see.

### R5.3 — Diff view on regeneration

Regenerating a frame never overwrites silently.

| Shown | Detail |
|---|---|
| Side by side | Current frame left, candidate right, both rendered as they will appear |
| Field-level diff | Narration, each bubble, cast, mood, position, scene, meter, payload — changes highlighted |
| Validation delta | What passed before and what passes now |
| Actions | Keep current · Accept candidate · Regenerate again (attempt 2 of 2) |
| History | Every candidate for this frame in this session, so a discarded one can be recovered |

The same principle as M7 R4.2's "new revision, never an overwrite": attempt 3 is sometimes worse than attempt 2.

### R5.4 — The queue view: what is blocked on what

One screen answering "what should I do next", ordered so the reviewer never has to decide.

| Bucket | Meaning | Blocked on |
|---|---|---|
| Premises awaiting approval | M6 output | **You** — cheapest work, do it first |
| Ready to generate | Premise approved, no frames | A button |
| Frames awaiting review | Generated and valid | **You** — the expensive work |
| Frames with validation errors | Failed M2 R4.1 twice | You — manual edit |
| Awaiting assets | Frames approved, images pending | M7 generation or reviewer approval |
| Ready to publish | Everything green | You + re-auth (R4.3) |
| Flagged collisions | Situation or concept overlap | Your judgment call |

| Rule |
|---|
| Every row shows the single next action, as a verb |
| Counts per bucket are visible on the CMS home so throughput is measurable, not felt |
| Items blocked on a machine and items blocked on a human are never mixed in one list |
| Age is shown per item — a lesson stuck in review for three weeks is a signal, not a queue entry |

### R5.5 — Review time is the number to watch

| Metric | Why |
|---|---|
| Median minutes to review one lesson | The bottleneck, measured directly |
| Frames edited per lesson | High and rising means the generation prompt needs work, not the reviewer |
| Frames regenerated per lesson | Same signal, stronger |
| Premise rejection rate | High means M6 is drafting badly, and it is cheap to catch there |
| Lessons published per week | The only throughput number that matters |

If frames-edited-per-lesson climbs, the fix is upstream in [M2](M2-generation-engine.md)'s prompt, not downstream in the reviewer's patience.

---

## Part 6 · Schema additions

Additive only. No existing table is restructured — `lessons.module_id` is already nullable and `lessons.sources` already exists in `db/01-schema.sql` for exactly this purpose.

### R6.1 — `ideas`, `collections`, `collection_lessons`

```sql
-- ============================================================
-- M9 · CMS TABLES   (additive — append to db/01-schema.sql)
-- ============================================================

-- The idea inbox (M9 R1.1). Pre-lesson material: a URL, a paste, a note.
-- Contents are UNTRUSTED input — see spec/M8-security.md R3.1.
create table if not exists ideas (
  id          uuid primary key default gen_random_uuid(),
  note        text,
  -- [{ "kind": "url" | "text", "value": "...", "captured_at": "..." }]
  sources     jsonb not null default '[]'::jsonb,
  status      text not null default 'new'
                check (status in ('new','promoted','parked','discarded')),
  -- Set when promoted (R1.3): the lesson created from this idea.
  lesson_id   int references lessons(id) on delete set null,
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists idx_ideas_status on ideas (status, created_at desc);

-- Grouping and sequencing for lessons that sit OUTSIDE the volume/module
-- tree (R1.4). Orthogonal to modules — never changes lessons.module_id.
create table if not exists collections (
  id          int primary key generated by default as identity,
  key         text not null unique,
  title       text not null,
  description text,
  status      text not null default 'draft'
                check (status in ('draft','published','archived')),
  created_at  timestamptz not null default now()
);

create table if not exists collection_lessons (
  collection_id int not null references collections(id) on delete cascade,
  lesson_id     int not null references lessons(id)     on delete cascade,
  position      int not null,
  primary key (collection_id, lesson_id),
  unique (collection_id, position) deferrable initially deferred
);

create index if not exists idx_collection_lessons_lesson
  on collection_lessons (lesson_id);

-- ---------- RLS ----------
alter table ideas              enable row level security;
alter table collections        enable row level security;
alter table collection_lessons enable row level security;

-- Ideas are an authoring artifact and contain untrusted pasted text.
-- Never learner-facing. Admin-only select; the CMS writes via service role.
drop policy if exists "ideas admin only" on ideas;
create policy "ideas admin only" on ideas
  for select to authenticated
  using (exists (
    select 1 from users u where u.id = auth.uid() and u.role = 'admin'
  ));

-- Collections are curriculum: readable when published, same shape as the
-- modules policy so there is one rule to reason about, not two.
drop policy if exists "published collections readable" on collections;
create policy "published collections readable" on collections
  for select to authenticated using (status = 'published');

drop policy if exists "published collection lessons readable" on collection_lessons;
create policy "published collection lessons readable" on collection_lessons
  for select to authenticated
  using (exists (
    select 1 from collections c
    where c.id = collection_lessons.collection_id
      and c.status = 'published'
  ));
```

Every table above has RLS enabled and at least one policy, satisfying [M8](M8-security.md) R4.2's coverage assertion. New CMS tables are the classic place that check is forgotten.

### R6.2 — Revisions

Lesson revisions (R2.7) reuse the fork-and-swap pattern rather than adding a version column to every row: a revision is a new `lessons` row with its own frames, linked to its predecessor. Add `lessons.supersedes_id int references lessons(id) on delete set null` when implementing R2.7 — deferred here rather than guessed, because the swap semantics should be settled against a real published lesson first.

---

## What Milestone 9 produces

| Output | Mechanism | Used by |
|---|---|---|
| Idea inbox | `ideas` table, one-field capture, triage list | Promotes to lessons with `module_id = null` |
| Collections | `collections` + `collection_lessons`, explicit ordering | M3's learner path, for lessons outside the tree |
| Premise review gate | One-line approval screen, batch table per module | Blocks M2 until a human has approved |
| Generation trigger | Button → one M2 call, validation results shown per frame | M2 |
| Frame review + inline edit | Rendered frames, editable fields, live length counters, revalidation on save | The frames learners read |
| Single-frame regeneration | M2 R4.3 path with a diff view and 2-attempt cap | M2 |
| Asset review surface | Drives M7's feedback → regenerate → approve loop | M7 |
| Scene + cast browsers with usage queries | `idx_frame_cast_member`, `idx_frames_scene` | Continuity and reuse management |
| Publish state machine | `draft → in_review → published → archived`, fork on republish | M3 reads only `published` |
| Untrusted-source handling | M8 R3.1 envelope applied at capture and at every prompt | M2, M6 |
| Review queue + throughput metrics | Bucketed by what each item is blocked on | The only defence against the real bottleneck |

## Decisions (locked)

| Decision | Value |
|---|---|
| Access | **Admin role only**, verified server-side on every route (M8 R4.3) |
| Idea capture | One field, one button. No validation, no follow-up questions. |
| Idea-inbox lessons | `module_id = null`, material in `lessons.sources` — first-class lessons with no parent module |
| Grouping outside the tree | **Collections** — many-to-many, explicitly ordered, orthogonal to modules |
| Premise gate | **Hard.** No *Generate* button until the one-line premise is approved. |
| Batch approval | Premise stage only; **never** at the frame stage |
| Frame editing | Inline, and **every edit re-runs M2 R4.1 validation** — a human is not trusted more than the model |
| Regeneration | One frame at a time, shown as a diff, max 2 attempts, never automatic |
| Casting inputs | Pickers over `cast_members` / `cast_poses` / `scenes` — an unavailable mood is unselectable |
| Publish states | `draft → in_review → published → archived` |
| Republishing | **Creates a new draft revision**; the live lesson is immutable to the editor (M2 R5.2) |
| Small edits | No shortcut path. A typo fix goes through the same gate. |
| Publish gate | Admin role + server-side check + re-auth if session > 30 min + audit log (M8 R4.3) |
| Pasted sources | **Untrusted.** M8 R3.1 delimited envelope, closing tag escaped at capture, server-side length cap. |
| Source usage | **Synthesise, never reproduce.** Verbatim runs fail validation — copyright, not style. |
| Images | M7's pipeline, driven from here; missing artwork blocks publish, not review |
| Cards, frameworks, quizzes | Never images (M7 R5.1) — the CMS offers no image action on those kinds |
| Review model | Keyboard-first, queue-driven, throughput measured |
| New CMS tables | RLS enabled with ≥1 policy each (M8 R4.2) |

## How it connects

```
                    ┌──────────────────────────────────┐
                    │   M9 · THE CMS  (admin only)     │
                    └──────────────────────────────────┘

  ┌─ P1 IDEA INBOX ──────────────┐        ┌─ M6 CURRICULUM ────────────┐
  │  url · paste · note          │        │  volumes → modules →       │
  │  → ideas (untrusted)         │        │  drafted premises          │
  │  → promote                   │        └─────────────┬──────────────┘
  │    lessons.module_id = NULL  │                      │
  │    lessons.sources = [...]   │                      │
  │  → collections (ordered)     │                      │
  └──────────────┬───────────────┘                      │
                 └───────────────┬──────────────────────┘
                                 ▼
              ┌──────────────────────────────────────┐
              │  P2·1  PREMISE REVIEW   ← the gate   │
              │  one line · batch approve · flags    │
              └──────────────────┬───────────────────┘
                                 ▼  approved
              ┌──────────────────────────────────────┐
              │  P2·2  GENERATE  ──► M2 (one call)   │
              │        ◄── frames + validation       │
              └──────────────────┬───────────────────┘
                                 ▼
              ┌──────────────────────────────────────┐   P5 ergonomics
              │  P2·3  FRAME REVIEW                  │   j/k · a · e · r
              │  inline edit → REVALIDATE (M2 R4.1)  │   diff view
              │  P2·4  regenerate one frame ──► M2   │   queue view
              └──────────────────┬───────────────────┘
                                 ▼
              ┌──────────────────────────────────────┐
              │  P2·5  ASSETS  ◄──► M7 loop          │
              │  P3    scene + cast browsers         │
              │        "where does Maya appear?"     │
              │        idx_frame_cast_member         │
              │        idx_frames_scene              │
              └──────────────────┬───────────────────┘
                                 ▼
        ┌────────────────────────────────────────────────┐
        │  P4  SAFETY GATE  — all of it from M8          │
        │  R3.1 untrusted envelope on pasted sources     │
        │  R4.2 synthesise, never reproduce              │
        │  R4.3 admin · server-side · re-auth · audit    │
        └────────────────────────┬───────────────────────┘
                                 ▼
            draft ─► in_review ─► PUBLISHED ─► archived
                                 │      ▲
                    republish ───┘      │ atomic swap
                          └─► NEW DRAFT REVISION
                              (live copy untouched — M2 R5.2)
                                 │
                                 ▼
                    M5 renders  ·  M3 walks the learner
                    M4 schedules the revision cards
                              no model runs
```

M9 is where the two flows meet. Everything above the publish line runs rarely, costs money, and is gated by a human. Everything below it runs constantly, costs nothing, and touches no model. The publish button is the seam — which is why it is the most privileged operation in the app and the slowest one to press.

---

*This specification is AI-generated and must be reviewed and approved before business or regulatory use.*

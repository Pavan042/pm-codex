# Milestone 1 — Foundations: Schema, Seed & Stack

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first.** It holds the canonical figures and the two-flow model this milestone implements.
>
> **`db/01-schema.sql` is the authoritative definition.** This file explains *why* the schema looks the way it does; the SQL is what actually runs. Where they disagree, the SQL wins and this file is stale.

## Goal

Settle three things before anything else is built: the **data model**, a **working seed**, and the **stack**. Everything in M2 through M9 assumes these exist.

*Why this matters if you're new to this:* every later milestone reads and writes these tables. Getting the shape right here means the generation engine, the CMS and the reader can each be built without going back to redesign the data underneath them.

---

## Part 1 · Data Model

The schema divides into four groups. That division *is* the architecture — it is the "anything reusable is data" principle expressed in tables.

### R1.1 — Asset libraries *(shared, and the reason this is affordable)*

| Table | Holds |
|---|---|
| `scenes` | Background photographs. One scene serves many frames across many lessons. |
| `cast_members` | The recurring roster — Maya, Sam, Dev. |
| `cast_poses` | One row per character per mood (`neutral · happy · think · worried · shock · proud · frustrated`). This is the pose sheet the renderer draws from. |
| `frameworks` | Named models like the Principle Ladder, indexed by name so later lessons **cite** them rather than reinventing them under a new label. |

A lesson does not commission its own artwork. It casts from a roster and sets itself in a scene that already exists. At ~2,000 lessons this is the difference between a finite asset library and an infinite illustration bill — see [M7](M7-image-pipeline.md).

### R1.2 — Curriculum *(shared, human-approved)*

`volumes` → `modules` → `lessons`.

Three things about `lessons` are worth understanding, because they carry most of the model's intent:

- **`module_id` is nullable.** Lessons captured from the CMS idea inbox live outside the volume/module tree ([M9](M9-cms.md)). The curriculum is open-ended, so the tree is a useful default rather than a requirement.
- **The premise fields** — `premise_protagonist`, `premise_situation`, `arc_type` — are the review unit. Approving one line ("Maya ships a literal feature request, it flops, she learns to ask why") is far cheaper than reading sixteen generated frames to discover the premise was wrong. See [M6](M6-curriculum-authoring.md).
- **`status` is the publish state**, not learner progress. See R1.5.

### R1.3 — Frames *(shared — the lesson itself)*

`lesson_frames` holds one row per screen, ordered by `ordinal`. `frame_cast` holds who is on screen, in what mood, in which of four positions.

Two deliberate choices:

- **`frame_cast` is a real table, not JSON.** It exists to answer *"where does Maya appear?"* — the query that makes cast continuity manageable across 2,000 lessons. `scene_id` is a real foreign key for the same reason.
- **`bubbles` stays JSON.** Bubbles are never queried independently; they are always read with their frame.

Cards are frames too (`kind` ∈ `principle · framework · quiz`), so a lesson remains a single ordered sequence with no separate "deliverables" section.

### R1.4 — Learner data *(per-person)*

`users`, `user_progress`, `lesson_responses`, `concept_tracker`, `knowledge_graph`, `revision_cards`, `journal`.

`lesson_responses` is new and replaces v1's single `user_progress.exercise_response` column. A sixteen-frame deck can ask the learner several times — one scalar cannot hold that. Responses are keyed to the frame that asked.

### R1.5 — One word, two meanings

`lessons.status` is the **publish** state: `draft · in_review · published · archived`. It is a property of the curriculum, identical for everyone.

A **learner's** status is per-person and therefore derived from `user_progress`, never stored:

| Derived | Condition |
|---|---|
| `completed` | a `user_progress` row exists with `completed_at` set |
| `in_progress` | a row exists, `completed_at` null |
| `available` | no row yet, previous lesson completed |
| `locked` | no row yet, previous lesson not completed |

Storing that on `lessons` would mean one learner finishing Lesson 1 marks it complete for everybody. Earlier drafts of M1 and M3 got this wrong; the schema footer records the correction.

### R1.6 — Row Level Security is the boundary

Supabase talks to the database directly from the browser, so RLS policies are the actual security boundary — not application code.

The critical one: **a frame is readable only if its parent lesson is `published`.** Wrong in one direction and unreviewed drafts leak to every learner; wrong in the other and nobody can read anything. `idx_lessons_status` exists because that predicate now runs on every read.

Authoring and publishing run through the **service role**, which bypasses RLS entirely — which is why that key must never reach the browser. [M8](M8-security.md) R2.1 and R4.2 own this, including a CI test that fails the build if any table is left unprotected.

---

## Part 2 · Seed

### R2.1 — Order matters

```
01-schema.sql          tables, indexes, RLS, signup trigger
02-seed-curriculum.sql 9 volumes + Volume I's 12 modules
03-seed-scenes.sql     the scene library        ← before any lesson
04-seed-cast.sql       roster + pose sheet      ← before any lesson
   then lesson seeds
```

Scenes and cast come **before** lessons, because a premise casts from the roster and sets itself in a scene. A lesson seeded against a cast member that does not exist fails validation.

### R2.2 — The curriculum is open-ended

Earlier versions of this spec named a fixed total — variously 640, 792, or "~580 remaining". All of those are retired. The curriculum grows; see the canonical figures in [ARCHITECTURE.md](ARCHITECTURE.md). Volume and module structure is seeded; lessons accumulate through [M6](M6-curriculum-authoring.md) and the [M9](M9-cms.md) idea inbox.

---

## Part 3 · Stack

Free tier wherever it exists. Two paid dependencies, both at authoring time only.

| Layer | Choice | Why |
|---|---|---|
| Database + Auth | **Supabase**, free tier | Postgres and Auth in one project — one account to configure rather than two, and the free tier comfortably covers a solo project. |
| Hosting | **Vercel**, Hobby tier | Built by the Next.js team; near-zero config, no cost for personal projects. |
| Frontend | **Next.js (App Router) + Tailwind + shadcn/ui** | Open source, no licence cost. |
| Motion | **`motion`** (formerly framer-motion) | Frame transitions, bubble entrances, meter easing. Most of the reference format's *feel* is animation. |
| Text generation | **Anthropic Claude API** | Paid, usage-based. Authoring only — never on a learner request. |
| Image generation | **Google Gemini** | Free tier for drafting; paid tier for finals with reference-locked style. See [M7](M7-image-pipeline.md). |
| Scene photography | **Unsplash / Pexels** | Free, commercially licensed. Verify terms per image and store attribution. |

### R3.1 — What this actually costs

The shape of the bill changed completely when content moved from per-learner generation to central publishing:

| | Cost |
|---|---|
| Per learner | **Zero.** Reading a lesson touches no model. |
| Per lesson, one time | ~800 output tokens plus any new artwork |
| Whole curriculum text | Roughly 1.6M output tokens **total, ever** |
| Ongoing | Image storage and CDN egress |

Cost scales with how much curriculum exists, not with how many people read it. That is the single most valuable consequence of the CMS decision.

---

## What Milestone 1 produces

| Output | Mechanism | Used next by |
|---|---|---|
| Full schema | `db/01-schema.sql` — 16 tables, indexes, RLS, signup trigger | Every later milestone |
| Curriculum seed | `db/02-seed-curriculum.sql` — 9 volumes, 12 modules | M6, M9 |
| Stack decision | Supabase · Vercel · Next.js · Claude · Gemini | Everything |

## Decisions (locked)

| Decision | Value |
|---|---|
| Database + Auth | Supabase, free tier |
| Hosting | Vercel, Hobby tier |
| Frontend | Next.js App Router + Tailwind + shadcn/ui + `motion` |
| Text model | Claude, authoring time only |
| Images | Gemini for cast; stock photography for scenes |
| Lesson content scope | **Shared** — published once, read by everyone |
| `lessons.status` | Publish state; learner status is derived from `user_progress` |
| `module_id` | Nullable — the curriculum tree is a default, not a requirement |
| Curriculum size | Open-ended |
| Authoritative schema | `db/01-schema.sql`, not this file |

## How it connects

```
M1  schema · seed · stack
      ↓
M7  fills the asset libraries (scenes, cast, poses)
M6  writes premises into `lessons`
M2  writes `lesson_frames` + `frame_cast`
M9  reviews and flips `lessons.status` to published
      ↓
M5  renders frames  ·  M3 walks the learner through them
M4  reads `revision_cards`, `journal`, `knowledge_graph`
M8  gates all of it — RLS is defined here, tested there
```

M1 is the foundation. Get the four groups right — assets, curriculum, frames, learner data — and everything above it is building logic on data that already makes sense.

# Milestone 6 — Curriculum Authoring: Premises

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first** — arc types, canonical figures, and the two-flow model.
>
> **Prerequisite: [M7](M7-image-pipeline.md).** A premise casts a protagonist and picks an arc. Neither is possible against a roster that does not exist yet.

## Goal

Produce **approved premises** — the one-line specification each lesson is built from. Not lesson text, not frames: a protagonist, a situation, an arc, and the concept being taught.

*Why this matters if you're new to this:* this is the cheapest review gate in the whole system. Approving *"Maya ships a literal feature request, it flops, she learns to ask why"* takes ten seconds. Discovering the same thing by reading sixteen generated frames takes ten minutes, and by then the artwork has been generated too. Everything expensive happens downstream of this approval.

---

## Part 1 · What a premise is

### R1.1 — The fields

| Field | Example |
|---|---|
| `title` | First Principles Thinking |
| `core_question` | Why do teams build the thing that was asked for? |
| `core_insight` | A request is a clue, not a specification |
| `premise_protagonist` | `maya` — must exist in `cast_members` |
| `premise_situation` | Ships a literal feature request, it flops, learns to ask why |
| `arc_type` | `failure_recovery` |
| `difficulty` | L200 |
| `concepts` | first-principles · assumption · mechanism |

`premise_situation` is the load-bearing line. It is what a human reads to approve or reject, and it is what the dedup check compares against every other lesson (R3.2).

### R1.2 — Concept and situation are different things

A lesson teaches a **concept** and dramatises a **situation**. Two lessons may legitimately share a concept at different depths — Volume IX revisiting incentives is not a duplicate of Volume I. Two lessons sharing a *situation* is almost always a mistake, and it is the thing a learner notices.

This inverts the old prose-era problem. That model worried about reusing an anecdote (Descartes twice); a story curriculum worries about reusing a *setup*.

---

## Part 2 · The style corpus

### R2.1 — What the existing material is for

Volume I's lesson titles establish a voice — concrete and evocative ("The Bridge Nobody Crossed", "The Workaround Principle") rather than generic ("Introduction to User Observation"). New premises must match it.

### R2.2 — Distilled once, not re-read

Rather than pasting samples into every call, distil them **once** into a compact style guide (~400 tokens) covering title conventions, how difficulty ramps across a module, and how a module's lessons relate to each other. Store as a file; it becomes a stable, cacheable prefix on every authoring call.

---

## Part 3 · Authoring, one volume at a time

### R3.1 — Phase A: module structure *(1 call per volume)*

Module names for Volumes II–IX are a **starting proposal, not fixed**. Phase A reviews a volume's module list against its stated outcome and the curriculum authored so far, proposing additions, splits, merges or reordering where it finds gaps or overlap. Output: a module list with a core question each and a one-line rationale for any change.

Written as `review_status = 'draft'`. **You approve module structure before any premise is written** — otherwise premises get authored against a structure that then moves.

### R3.2 — Phase B: premises *(1 call per module)*

Each approved module expands into its lessons — roughly 5 premises per call.

Per-module rather than per-volume for three reasons: quality holds better over 5 premises than 70; the prompt prefix is identical across a volume's calls, so **prompt caching** applies from the second onward; and a bad module regenerates without touching the rest.

### R3.3 — What the prompt carries

| Injected | Size | Purpose |
|---|---|---|
| Style guide (R2.2) | ~400 tok | Voice |
| Cast roster | ~200 tok | Who may be cast as protagonist |
| Arc type list + recent arcs used | ~100 tok | Rotation (R4.1) |
| **Situation index** — one line per existing lesson | ~1.5k tok | The dedup payload |
| Concept index | ~500 tok | Don't re-teach as new |
| Module context: title, core question, difficulty | small | What this module is for |

The situation index is the only part that grows, and it grows one short line per lesson. At 2,000 lessons it is still bounded — and the *exhaustive* check happens in code afterward (R4.2), so the prompt only needs enough context to avoid the obvious collisions.

---

## Part 4 · Variety and dedup, handled in code

### R4.1 — Arc rotation

The six arcs are `failure_recovery · investigation · two_paths · historical · teardown · dilemma`.

**Rule:** a module's premises must not repeat an arc within four consecutive lessons. The app enforces this by passing the recent-arc list as a constraint and rejecting output that violates it — not by asking nicely.

Arc rotation is what stops 2,000 stories feeling identical. It replaces the prose era's tone rotation, which only ever produced variations of the same essay.

### R4.2 — Situation collision check *(zero tokens)*

Each new `premise_situation` is compared against every existing one. Normalised string similarity first (free), then a shared-concept check. Anything above threshold is **flagged for human review**, not auto-rejected — near-misses are sometimes deliberate.

### R4.3 — Concept overlap is often legitimate

Concept overlap between lessons **more than one difficulty level apart** is presumptively legitimate deepening, and is surfaced with that context rather than treated as an error. Overlap at the same level is flagged.

### R4.4 — Targeted regeneration

A collision regenerates **only the offending premise**, naming the conflict. Max 2 attempts, then it surfaces in review with the clash shown for a human to resolve.

---

## Part 5 · Review

### R5.1 — Nothing goes live unreviewed

Modules and lessons land as `draft`. Learners only ever see approved modules and published lessons — enforced in the RLS policies in `db/01-schema.sql`, not in application code, so a bug cannot leak unreviewed curriculum into someone's path.

**Watch out:** seeded modules default to `draft`. A module left unapproved is invisible to every learner, which looks like a data-loading bug and isn't.

### R5.2 — Review surface

Handled by [M9](M9-cms.md). Per premise it shows: title, core question, core insight, protagonist, situation, arc, difficulty, concepts, and any flagged collisions. Actions: approve · edit then approve · reject and regenerate.

### R5.3 — Granularity

Per premise. A module's five can be approved individually — rejecting one does not block the other four.

---

## Part 6 · An open-ended curriculum

### R6.1 — There is no fixed total

Earlier versions of this spec named 792, then 640, then "~580 remaining". All retired. The story format makes lessons shorter, so there are more of them — see the canonical figures in [ARCHITECTURE.md](ARCHITECTURE.md).

### R6.2 — Two ways a lesson gets created

| Route | Path |
|---|---|
| **Planned** | Volume → module → Phase A → Phase B → premise → review |
| **Captured** | Idea inbox ([M9](M9-cms.md)) → premise → review |

Captured lessons skip the module tree entirely — `lessons.module_id` is nullable for exactly this. They still pass the same collision checks and the same review gate. A good idea found on a Tuesday should not have to wait for a volume to be planned around it.

### R6.3 — Backfilling Volume I

Volume I's existing lessons have titles and difficulty but no premise. They run through Phase B in **backfill mode**: titles held fixed, only the missing fields generated. This must happen **before** Volume II is authored, because it seeds the situation index everything later dedups against.

---

## What Milestone 6 produces

| Output | Mechanism | Used next by |
|---|---|---|
| Style guide | Distilled once from existing material | Every authoring call |
| Module structures | Phase A, 1 call per volume, human-approved | Phase B |
| Approved premises | Phase B, 1 call per module | [M2](M2-generation-engine.md) turns each into frames |
| Situation index | `lessons.premise_situation` | Dedup for every later premise |

## Decisions (locked)

| Decision | Value |
|---|---|
| Review unit | **The premise** — one line, approved before any frame or artwork exists |
| Cadence | One volume at a time; Phase A (structure) then Phase B (premises) |
| Call granularity | 1 per module, ~5 premises |
| Module structure | AI may propose changes; you approve before premises are written |
| Arc rotation | No repeat within 4 consecutive lessons, enforced in code |
| Dedup | **Situation-level**, checked exhaustively in code |
| Concept overlap | >1 difficulty level apart = legitimate deepening, flagged not rejected |
| Curriculum size | Open-ended |
| Volume I | Backfilled first — it seeds the situation index |
| Model | `claude-sonnet-5` |

## How it connects

```
M7  cast roster must exist — a premise names a protagonist
      ↓
M6  distil style guide (once)
    backfill Volume I premises → seeds the situation index
      ↓
    per volume:
      Phase A  propose module structure   → YOU APPROVE
      Phase B  premises, 1 call per module
               → code checks arc rotation + situation collisions
               → regenerate only what clashes (max 2)
               → YOU APPROVE each premise
      ↓
M2  turns an approved premise into frames
M9  is the surface all of this happens in
```

M6 is the front half of authoring. M2 cannot write a story without knowing whose story it is, and this is where that gets decided — cheaply, and by a human.

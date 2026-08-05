# Milestone 4 — Supporting Features & Phase 2 Roadmap

## Goal

Everything that makes the platform worth coming back to over weeks and months, but that isn't required for the very first lesson to work: spaced-repetition revision cards, a journal, a simple knowledge graph, and profile/settings. These build directly on tables already defined in M1 and on the revision cards already created as a side effect of M3's lesson-completion flow. This milestone closes with a brief, deliberately un-specced look at Phase 2 — features the original brief explicitly defers.

*Why this matters if you're new to this:* none of this needs to exist for you to test whether the core idea works (that's M3). Build and test M1–M3 first. Come back to this milestone once the core loop is proven.

> **Note:** this file specs what each feature shows and does (data, scheduling, behavior). For how these screens should actually look and feel — palette, typography, layout, and interaction — see **[M5 — Design System](M5-design-system.md)**.

---

## Part 1 · Revision Cards

### R1.1 — Where cards come from

**2 cards per lesson** (ARCHITECTURE's canonical figure). They are authored with the lesson, reviewed with it, and published with it — they live on the published lesson record, not in a per-learner generation response. On completion (see [M3](M3-core-loop.md) R3.3), two `revision_cards` rows are copied out of that record for the learner, giving each person their own SM-2 state over identical card text.

This milestone specs the *review* experience, not the authoring — [M2](M2-generation-engine.md) R4.4 writes the cards, [M9](M9-cms.md) is where they are reviewed before publish. That is a real gain over the old arrangement: a card that reads badly is caught once, by a human, rather than being silently generated for every learner.

### R1.2 — Spaced repetition scheduling

Uses the SM-2 algorithm (the same one Anki uses) via the `ease_factor`, `interval`, `repetitions` fields already in the `revision_cards` table (M1):
- On each review, the learner rates recall difficulty (e.g. Again / Hard / Good / Easy)
- The app recalculates `ease_factor`, `interval`, and the next `next_review_date` using the standard SM-2 formula
- Cards with `next_review_date <= today` are what the dashboard's "due count" (M3 R2.1) is counting

### R1.3 — Review UI

Flip-card interaction: front shown first, tap/click to reveal back, then rate difficulty. Simple, no need for anything elaborate.

---

## Part 2 · Journal

### R2.1 — Entry types

`reflection`, `prediction`, `decision`, `observation` (matches the `Journal.entry_type` enum from M1). A learner can create entries manually (not just from a lesson) — `lesson_id` is nullable specifically to support this.

### R2.2 — Tagging & search

Entries tagged by `lesson_id` when they originate from a lesson's reflection response; free-text search across `content`.

---

## Part 3 · Knowledge Graph (simple)

### R3.1 — What it visualizes

Nodes = concepts (from `concept_tracker.concept_name`, per user); edges = `knowledge_graph` rows connecting `concept_a` to `concept_b` with a `relationship` label.

**The old open question is resolved.** It asked whether the AI proposes connections "during generation" — but there is no runtime generation any more, so the question dissolves along with it.

A lesson carries a **graph fragment**: a small set of concept edges authored alongside the lesson and published with it. Fragments are **shared** — Lesson 4 adds the same concepts and the same connections for everyone (see ARCHITECTURE, *Shared vs per-learner*).

A learner's graph is then a **filter, not a generation**: the union of fragments from lessons they have completed. Nothing is computed per person beyond that set operation.

Two things follow, and both are why this is the right call:
- It is **cheaper** — one authored fragment serves every learner, instead of an inference pass per person.
- It is **reviewable** — a wrong edge is caught in the CMS next to the lesson that introduced it ([M9](M9-cms.md)), the same review gate the frames pass through.

**Shape.** The reference material presents these as **hierarchies rooted at a top concept**, not free-form webs. The flat `concept_a` / `concept_b` table stores that fine — read each row as a parent → child edge and the tree falls out. No schema change is needed; the convention is just that `concept_a` is the parent.

### R3.2 — Display

A simple node-link diagram — no need for anything more sophisticated than what a basic graph-visualization library provides. Since fragments are hierarchical, a layout that respects a root reads better than a free-floating force graph.

---

## Part 4 · Profile / Settings

### R4.1 — What's editable

`learning_preferences` — the same fields set during onboarding ([M3](M3-core-loop.md) R1.2). The old promise that editing these "changes what M2 reads on the next lesson generation" is no longer true, and should not be implied in the UI: **lesson content is identical for every learner**. Preferences now affect only **pacing and scheduling** — how many lessons a week the app suggests, how aggressively the review queue fills, how much is surfaced at once.

`pace` and `depth` both have real consumers in that. **`tone` may not have one at all** — it existed to steer per-learner writing, and the schema comment is already down to `{ pace, depth }`. Either repurpose it or remove it; do not leave a control on the settings page that changes nothing.

---

## What Milestone 4 produces

| Output | Mechanism | Used next by |
|---|---|---|
| Revision review flow | SM-2 scheduling on existing `revision_cards` table | Dashboard due-count (M3), learner's daily review habit |
| Journal | Entry types + tagging + search | Learner's own reference; no downstream dependency |
| Knowledge graph | Node-link viz over shared, published graph fragments filtered by completion | Learner's own reference |
| Profile/Settings | Edits `learning_preferences` | Pacing and scheduling only — no effect on content |

## Decisions (locked)

| Decision | Value |
|---|---|
| Spaced repetition algorithm | SM-2 (standard, well-documented, free to implement — no paid service needed) |
| Revision cards | **2 per lesson**, authored and published with it, copied to the learner on completion |
| Journal entries | Can exist independent of a lesson (`lesson_id` nullable) |
| Knowledge graph population | **Resolved** — fragments authored and published with the lesson, shared across learners |
| A learner's graph | **Derived** — a filter over fragments from completed lessons, not generated per person |
| Graph shape | Hierarchies rooted at a top concept, stored as parent → child rows in the flat edge table |
| Preference changes | Affect pacing and scheduling only; lesson content is identical for everyone |

## How it connects

```
M1 (revision_cards, journal, knowledge_graph, concept_tracker schemas)
M2 (authors 2 revision cards + a concept graph fragment per lesson)
M9 (both reviewed and published alongside the frames)
M3 (completion copies 2 cards to the learner; dashboard shows due count)
      → M4: Review flow (SM-2) reschedules cards
            Journal captures reflections/predictions/decisions/observations
            Knowledge graph = published fragments ∩ lessons you completed
            Profile/Settings edits pacing and scheduling
```

---

## Phase 2 — Not specced here (deferred, per the original brief)

These are named in the brief as later-phase features. They are **not** broken into requirements in this spec kit — listed here only so the roadmap isn't lost:

- **Crossroads** — synthesis check-in every 5 lessons, AI compares learning across recent lessons
- **Integration Sprints** — larger synthesis exercise every ~50 lessons
- **Assessment challenges** — scenario-based, AI-evaluated. Note this now partly overlaps the `quiz` frame kind, which already exists and already gates completion (M3 R3.3). What is left for Phase 2 is the *open-ended, AI-evaluated* half, not assessment as such.
- **Publishing drafts** — auto-generate a LinkedIn essay from lesson content
- **Community features** — shared reflections, discussion
- **Module capstones**

Each of these would need its own milestone (M5+) with the same requirement/decision/connects format once M1–M4 are built and working.

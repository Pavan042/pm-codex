# Milestone 2 — Shot List Generation

> **Read [ARCHITECTURE.md](ARCHITECTURE.md) first** — it defines frame kinds, arc types, and the canonical figures. This file covers only how one lesson's frames get written.

> **Revision history.** v1 assumed ~2,000-word prose lessons. v2 grew to ~7,000 words and 18 artifacts after a reference lesson arrived — that reference turned out to be the *symptom* of the original failure, not the target. v3 was a ~1,200-word typed-block sequence. **v4 (this)** generates a shot list for a short illustrated story, once, at authoring time.

## Goal

Turn an approved **premise** into an ordered list of **frames**: who is on screen, in what mood, what they say, how the Judgment meter moves, and what the cards contain.

*Why this matters if you're new to this:* the model here is a scriptwriter, not a runtime component. It runs when **you** author a lesson in the CMS, never when a learner opens one. Nothing it produces reaches anyone until you have read it and pressed publish.

---

## Part 1 · Input: an approved premise

### R1.1 — What arrives

From [M6](M6-curriculum-authoring.md), already reviewed and approved by a human:

| Field | Example |
|---|---|
| `title` | First Principles Thinking |
| `core_question` | Why do teams build the thing that was asked for? |
| `core_insight` | A request is a clue, not a specification |
| `premise_protagonist` | `maya` |
| `premise_situation` | Ships a literal feature request, it flops, learns to ask why |
| `arc_type` | `failure_recovery` |
| `difficulty`, `concepts` | L200 · first-principles, assumption, mechanism |

The premise is the review gate. Approving one line is far cheaper than reading sixteen generated frames to discover the premise was wrong.

### R1.2 — Casting is constrained, not invented

The prompt carries the **full cast roster** (~10 characters: key, name, role, available moods) and a **scene index** (~30 scenes: key, title, tags). The model may only reference what is on those lists.

This is the load-bearing constraint in the whole system. Let the model invent "a rooftop bar in Lisbon at dusk" and you have no photograph, no cutout, and nothing to render. Both lists are small enough to send whole — roughly 600 tokens — and they are identical across every lesson, so they cache.

---

## Part 2 · Prompt assembly

Three parts, assembled in code. The first two are stable and cacheable.

### R2.1 — System prompt *(fixed, cached)*

Teaching philosophy, the frame vocabulary, the hard rule that only listed kinds may be emitted, and the voice guide.

**Voice** — carried over from the prose era, still correct and still the thing that makes it readable: short lines, one thought at a time, real named people and companies over hypotheticals, a question then its answer. Two additions for dialogue:

- **Bubbles are speech, not prose.** A character says one thing. ≤ 140 characters. If it needs two sentences it is probably two bubbles, or a narration box.
- **Vary the rhythm.** The failure mode of the earlier version was that *every* line was a short standalone line, which becomes its own kind of monotony. Some frames breathe; some land hard.

### R2.2 — Arc template *(per lesson, cached by arc type)*

The chosen `arc_type` supplies a beat structure — for `failure_recovery`: setup → the wrong call → consequence → the meter drops → the principle card → the better question → recovery → the framework → resolution. The model fills the beats; it does not choose them.

### R2.3 — Lesson context *(dynamic)*

| Injected | Source | Purpose |
|---|---|---|
| The premise (R1.1) | `lessons` | What the story is |
| Cast roster + scene index | `cast_members`, `cast_poses`, `scenes` | What may be cast and where |
| Previous 2 lessons: titles + core insights | `lessons` | Lets a story reference what came before |
| Situation index — recent premises, capped ~80 | `lessons.premise_situation` | Stops two lessons both being "stakeholder asks for the wrong feature" |
| Concept exclusions | `lessons.concepts` | Don't re-teach as new |
| Framework index (names only) | `frameworks` | **Cite, don't reinvent** — the Principle Ladder is referenced later, never re-derived under a new name |

### R2.4 — Why situation dedup matters more than story dedup

The prose model needed a story-exclusion list running to thousands of anecdotes. A story-shaped curriculum has a different failure mode: not reusing Dyson twice, but writing the same *situation* twice — two lessons where a PM builds the wrong feature and learns to ask why. That is far more noticeable to a learner and far harder to spot mechanically. The situation index is small (one line per lesson) and bounded, and the real check happens in code (R4.2).

---

## Part 3 · Output contract

### R3.1 — Shape

One call, ~800 output tokens. Field names match `lesson_frames` and `frame_cast` so the response stores without transformation.

```json
{
  "frames": [
    { "ordinal": 1, "kind": "title",
      "payload": { "kicker": "Volume I · Module 1 · Lesson 4",
                   "title": "First Principles Thinking" } },

    { "ordinal": 2, "kind": "panel", "scene": "office-openplan", "meter": 0,
      "narration": "Maya has been a PM for three years. This is a Tuesday.",
      "cast": [{ "member": "maya", "mood": "neutral", "position": "left" }],
      "bubbles": [] },

    { "ordinal": 3, "kind": "panel", "scene": "office-openplan", "meter": 0,
      "cast": [{ "member": "maya", "mood": "neutral", "position": "left" },
               { "member": "sam",  "mood": "happy",   "position": "right" }],
      "bubbles": [{ "speaker": "sam", "kind": "speech",
                    "text": "Our biggest client wants dark mode. They asked twice." }] },

    { "ordinal": 8, "kind": "principle", "scene": "dashboard", "meter": -15,
      "payload": { "title": "A request is a clue, not a specification",
                   "body": ["...", "..."] } },

    { "ordinal": 12, "kind": "quiz", "scene": "call", "meter": 5,
      "payload": { "question": "What problem is Maya actually looking at?",
                   "options": [
                     { "key": "A", "label": "...", "correct": false, "feedback": "..." },
                     { "key": "B", "label": "...", "correct": true,  "feedback": "..." }
                   ] } }
  ],
  "revision_cards": [{ "front": "...", "back": "..." }],
  "meta": {
    "concepts_introduced": ["first-principles", "assumption", "mechanism"],
    "frameworks_used":     ["The Principle Ladder v1.0"],
    "situation_summary":   "PM ships a literal feature request, it flops, learns to ask why"
  }
}
```

`meta` is not decoration — it feeds the memory layer and is what makes lesson 400 aware of lesson 4.

### R3.2 — What is *not* generated here

Interview answers, teaching scripts, portfolio artifacts, publishing drafts. Those are **derived assets** with their own on-request endpoint (see [ARCHITECTURE.md](ARCHITECTURE.md)). Stapling them to every lesson is what turned the original into homework.

Images are also not generated here — [M7](M7-image-pipeline.md) owns that, and it runs after the frames are approved.

---

## Part 4 · Validation

All in code, after the response, at zero token cost.

### R4.1 — Structural

1. Every `kind` is in the frame vocabulary — **unknown kinds fail**, no rendering fallback
2. Every `scene` key exists in `scenes`; every `member` key exists in `cast_members`
3. Every `(member, mood)` pair exists in `cast_poses` — a mood with no artwork cannot render
4. `position` ∈ `left · mid · right · corner`, and no two cast members share one
5. Bubble text ≤ 140 chars; narration ≤ 200 chars — **over-length is rejected**, not trimmed
6. Frame count within 12–20; `ordinal` contiguous from 1
7. `meter` within −20…20, and it moves at least twice (a flat meter means the story has no turn)
8. Payload matches the schema for its kind; quizzes have exactly one `correct: true`

### R4.2 — Collision checks

`meta.situation_summary` is compared against every existing premise, and `concepts_introduced` against the concept index. Both are set operations — free, regardless of how large the curriculum grows.

Concept overlap more than one difficulty level apart is treated as **legitimate deepening**, not repetition: Volume IX revisiting "incentives" is not a duplicate of Volume I. Situation overlap is always flagged for a human.

### R4.3 — Targeted regeneration

A failure regenerates **only the offending frame**, with the conflict named. Max 2 attempts, then the lesson surfaces in review with the problem flagged rather than silently retrying.

Because frames are individually addressable rows, one bad frame never costs a whole lesson — and the same path serves the CMS's "regenerate this frame" button ([M9](M9-cms.md)).

### R4.4 — Write-back

On approval: concepts, frameworks and the situation summary go to their indexes, and 2 revision cards are created.

---

## Part 5 · Failure and idempotency

### R5.1 — Failure

One automatic retry on a malformed response. A second failure surfaces an error in the CMS and stores nothing partial. Nothing here is learner-facing — a failed generation is an authoring inconvenience, not an outage.

### R5.2 — Regeneration is explicit

Frames are never regenerated automatically. Regenerating a **published** lesson creates a new draft revision rather than mutating what learners are currently reading.

---

## What Milestone 2 produces

| Output | Mechanism | Used next by |
|---|---|---|
| A lesson's frames | One Claude call against an arc template | M7 illustrates them; M9 reviews and publishes; M5 renders them |
| Revision cards | 2 per lesson, generated alongside | M4's spaced repetition |
| Memory write-back | Concepts, frameworks, situation summary | Every subsequent generation |
| Validation layer | Vocabulary, casting, length, arc shape — all in code | Guarantees the renderer can always draw what is stored |

## Decisions (locked)

| Decision | Value |
|---|---|
| When it runs | **Authoring time only.** Never on a learner request. |
| Calls per lesson | 1, ~800 output tokens |
| Output | Ordered frames, closed `kind` vocabulary |
| Casting | Constrained to existing `cast_members` + `scenes`; unknown keys fail validation |
| Arc structure | Chosen by the premise, not the model |
| Length | **Enforced in validation**, not requested in the prompt |
| Dedup | **Situation-level**, checked in code against all prior premises |
| Frameworks | Cited and reused, never reinvented |
| Regeneration | Per frame, max 2 automatic attempts; republishing creates a new draft |
| Model | `claude-sonnet-5` |

## How it connects

```
M7  cast roster · pose sheets · scene library   ← must exist first
M6  approved premise (protagonist, situation, arc type)
      ↓
M2  one call: voice guide + arc template + premise
      + cast roster + scene index + situation/concept/framework indexes
      ↓
CODE validates: kinds · casting · lengths · arc shape · collisions   ← free
      → bad frame? regenerate just that frame (max 2)
      ↓
    write lesson_frames + frame_cast (status stays 'draft')
      ↓
M7  illustrates any frames needing new artwork
M9  you review, edit, publish
      ↓
M5  renders  ·  M4 schedules the cards
```

M2 is deliberately small. Which lesson comes next, who exists, where scenes are set, how long a bubble may be, what has already been said — all of that lives in the app, which is precisely where the original chat-based version failed to put it.

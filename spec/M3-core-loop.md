# Milestone 3 — The Core Learning Loop

## Goal

Define the actual path a learner walks through the app: sign up → answer onboarding questions → land on a dashboard → open a lesson → advance through its frames → answer what the deck asks → mark it complete → see the next lesson unlocked. This is the smallest possible version of the product that proves the whole idea works end-to-end, using M1's seeded Volume I / Module 1 lessons.

> **No model runs here.** Lessons are authored once and published ([M2](M2-generation-engine.md), [M9](M9-cms.md)); the read path is a fetch of published frames. See the *Two flows, not one* section of [ARCHITECTURE.md](ARCHITECTURE.md). Everything in this file is the **reading** flow.

*Why this matters if you're new to this:* this milestone is deliberately just the "spine" of the product — onboarding, dashboard, lesson page. Revision cards, journal, and the knowledge graph (M4) make the product *stickier* over time, but none of them matter if this core loop doesn't work first. Building and testing this loop end-to-end (per the brief's own "Getting Started" step 7) is the first real milestone worth demoing.

> **Note:** this file specs what each page shows and does (data, states, transitions). For how these pages should actually look and feel — palette, typography, layout, and interaction — see **[M5 — Design System](M5-design-system.md)**.

---

## Part 1 · Onboarding

### R1.1 — The 5 questions

From the brief: PM experience level, areas of interest, learning pace, why they're here, and one more the brief leaves open (recommend: preferred learning tone, feeding directly into `learning_preferences.tone`).

> **`tone` has lost its consumer.** It existed to steer per-learner generation. Content is now identical for everyone, so nothing reads it — the schema's `learning_preferences` comment is already down to `{ pace, depth }`. Two honest options: **repurpose** it as a pacing/scheduling signal (how much nudging, how dense a review queue), or **drop the question** and replace the fifth slot with something the app actually acts on. Do not ship it as a setting that silently changes nothing.

### R1.2 — What happens with the answers

Stored as raw JSON in `users.onboarding_answers`, and the pace-relevant answers are also written into `users.learning_preferences` in the structured `{ pace, depth }` shape M4's scheduling reads from.

### R1.3 — What happens after onboarding

The user's `current_volume`, `current_module`, `current_lesson` are initialized to Volume I / Module 1 / Lesson 1. Note that "available" is not a stored flag — per the schema footer, a learner's status is derived from `user_progress`, and Lesson 1 is available because no previous lesson exists to gate it. `lessons.status = 'published'` is a separate, curriculum-wide fact.

---

## Part 2 · Dashboard

### R2.1 — What it shows

- Current position (Volume/Module/Lesson title)
- Progress bar (completed lessons ÷ total lessons in current module)
- Streak (consecutive days with at least one `UserProgress.completed_at`)
- "Next lesson" card — links straight into the lesson page for `current_lesson`
- Revision cards due count (a simple `count(*) where next_review_date <= today` — the review flow itself belongs to M4, this page just surfaces the number)

### R2.2 — Data it reads

`User` (current position, preferences), `UserProgress` (for progress bar and streak calculation), `RevisionCard` (for the due count).

---

## Part 3 · Lesson Page

### R3.1 — Rendering the deck

A lesson is not a page you scroll. It is an ordered array of frames from `lesson_frames`, rendered **one screen at a time**, in `ordinal` order. The renderer itself — how a frame is drawn per `kind` — belongs to [M5](M5-design-system.md); this requirement covers only the shell around it.

- **Advance**: click or tap anywhere in the advance zone, `→` / `Space`, or swipe left. **Back**: `←` or swipe right. Back is always allowed; forward is blocked on an unanswered `quiz` frame (per ARCHITECTURE's frame table).
- **Frame counter** — "7 / 16" — plus a thin progress bar. The learner should always know how much is left; this is what a deck owes the reader in place of a scrollbar.
- **Difficulty badge** from `lessons.difficulty`.
- **Duration** is stated, not computed: 4–6 minutes, per ARCHITECTURE's canonical figures. There is no `lesson_body` and no word count to divide.

### R3.2 — Resume position

`user_progress.last_frame_ordinal` is written as the learner advances (debounced — this is a cheap upsert, not a write per keystroke). Re-opening a lesson mid-deck returns to that frame rather than frame 1, with a quiet "start over" affordance.

A 16-frame deck is long enough that losing your place is a real cost, and short enough that resuming mid-story still makes sense.

### R3.3 — The "Mark Complete" gate

The gate survives, and it is stronger than it was. Under the prose model the only check was "did you type a reflection". A deck can ask several times — `quiz` frames test whether the learner followed the turn, `framework` frames make them fill something in — so the brief's problem #4 ("content generated at learners but never checked if their thinking changed") is now answered by the content itself, not just by a textarea at the bottom.

Mark Complete is disabled until:
1. Every `quiz` frame in the deck has a recorded answer, and
2. The reflection response is non-empty.

On click:
- Writes `user_progress.reflection_response`, `self_rating`, `completed_at = now()`, `last_frame_ordinal` = final frame
- Creates 2 revision cards from the published lesson record (see [M4](M4-supporting-features.md) R1.1)

**Two corrections to the old wording.** There is no `Lesson.status = completed` to update — `lessons.status` is the *publish* state and is identical for every learner; completion is derived from the `user_progress` row (schema footer). And nothing "flips the next lesson from locked to available" either: availability is derived the same way, so writing `completed_at` *is* the unlock.

Learner answers go to **`lesson_responses`**, one row per `(user_id, frame_id)`, `value` holding `{ "choice": "B" }` or `{ "text": "..." }`. The single `user_progress.exercise_response` column is gone — one scalar cannot hold a deck that asks four times. Write each response when the frame is answered, not in a batch at the end, so a learner who abandons mid-deck keeps what they did.

### R3.4 — States

- **Loading**: a fetch of published frames plus the first frame's images — no model call is involved (see Part 4)
- **Ready**: frames returned, render frame by frame
- **Error**: the fetch failed, or the lesson is not `published` — show a retry button and never a blank deck. This is a network/permission error, not a generation error. Regeneration and retry ([M2](M2-generation-engine.md) R5.2 — this file previously miscited R5.1) are authoring-side concerns the learner never sees.

---

## Part 4 · Loading and performance

### R4.1 — How a lesson loads

Two reads, both of shared published data:

1. `lesson_frames` for the lesson, ordered by `ordinal`, joined to `frame_cast`, `scenes` and `cast_poses` for the artwork each frame needs — one round trip, indexed by `idx_frames_lesson`.
2. `user_progress` and `lesson_responses` for this learner, to restore the resume position (R3.2) and any answers already given.

The first read is **identical for every learner**, which is the whole point: it is cacheable at the edge, safe to put behind a CDN, and safe to keep in a service worker for offline reading. The second is per-learner and small. Do not merge them into one query — that would make the cacheable half uncacheable.

### R4.2 — Budget: time to first frame

The old budget ("<3s for parse+store+render after the API response") described a pipeline that no longer exists. The meaningful number now is **time to first frame** — page open to the `title` frame being fully drawn, artwork included. Target **under 2 seconds** on a normal connection; the deck data itself should arrive in well under 500 ms once cached.

### R4.3 — Images are the performance problem now

Roughly 16 frames per lesson, each with a background photograph and one or more character cutouts. That, not token latency, is what will make a lesson feel slow.

- **Preload the next frame's images** while the current one is on screen, one frame ahead. Preloading the whole deck up front trades a fast first frame for a slow one, which is the wrong trade.
- Scenes and poses repeat heavily across frames and across lessons, so the browser cache does most of the work after the first few lessons — that reuse is the same economic argument [M7](M7-image-pipeline.md) makes about production cost, applied to bandwidth.
- Serve responsive, modern-format images with explicit dimensions so advancing a frame never reflows the layout.
- A frame whose artwork has not arrived yet still renders — text and bubbles first, image behind. A missing photograph must never block the story.

---

## What Milestone 3 produces

| Output | Mechanism | Used next by |
|---|---|---|
| Onboarding flow spec | 5 questions → `users.onboarding_answers` + `learning_preferences` | M4 (Profile/Settings edits the same fields; scheduling reads `pace`) |
| Dashboard spec | Position, progress, streak, next lesson, revision-due count | The learner's home screen after every login |
| Lesson deck shell | Frame-by-frame advance, counter, resume, Mark Complete gate, 3 states | M5 (draws each frame inside this shell), M4 (revision cards created on completion) |
| Interaction capture | `lesson_responses`, one row per answered frame | M4's review scheduling; the evidence that thinking was checked |
| Load path + budget | Cacheable frame fetch, next-frame image preload, time-to-first-frame | M5 (renderer), M7 (image sizing and formats) |

## Decisions (locked)

| Decision | Value |
|---|---|
| Onboarding questions | 5, per the brief (experience, interests, pace, motivation, + one open — see R1.1 on `tone`) |
| Lesson unlock rule | Sequential — completing lesson N unlocks lesson N+1 |
| Learner status | **Derived** from `user_progress`, never stored on `lessons` |
| Navigation | One frame per screen; click / arrow keys / swipe; back always allowed, forward blocked on an unanswered quiz |
| Duration shown | 4–6 min, from ARCHITECTURE's canonical figures — stated, not computed |
| Resume | `user_progress.last_frame_ordinal`, written as the learner advances |
| Mark Complete gate | All `quiz` frames answered **and** non-empty `reflection_response` |
| Response storage | `lesson_responses`, keyed by frame — not a single column |
| Performance budget | **Time to first frame < 2s**; images, not tokens, are the constraint |
| Revision card creation | Automatic on completion, 2 per lesson, from the published lesson record |

## How it connects

```
M1 (users, lessons, lesson_frames, user_progress, lesson_responses)
M2 + M9 (lesson authored, reviewed, PUBLISHED — before any learner arrives)
      → M3: Onboarding → Dashboard → Lesson deck
            (page load → fetch published frames + progress → render frame 1,
             preload frame 2 → advance → answers to lesson_responses)
            → Mark Complete → user_progress written (completion IS the unlock),
              2 revision cards created
      → M5: draws each frame kind inside this shell
      → M4: cards get reviewed; Journal/KnowledgeGraph are separate surfaces
            a learner visits from the dashboard
```

M3 is the proof that the whole system works together — this is what gets tested end-to-end with the 5 seeded Volume I / Module 1 lessons before anything else gets built. Note what is *not* in that diagram: no model call anywhere on the learner's path.

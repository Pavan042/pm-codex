# System Architecture

The milestone files describe *what to build, in what order*. This describes *how the pieces fit* — read it before any of them.

> **v3.** v1 assumed prose lessons generated per learner. v2 introduced a typed-block vocabulary. Both are retired. A lesson is now a **short illustrated story**, authored once and published — validated by `prototype/lesson-story.html`.

---

## The one idea the whole system rests on

> **Anything reusable is data the app owns. Only the writing is generated.**

Cast, scenes, premises, frameworks — these have production cost and continuity value, so they live in the database and a human approves them. Shot lists, speech bubbles, narration and meter values are just writing, so a model produces them.

The consequence that matters: **the AI can only cast characters that exist and set scenes that exist.** It cannot invent "a rooftop bar in Lisbon at dusk", because there is no photograph and no cutout. The same discipline that keeps a vocabulary closed keeps the asset library finite.

The original curriculum failed as a chat experience for four reasons, and each is an app-layer problem in content-layer clothing:

| Failure | Real cause | Solved by |
|---|---|---|
| AI forgot after ~15 lessons | State lived in the context window | Memory layer — indexes in Postgres |
| 16 artifacts per lesson = homework | Everything revealed at once | Progressive reveal + derived-on-request assets |
| Every lesson read the same | Structure was fixed; only words varied | Arc types, and a cast that carries continuity |
| Never checked if thinking changed | Content was one-directional | Interaction layer — quiz and framework frames |

---

## Canonical figures

Stated **once, here**. Everywhere else references this table rather than restating a number.

| | Value |
|---|---|
| Curriculum size | **Open-ended**, ~2,000 target. There is no fixed total. |
| Frames per lesson | 12–20, ~16 typical |
| Duration | 4–6 minutes |
| Speech bubble | ≤ 140 characters |
| Narration box | ≤ 200 characters |
| Revision cards | **2** per lesson |
| Generation cost per learner | **Zero** — content is published, not generated on read |
| Authoring cost per lesson | ~800 output tokens + image generation |

---

## Six layers

```
┌─────────────────────────────────────────────────────────┐
│ 1 · CURRICULUM     shared · human-approved              │
│    volumes → modules → lessons (premise, arc type)      │
│    Lessons may sit outside the tree — the idea inbox    │
├─────────────────────────────────────────────────────────┤
│ 2 · CONTENT        shared · AI-drafted, human-published │
│    lesson = an ordered array of FRAMES                  │
│    + the asset libraries frames draw on:                │
│      scenes (photographs) · cast (characters + poses)   │
├─────────────────────────────────────────────────────────┤
│ 3 · INTERACTION    per-learner · learner-authored       │
│    quiz answers, framework inputs, reflections —        │
│    keyed to the frame that asked                        │
├─────────────────────────────────────────────────────────┤
│ 4 · MEMORY         per-learner + global                 │
│    concept index · situation index · framework index    │
├─────────────────────────────────────────────────────────┤
│ 5 · SCHEDULING     per-learner                          │
│    spaced repetition, pacing, what surfaces when        │
├─────────────────────────────────────────────────────────┤
│ 6 · PRESENTATION   shared                               │
│    the frame renderer — scene, cast, bubbles, meter,    │
│    cards, transitions                                   │
└─────────────────────────────────────────────────────────┘
```

Layer 2 changed the most: it used to be per-learner text generated on first read; it is now shared published content plus the asset libraries behind it. Layer 3 is easy to miss and is the differentiator — it is what makes a lesson a conversation instead of a page.

---

## Frames: the shared vocabulary

A lesson is not prose and not a block list. It is an **ordered array of frames**. One frame is one screen.

The same vocabulary is consumed by four things, which is why it must be closed and versioned:

```
AI output → schema validation → Postgres → the frame renderer
```

**The set is fixed. An unknown `kind` is a validation failure, not a rendering fallback** — otherwise the model invents frames the app cannot draw. This rule is also a security control: see [M8](M8-security.md) R3.2.

### Frame kinds v1

| Kind | Carries | Renders as |
|---|---|---|
| `title` | kicker, title, duration | Opening plate with the protagonist |
| `panel` | scene, cast, bubbles, narration | The core storytelling frame |
| `device` | scene, one cast member, a screen mock | Character reacting to a product or dashboard |
| `principle` | title, body, citation | Full-screen card, scene dims behind it |
| `framework` | name, version, rungs/rows | Full-screen card, stepped through one row at a time |
| `quiz` | question, options, feedback per option | Full-screen card; must be answered before advancing |
| `lookahead` | text | Closing tease into the next lesson |

Cards are frames, so a lesson stays a single ordered sequence — no separate "deliverables" section, no second reading mode.

Every frame may carry a `meter` value. See *The Judgment meter* below.

**Versioning:** adding a kind later means old lessons still render; removing one means a migration.

---

## Arc types

Rotating tone produces variations of the same essay. Rotating *structure* is what stops 2,000 stories feeling identical.

| Arc | Shape |
|---|---|
| `failure_recovery` | Protagonist acts on a wrong assumption, it fails, they find the real question |
| `investigation` | Something is off; protagonist digs until the cause surfaces |
| `two_paths` | Two people face the same call and choose differently |
| `historical` | A real decision from the past, retold and unpacked |
| `teardown` | Protagonist examines a real product and narrates what they notice |
| `dilemma` | No clean answer; the lesson is in the trade-off |

A lesson's premise declares its arc. The authoring pipeline avoids repeating an arc within the last four lessons of a module.

---

## The Judgment meter

A gauge running down the left edge, moving as the story turns. It tracks **the protagonist's judgment inside the story** — not the learner's score.

This distinction is load-bearing, because [M5](M5-design-system.md) R2.1 rules out points, badges and streak pressure, and that ruling stands. The meter never persists to a learner profile, never ranks anyone, and never appears outside the story it belongs to. It is a narrative device, the same way a film's tension is a narrative device.

---

## What is data vs. what is written

| | In the database | Generated |
|---|---|---|
| Which lesson comes next | ✓ | |
| The cast, and their poses | ✓ | |
| Scene photographs | ✓ | |
| Lesson premise + arc type | ✓ | |
| Whether output is valid | ✓ | |
| The shot list — who is on screen, where | | ✓ |
| Speech bubbles and narration | | ✓ |
| Meter movement across the arc | | ✓ |
| Card copy, quiz options, framework rows | | ✓ |

---

## Two flows, not one

The most important structural change from earlier versions: **authoring and reading are now completely separate.** No model runs when a learner opens a lesson.

### Authoring — runs rarely, in the CMS, gated by review

```
Premise drafted (M6)  →  YOU APPROVE the one-line premise
        ↓
Shot list generated (M2) — one call, ~800 output tokens
   constrained to existing cast + scenes
        ↓
CODE validates — frame kinds · bubble length · cast and scene
   exist · arc shape · card payload schema          ← free
        ↓
Images generated / selected (M7) — reviewed, regenerated on feedback
        ↓
YOU REVIEW the frames  →  PUBLISH
        ↓
Indexes written back: concepts · situations · frameworks
```

### Reading — runs constantly, no model involved

```
Learner opens Lesson 47
        ↓
Read published frames + scene and cast assets   (cacheable, CDN)
        ↓
Render frame by frame
        ↓
Learner answers a quiz / fills a framework  →  Layer 3
        ↓
Completion → 2 revision cards enter Layer 5
```

Because the read path touches no model, it is fast, cheap, offline-cacheable and indexable by search engines. Those four properties are all consequences of the same decision.

---

## Shared vs per-learner

Getting this wrong is expensive, so it is stated plainly.

| Data | Scope | Why |
|---|---|---|
| Volumes, modules, lesson premises | **Shared** | It is the curriculum |
| Lesson frames | **Shared** | Published once, reviewed once, read by everyone |
| Scenes and cast | **Shared** | Real production cost; reuse is the entire economic model |
| Framework definitions | **Shared** | The Principle Ladder is one thing, cited everywhere |
| Knowledge-graph fragments | **Shared** | Lesson 4 adds the same concepts for everyone |
| Progress, responses, cards, journal | **Per-learner** | It is what you did and what you wrote |
| *Your* knowledge graph | **Derived** | Union of fragments from lessons you completed — a filter over shared data, not generated per person |

---

## Derived assets: generated on request only

Interview answers, teaching scripts, portfolio artifacts, publishing drafts. These are not lessons — they are things you make *from* a lesson, later, if you want them.

They get their own endpoint and their own small call, triggered by a button. Nothing is generated until asked. This is what dissolves the "16 artifacts" problem: the artifacts still exist, they just stop being homework stapled to every lesson.

---

## Progressive reveal

| Surfaced | When |
|---|---|
| Frames, in order | Now, one screen at a time |
| Glossary | Inline, on tap — never a section |
| Revision cards | Days later, via spaced repetition |
| Interview lens | When the learner flags they are job-hunting |
| Teaching script, portfolio artifact | From the publishing flow, on request |

---

## Cost model

| | Volume |
|---|---|
| Shot list, per lesson, one time | ~800 output tokens |
| Images, per lesson, one time | A few generated cutouts; scenes come from a reusable library |
| Whole curriculum text, ~2,000 lessons | Roughly 1.6M output tokens **total, ever** |
| Per learner | **Zero** |
| Ongoing | Image storage and CDN egress |

Cost now scales with how much curriculum exists, not with how many people read it. Prompt caching applies to the stable prefix — voice guide, cast roster, scene index.

---

## Where each milestone sits

```
M1  Foundations     schema, stack
M7  Assets          scenes + cast — nothing can be authored without them
M6  Curriculum      premises and arc types, human-approved
M2  Generation      premise → shot list
M9  CMS             the surface where all of the above is driven
M5  Design system   Layer 6 — the frame renderer
M3  Core loop       Layers 1,3,5 — the learner's path
M4  Supporting      Layers 4,5 — cards, journal, graph
M8  Security        a gate every one of these passes through, not a phase
```

M7 moved to the front. Premises cannot be cast and frames cannot be written against a cast and scene library that does not exist yet.

---

## Open items

- **The cast is the real bottleneck.** Scene photographs are solvable — stock libraries offer free commercially-licensed images. A consistent character across hundreds of moods and poses is not solved by any single tool; see [M7](M7-image-pipeline.md).
- **Frame vocabulary is versioned** and should stay small. Resist adding a kind until three real lessons need it.
- **Bubble and narration limits need calibrating** against a dozen authored lessons rather than being guessed here.
- **Situation dedup at 2,000 lessons** is untested. Concept overlap is easy to detect; two lessons independently landing on "stakeholder asks for the wrong feature" is harder.

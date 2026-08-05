# The Product Manager's Codex — Spec Kit

This is the spec kit — what to build, one milestone at a time, with each decision already made and explained rather than figured out on the fly.

**The build has started.** These files describe the target; [`STATE.md`](../STATE.md) in the project root describes what actually exists, what is verified, and what to do next. **Where the two disagree, `STATE.md` wins** — read it first.

If you're picking this up for the first time: read in order. Each file assumes the ones before it.

## Start here

**[ARCHITECTURE.md](ARCHITECTURE.md)** — how the whole system fits together: the six layers, the closed frame vocabulary, the six arc types, the Judgment meter, what's shared vs. per-learner, the canonical figures, and the two-flow model (authoring runs rarely and costs money; reading runs constantly and touches no model). The milestone files describe what to build; this describes how the pieces relate. **Read it first — every other file references it rather than restating it.**

## Milestones

1. **[M1 — Foundations](M1-foundations.md)** — the database schema, a real curriculum seed to build against, and the tech stack (Supabase, Vercel, Next.js — free tier, plus the paid usage-based Claude and Gemini APIs).
2. **[M2 — Shot List Generation](M2-generation-engine.md)** — how one approved premise becomes an ordered list of frames: the three-part prompt, casting constrained to characters and scenes that exist, and the code-side validator that guarantees the renderer can always draw what is stored.
3. **[M3 — Core Learning Loop](M3-core-loop.md)** — the path a learner walks: onboarding → dashboard → lesson → reflection → complete → next lesson. The smallest version of the product worth demoing.
4. **[M4 — Supporting Features & Phase 2](M4-supporting-features.md)** — spaced-repetition revision cards, journal, knowledge graph, profile, and a deliberately un-specced list of later-phase features.
5. **[M5 — Design System](M5-design-system.md)** — the visual language and the frame renderer: palette, typography, dark mode, and how a scene, cast cutouts, bubbles, the meter and full-screen cards actually get composited on screen.
6. **[M6 — Curriculum Authoring](M6-curriculum-authoring.md)** — how lesson premises get written: AI-drafted a volume at a time, repetition caught in code via a concept index rather than paid for in tokens, every premise human-approved before a frame exists.
7. **[M7 — Visual Assets: Cast & Scenes](M7-image-pipeline.md)** — the two shared libraries every lesson draws on: ~30 sourced scene photographs and a cast of characters × seven moods, plus the reference-locked generate → review → regenerate loop that keeps a character recognisably the same person.
8. **[M8 — Security & VAPT](M8-security.md)** — secrets, RLS as the authorization boundary, the LLM-specific risks a conventional pentest walks past (prompt injection, output handling, unbounded consumption), and the CI gates that make all of it verifiable.
9. **[M9 — The CMS](M9-cms.md)** — the single admin surface that drives everything: idea inbox, premise gate, frame review, asset management, and the publish state machine.

## How to use this

**Build order is not the same as the numbering.** The numbers record the order these files were written; the order below is the order the work has to happen in.

```
M1  Foundations   schema + stack
M7  Assets        scenes + cast — nothing can be authored without them
M6  Curriculum    premises and arc types
M2  Generation    premise → shot list
M9  CMS           the surface that drives all of the above
M5  Design        the frame renderer
M3  Core loop     the learner's path
M4  Supporting    cards, journal, graph
M8  Security      a gate every milestone passes through, not a phase
```

**Why M7 moved to the front.** A premise casts a protagonist and sets a situation; a shot list casts characters into scenes. Both draw from a roster and a scene index that must already exist. You cannot write "Maya, worried, in the coffee shop" against an empty library — there is no photograph, no cutout, and nothing for the validator to check the name against. M6 and M2 are both constrained by M7's output, so M7 goes first. It is not the most interesting milestone; it is the one everything else is blocked on.

**Why M8 is last but not late.** Security is not a phase that happens after the build — it is a set of gates the earlier milestones pass through. Two items from it should be implemented at the very start, alongside M1: the RLS policy test suite (M8 R4.2) and service-role key isolation (M8 R2.1–R2.2).

You can test **M1 → M7 → M6 → M2 → M5** against a handful of lessons before building the learner-facing app — that proves a lesson can be authored, illustrated, validated and rendered, which is the part of the idea most likely to be wrong.

Each milestone file ends with a **"Decisions (locked)"** table — choices already made, so you don't need to re-decide them — and a **"How it connects"** diagram showing what it needs from the milestones before it and what it hands to the ones after.

## What's deliberately not in here

- **Actual lesson content.** No premises, no shot lists, no frames, no card copy. Writing the curriculum is M6 and M2's job at runtime, not this kit's.
- **Cast artwork and scene photographs.** M7 specifies how the libraries get built and what a usable cutout looks like; it does not contain any images.
- **Phase 2 features.** Named in M4, not broken into requirements.
- **Mockups and component code.** M5 defines the visual language and recommends generating mockups from it — it does not produce them.
- **Any code, database setup, or API keys.** This is the spec to build from, not the build.

---

*These specifications are AI-generated and must be reviewed and approved before business or regulatory use.*

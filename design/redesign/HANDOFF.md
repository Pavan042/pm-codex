# Redesign v5: handoff (updated 2026-10-11)

Read this first in a new chat, then `design/redesign/BUILD.md` (the designer / learning-psychologist
/ product-manager rules every page is built against).

Branch: **`redesign-v5`**, fast-forward merged to `master` and **live on www.thepmcodex.com since 2026-10-11** (Vercel deploys on push to `master`). Keep working on `redesign-v5`, then fast-forward `master` and push to ship. Dev server: `.claude/launch.json` →
`codex-web` (port 3000). Only one `next dev` can run in `web/` at a time.

## What the user decided (do not re-litigate)

- Complete visual overhaul; the bar is **growth.design/case-studies**. Approved mockup:
  `design/redesign/v5.html` (dark warm theme, Geist, one yellow CTA, full-screen lesson player).
- Illustrated cast (Maya, Priya, Sam, Dev); Maya keeps her lanyard badge.
- Must be **free**: images from Cloudflare Workers AI free tier (10k neurons/day) via
  `tools/cf_batch.py`. Keys in `web/.env.local` (never echo them). Everything served as static
  WebP; no paid image transformation (custom loader bypasses the Next optimiser).
- Free hand over lesson content, as long as nothing that works is lost.
- **Characters are the same size in every frame of every lesson.** Rooms are fitted (or redrawn)
  to the people, never the reverse. The user expects me to verify visuals myself, not them.

## State: done and verified

**Site**: new homepage, catalogue, illustrated art set, site-wide + lesson 404s (real 404 status),
dead code removed. `site.css` resets use `:where()` so component classes win.

**Lesson player** (`web/src/components/player/`): full-screen v5 layout, top bar (exit, progress,
Judgment pill), sheets for principle/framework/decision (bottom sheet on phones via container
query; CMS has "Phone view"). Reducer, saved progress, meter maths, analytics, keyboard, swipe
unchanged. Decision reveals verdict + reasoning after commit; finish screen recaps the principle.

**Sizing system** (`web/src/lib/codex/scene-stage.ts`): `PERSON = 0.62` of stage height for every
character. Room image fitted by height (blurred side bands on wide screens); each room zoomed by
`PERSON / person` from its measured calibration in `SCENE_ROOM`. Portrait screens put room + cast in
the lower 72%. `tools/stage_check.py` composites the cast into every room to check scale by eye.
Redrawn at correct camera distance: `call`, `meeting-room`, `whiteboard-wall` (old PNGs in
`design/redesign/gen/scenes2-prev/`). `next.config.ts` `deviceSizes` gained 1344 (rooms were served
at 768px on desktops).

**Speech placement** (`web/src/components/player/frames/cast.tsx`, `placeSpeech`): never resizes
people. Measures with entrance animations snapped to their end state. Bubbles shift on screen, lift
off each other, move beside the speaker when there is no room above (inner side unless it covers a
face, then outer), drop below the faces as a last resort, and a final pass lays out moved lines in
speech order. On phones, frames with dialogue show narration as a bottom caption. Cached cutouts get
their height on mount (onLoad can be missed before hydration).

**Lessons**: content pass designed in `design/redesign/LESSON-REVIEW.md` (decision before the reveal,
right answers spread A/B/C, spoiler-free hooks, lesson 26 continuity, honest ~5 min reading time).
SQL `db/migrations/007-v5-lesson-pass.sql` **has been run by the user**; live DB verified identical
(361 frames). Rollback file exists. Not validated with real readers (see the review).

**Audit**: `npm run audit:lessons` on 2026-10-11, after the final fix: **all clear**, 52 lesson walks
(26 lessons x desktop + phone), character height 477px desktop / 382px phone in every frame, 287s.

**Finish screen** (2026-10-11): the disabled yellow next arrow is hidden on the last frame (the
"Next lesson" card is the one yellow CTA); on phones the back arrow and the top bar sit on dark
fades so the scrolling cards pass under them instead of colliding. Home, catalogue and 404 checked
at 375px: no sideways scroll (the catalogue's filter chips are a deliberate swipe row). `STATE.md`
has a v5 section. Audit re-run after this: all clear.

## Checking lessons (after ANY lesson, scene or player change)

- `cd web && npm run audit:lessons` with the dev server running. `scripts/audit-lessons.mjs` drives
  headless Chrome (CDP over Node's built-in WebSocket, no dependencies) to `/cms/audit`, which walks
  every published lesson at desktop 1860x730 and phone 375x812 and exits 1 on any problem. Same
  checks as the CMS button **Layout audit** (`web/src/components/cms/lesson-audit.tsx`): one
  character height per size; speech never over a face / other speech / narration / top bar / sheet
  / data card / arrows; replies in order; nothing off screen; no broken images. ~5 min.
- New scene: add to `SCENE_ROOM`, check with `tools/stage_check.py`, then run the audit.

## Next, in order

1. Redraw `canteen` (still the old wide shot at zoom 1.35): `python tools/cf_batch.py
   design/redesign/gen/scenes3d.json` once the daily allowance resets (it edits the desk-cluster room
   into a canteen, which keeps the right camera scale). Pick one, copy to `gen/scenes2/canteen.png`,
   run `tools/sd15/.venv/Scripts/python tools/publish_art.py`, re-measure its `SCENE_ROOM` entry,
   check with `tools/stage_check.py`, run the audit.
2. Validation from LESSON-REVIEW.md: 5-reader test; watch decision right-answer rate. Consider a
   glossary for churn / retention / cohort / proxy / activation / percentile.
3. Small art fixes: a few covers contain stray words ("ON", "nothing"); Maya `determined` looks like
   `proud`. Regenerate via the batch tools (free).
4. ~~Merge to master~~ Done and deployed 2026-10-11 (production build checked first; public pages 200, unknown pages 404, CMS refuses in production as designed).

## How to work (learned the hard way)

- Build the automated check first, then fix; don't discover layout bugs one screenshot at a time.
- Measure in the real browser at both sizes; numbers plus a few screenshots for taste.
- AI image *edits* keep camera and scale; prompts asking to "move the camera" are ignored. To get a
  room at the right scale, edit a room that already has it.

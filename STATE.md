# Project State — read this first

Current status of **The Product Manager's Codex**. `spec/` describes what to build;
this describes what *is* built, what is verified, and what to do next.

Last updated: **2026-08-06**

---

## What this is

A PM learning curriculum where a lesson is a **short illustrated story** — ~16 comic-style
frames with a recurring cast composited over background scenes, speech bubbles, a running
"Judgment" meter, and full-screen cards (principle / framework / quiz).

The economics rest on one idea: **anything reusable is data the app owns; only the writing
is generated.** Cast and scenes are produced once and reused; the AI can only cast
characters and scenes that already exist. Lessons are authored once and published, so
**per-learner generation cost is zero** and no model runs when a learner opens a lesson.

Read `spec/ARCHITECTURE.md` before changing anything structural.

---

## Done and verified

### Database — complete
| Item | State |
|---|---|
| `db/01-schema.sql` | Applied. 9 volumes, 12 modules seeded |
| `db/02-seed-curriculum.sql` | Applied |
| `migrations/001-add-frustrated-mood.sql` | Applied. 7 moods on both CHECKs; `frustrated` accepted, `sad` rejected (verified by error detail) |
| `db/03-seed-scenes.sql` | Applied. 30 scenes, `storage_path` all NULL |
| `db/04-seed-cast.sql` | Applied. 4 characters, 28 poses, `storage_path` all NULL |
| `db/05-storage-buckets.sql` | Applied. `assets` bucket private, read-only |
| `migrations/002-add-lesson-visibility.sql` | Applied |
| `migrations/003-anon-asset-reads.sql` | Applied |
| `db/07-insert-lesson-001.sql` | Applied. Lesson 1 present, **16 frames**, status `draft` (verified in the CMS) |
| `migrations/004-asset-revisions.sql` | Applied. Verified by the CMS: the "run the migration" banner is gone and Generate is enabled |
| RLS coverage | **Zero rows** — every `public` table has RLS on and ≥1 policy |

**Verification queries NOT yet run** (user's to run, both must return zero rows):
```sql
-- no learner table may be anon-readable
select tablename, policyname, roles from pg_policies
where schemaname='public' and 'anon' = any(roles)
  and tablename in ('users','user_progress','lesson_responses',
                    'concept_tracker','knowledge_graph','revision_cards','journal');

-- no write policy on Storage
select count(*) from pg_policies
where schemaname='storage' and tablename='objects'
  and policyname like 'assets%' and cmd <> 'SELECT';
```

### Cast — complete, 28/28
All 4 characters × 7 moods approved. Verified by measurement, not eyeball
(`tools/png_alpha.py`, `tools/png_bbox.py`):

- **28/28 real alpha**, corners `[0,0,0,0]`, 92–94% transparent, no painted checkerboard
- All `1408x768`, 8-bit RGBA
- Scale spread (head/foot/height): maya `1/0/1` · priya `5/0/5` · sam `6/0/6` · dev `8/12/20`
- Roster height: sam 631.7px (tall) · dev 607.0 · priya 602.7 · maya 593.9

Originals in `assets/cutouts/`. **Trimmed copies in `assets/cutouts-trimmed/` are what
renders** — regenerate with `python tools/png_trim.py assets/cutouts assets/cutouts-trimmed`
(gitignored, rebuildable).

**Backed up** to `C:\Users\Pavan\OneDrive\PM-Codex-backup\cutouts` on 2026-08-05 — 28 files,
4.8 MB, verified byte-identical by SHA256. Re-copy after any regeneration; the backup is a
snapshot, not a sync of the project folder.

### Lesson 1 — authored and validated
`content/lessons/001-survivorship-bias.json` — 16 frames, `failure_recovery`, hand-authored,
no model involved. Volume I · Seeing Reality · Lesson 1, "The Users Who Aren't There".
Maya surveys active users to explain churn, ships the top request, learns the sample
excluded everyone who left.

Deliberately exercises **all 4 cast, all 7 of Maya's moods, all 7 frame kinds**, so it is
both the renderer fixture and M2's golden output example.

Passes `python tools/validate_lesson.py content/lessons/001-survivorship-bias.json`.

**Inserted.** `db/07-insert-lesson-001.sql` — produced by `tools/lesson_to_sql.py` — has been
run. The CMS lists the lesson with 16 frames at status `draft`, and the scenes page counts
14 of those frames against 5 scene keys (6 · 4 · 2 · 1 · 1), which is the number
`assets/scene-prompts.md` was written against.

The generator refuses to emit SQL for a lesson that fails `validate_lesson.py` (verified: an
invented scene key is rejected and no file is written), resolves cast and scene keys as
subselects rather than baking in ids, and replaces frames wholesale on re-run while leaving
`status` / `visibility` / `published_at` untouched — so regenerating can never unpublish.

### Renderer — working prototype
`prototype/lesson-renderer.html` — open it directly, click or arrow-key through.
M5 R3.3 end to end with zero app infrastructure. Loads `prototype/fixture.js`
(regenerate: `python tools/build_fixture.py content/lessons/001-survivorship-bias.json`).

Scenes fall back to per-key CSS gradients since no scene images exist yet.

**The fallbacks never actually rendered until 2026-08-05.** `setScene` set the gradient with
the `background` shorthand and then cleared `backgroundImage` on the next line — and a gradient
*is* a background-image, so every frame silently showed flat `--stage` instead. Fixed, with a
comment at the site warning against re-adding the line. Anything anyone concluded about "how
the gradients look" before this date was a conclusion about a flat dark rectangle.

Gradients were then rebuilt as **wall + horizon at 40% + floor band**, and the cast got a
ground contact shadow. See "Blending" below.

`prototype/composite-test.html` — drop a photo on it to tune the scene treatment; prints
the CSS filter values to paste into M7 R1.3.

### Scene image generation — built, wired into the CMS, not yet used

M7 Parts 1/3/4 for scenes. `/cms/scenes` lists all 30 keys in **work order** (frames waiting on
them, read from `lesson_frames`, not from a document); `/cms/scenes/{key}` generates, reviews and
approves. Nothing about it is on a learner's path.

| File | What it does |
|---|---|
| `db/migrations/004-asset-revisions.sql` | M7 R6.1's history table. **Run this first** |
| `web/src/lib/images/prompt.ts` | The locked style prefix + constraints as code constants, five authored subject blocks (lesson 1's keys), and `deriveSubject()` for the other 25 |
| `web/src/lib/images/gemini.ts` | The provider call. Plain `fetch`, no SDK |
| `web/src/lib/images/scenes.ts` | Generate → sniff → upload → revision row; approve / reject; the daily cap |
| `web/src/app/cms/scenes/**` | The list, the detail page, the generate form, the model check |
| `web/src/app/cms/lessons/[id]/scenes/**` | Per lesson: one-click "generate what is missing", a frame-by-frame scene picker, and the approved library |

**Read this before assuming a lesson costs images.** An image is generated
**once per scene key, ever** — `scenes.storage_path` is one row shared by the whole curriculum.
The fortieth lesson set in `meeting-room` renders the same approved image the first one did and
generates nothing. So the per-lesson "missing" list shrinks as the library fills in and is
normally empty once a few lessons exist; lesson 1 needs five images because the library is empty,
not because lessons need five each.

Three review controls, all of which avoid a regeneration:

1. **Batch generate per lesson** — `/cms/lessons/{id}/scenes` draws every undrawn key the lesson
   uses, sequentially, 8 per click, skipping any key whose subject is still auto-derived. Not
   automatic on lesson save: each call costs money and needs a human to look at it, and a
   generate-on-write trigger is how a typo in a premise becomes eight images nobody wanted.
2. **Promote any earlier revision** — every stored revision, not just the newest draft, has a
   "Use this one instead" button. "Revision 2 was better" is a click, and alt text carries
   forward so promoting an old image does not mean retyping it.
3. **Move a frame to a different approved key** — a dropdown of every scene that already has an
   image, by name, per frame. Free, instant, no model. Often the right fix: if a frame looks
   wrong in a room, another already-drawn room usually beats another generation.

**What is verified** (dev server, real requests): the pages render for both an authored key and a
derived one, `GEMINI_API_KEY` is present and Google answers, the migration guard correctly
disabled generation before migration 004 was applied and correctly releases it afterwards.
**What is not**: **no image has been generated yet**, so the provider request shape — the
`generationConfig` ladder in `gemini.ts`, the base64 decode, the upload — has never been
exercised against a real response. Expect the first Generate click to be where that gets found
out, and read the error rather than assuming the pipeline is wrong.

Five things worth knowing before touching it:

1. **Generation never writes `scenes.storage_path`.** It lands a `draft` revision.
   Approval — the only write that touches the live row — is one UPDATE, and it also
   supersedes the previous approval so a superseded image leaves the reference set.
2. **The daily cap (M8 R3.3, 50/day) is counted off `asset_revisions`**, not a counter table:
   one row per generation is already written there, so the tally cannot drift. Org-wide rather
   than per-admin because there is no auth yet; `created_by` is on the table for when there is.
3. **Model ids are env-overridable and there is a button that lists the real ones.**
   `GEMINI_IMAGE_MODEL_DRAFT` / `_FINAL`, defaulting to `gemini-3.1-flash-image` and
   `gemini-3-pro-image`. On 2026-08-06 this key returned six image models — those two GA ids
   plus `gemini-2.5-flash-image`, `gemini-3-pro-image-preview`, `gemini-3.1-flash-image-preview`
   and `gemini-3.1-flash-lite-image`. Preview ids are avoided on purpose: they get withdrawn.
4. **In dev, an approved-or-not generated image is also written to `assets/scenes/{key}.png`.**
   That is the exact path `prototype/lesson-renderer.html` probes, so generating the anchor
   answers open question 1 in one pass with no manual download. Siblings under other extensions
   are deleted first — the renderer stops at the first hit, so a leftover `.webp` would keep
   winning. Never runs in production.
5. **Alt text blocks approval** (M7 R5.3). Not decoration: nothing downstream adds it later.

**Two deliberate deviations from the spec, both documented at their site:**

- **R4.1's feedback→rewrite call is not built.** The reviewer's note is shown beside an editable
  subject and a person applies it. The guarantee that matters is intact — only the subject can
  change, the prefix is untouchable — with one fewer model in the loop. Worth adding once there
  is enough feedback history to know what it should do.
- **R5.2's server-side re-encode is not done.** There is no image library in this project by
  design. The exposure it covers is a crafted user upload, and this pipeline has no user upload:
  bytes come from one pinned endpoint, are magic-byte sniffed, are stored with an explicit
  content type, and SVG is not in the allowlist. Revisit if a bring-your-own-image path is added.

### Website — CMS foundation laid, pages half-built
`web/` — Next.js **16.3**, App Router, TypeScript, Tailwind. Typechecks clean (`npx tsc --noEmit`).

It is a **website**, not a mobile app. Two surfaces on one Next.js site: the public
lesson site, and `/cms` for authoring.

**Built (commit `d032503`):**

| File | What it does |
|---|---|
| `src/app/globals.css`, `layout.tsx` | M5 R1.1 palette promoted to real tokens; the three type families from R1.3 (Fraunces / Inter / JetBrains Mono) |
| `src/lib/cms.ts` | Admin-client lesson reads, `STATUS_TRANSITIONS` state machine, status + visibility mutations, `assertCmsOpen()` |
| `src/lib/validate.ts` | TypeScript port of `tools/validate_lesson.py` — gates **model output** the way the Python one gates hand-authored JSON |
| `src/lib/generate.ts` | M2: premise → shot list. Builds the JSON-schema `enum` for cast/scene keys **from the live DB**, so the model structurally cannot name a character or place that doesn't exist. Retries once on validation failure, feeding the exact problems back |
| `src/app/cms/page.tsx`, `layout.tsx`, `actions.ts` | Lesson list with state controls (plain forms, works with no client JS) |

**Not built yet — `/cms` links to the first two, so they 404 today:**
1. `/cms/new` — the brief → draft form (server action `draftLesson` already exists)
2. `/cms/lessons/[id]` — frame review
3. `/` — public homepage. Target look: dark, hero featured lesson, left filter rail,
   grid of colour-blocked cards (user supplied a Growth.Design-style reference)
4. `/lessons/[id]` — the reader. **Port `prototype/lesson-renderer.html` to React**,
   carrying the floor-plane gradients and contact shadows added this session

**Two Next.js 16 traps already paid for:**
- `PageProps<'/route'>` / `LayoutProps<'/route'>` only know routes Next has already
  built. On a new route they fail to typecheck — write the props type explicitly.
  `searchParams` and `params` are `Promise`s.
- A server action used directly in `<form action={...}>` must return `void`.
  `useActionState`-shaped actions (returning a result object) need a void wrapper —
  see `statusAction` / `visibilityAction` in `cms/actions.ts`, which throw on failure
  rather than silently no-op.

- `src/lib/supabase/env.ts` — credential resolution, new key names with legacy fallback
- `src/lib/supabase/server.ts` — publishable-key client for Server Components
- `src/lib/supabase/admin.ts` — secret-key client, `import 'server-only'` so a client-side
  import is a **build** error
- `src/lib/types.ts` — the closed frame vocabulary in TypeScript
- `src/lib/lessons.ts` — read path + batched signed URLs
- `src/app/page.tsx` — setup/health check

`web/.env.local` is filled in and working. Setup page connects successfully.

---

## Picking this up in a new session — do these first

1. **Generate the anchor.** `/cms/scenes/office-desk-cluster` → Generate on the Draft tier.
   **This is also the first real provider call the pipeline has ever made**, so treat a failure
   as a wiring bug to read, not as a bad image. Expect to reject and regenerate several times
   once it works; it is the reference for every scene after it. The first generation runs with
   **no references at all** — nothing is approved yet — so expect drift until one image is in
   the reference set. After it is approved, the remaining four are one click on
   `/cms/lessons/1/scenes`.
2. **Then walk lesson 1 in `prototype/lesson-renderer.html`** — six frames will show the real
   scene and ten will still be gradients. That is the side-by-side that answers open question 1,
   and it needs to be answered *in writing* before the other four keys are generated.
3. **`ANTHROPIC_API_KEY` in `web/.env.local`** is still needed for *lesson* generation (M2).
   `GEMINI_API_KEY` is set and working. Next.js reads env at boot — restart after any change.

## Blocked on the user

1. The two RLS verification queries above.
2. **The generated-scene-vs-gradient decision** — see "Open questions". Now one Generate
   click away rather than blocked on sourcing.

---

## Next steps, in order

1. **Generate the anchor → answer open question 1 in writing.**
2. **Port the renderer into React** inside `web/`, reusing the CSS from
   `prototype/lesson-renderer.html`.
3. **`/cms/new` and `/cms/lessons/[id]`** — still 404. `draftLesson` and `getCmsFrames` already
   exist behind them, and `/cms/lessons/[id]/scenes` now exists beside them.
4. **Auth (M3 onboarding)** — required to see any data in the app as a signed-in user, and
   what lets `assertCmsOpen()` be deleted in favour of a real role check.
5. Then M2 at volume, M6. **Not before** two or three lessons have been authored by hand.

Build order from `spec/README.md`: `M1 → M7 → M6 → M2 → M9 → M5 → M3 → M4`, M8 throughout.

---

## Decisions locked (do not re-litigate)

| Decision | Why |
|---|---|
| **Cast scaled by HEIGHT, never width** | Sam's `happy` is 380px wide (arms up) vs `neutral` 233px. Width-sizing shrinks him 39% — he'd grow and shrink as his arms moved |
| **...by a shared factor, not to a common height** | Scaling all to one height flattens tall/short, which the roster is built on |
| **Cutouts must be trimmed before use** | Untrimmed, the figure floats in 94% transparent pixels; CSS positions the canvas, so `left`/`mid`/`right` silently do nothing |
| **Bubbles anchor to the speaker's rendered height** | A fixed `top` puts the tail in empty space. Separate by **lifting** the earlier bubble, never lowering the later one onto a face. Clamp the lift to the stage; if no room, push sideways and move the tail the opposite way |
| **`visibility` is a second axis to `status`** | Per-lesson public/members, flippable post-launch with one UPDATE. Defaults to `members` — exposure is opt-in separately from publishing |
| **Storage: anon read (option A)** | Cheap now. All art becomes fetchable, including from members-only lessons — accepted while both libraries are shared curriculum-wide. If artwork itself ever becomes gated value, switch to server-side signing under the secret key (option B, documented at the foot of `migrations/002`), do **not** partition the bucket policy |
| **Maya's `worried` overlaps `shock`** | Accepted, not fixed. Unused respec ready in `assets/prompts/00-maya-fixes.md` |
| **Maya's style differs from the other three** | Heavier outline, flatter fill. Accepted over redoing 7 or 21 images. Judge again once a real photo is behind her |
| **Maya may vary hairstyle across moods** | User's call. Soft continuity cost accepted |
| **Publishable/secret keys, not anon/service_role** | Supabase deprecated the originals. Verified supabase-js 2.112 / ssr 0.12.4 don't inspect key format. Code reads new names first, falls back to legacy |
| **Blending: contact shadow on the floor, not a drop-shadow on the figure** | A `drop-shadow` filter traces the cutout's own silhouette and offsets it, so at any real strength it draws a person-shaped halo behind the person — the sticker look. What plants a figure is an ellipse on the ground at the feet, plus a floor plane in the scene for it to fall on. The drop-shadow survives at a fraction of its old strength, for edge separation only |
| **Every scene fallback has a floor** | Wall, horizon seam at 40%, floor band below — the same two-fifths the generated scenes are prompted for, because that is where a bottom-anchored cutout's eye level lands. A backdrop with no ground plane gives a figure nothing to stand on, and no amount of background quality fixes it |
| **Meter animates at ~550ms, everything else 200–400ms** | The cap in M5 R2.3 governs interface feedback — motion the learner caused and is waiting on. The meter is narrative: it carries meaning across frames, and at interface speed it reads as a jump, not a movement. Written into R2.3 as the single sanctioned exception |
| **The locked style prefix lives in `web/src/lib/images/prompt.ts`, not in the doc** | M7 R3.1 says it is a code constant. `assets/scene-prompts.md` still explains *why* every clause is there and is what to read before editing, but the code is what is sent. The doc's single prefix block is split at the paragraph boundary — register/camera/floor become `SCENE_STYLE_PREFIX`, the prohibitions become `SCENE_CONSTRAINTS` — so the constraints land *after* the subject, which is R3.1's order and the position a model is least likely to have forgotten |
| **The Gemini key is `GEMINI_API_KEY`** | Google's own convention. Model ids are separately overridable, because ids move and a wrong one is a 404 mid-generation |
| **Generated scenes are also mirrored to `assets/scenes/` in dev** | The prototype renderer probes exactly that path. Production writes only to the bucket — a deployed server has no repo to write into |
| **git is local-only** | No remote. A remote will be needed for Vercel deploy at step 5. Commits authored as `Pavan042 / pavanchaudhari0@gmail.com` (personal, pre-existing global config) |

---

## Traps already paid for

- **Never describe a checkerboard** in an image prompt. A checkerboard is how an editor
  *renders* transparency; asked for one, the model paints one, producing an opaque image.
  Cost a full regeneration round.
- **Never say "the same character as before"** / "from the reference". Restate the full
  description verbatim every time and attach the anchor image. The two failures in the first
  cast run both used that phrasing and came back as a different person with blue eyes.
- **Moods must differ by silhouette, not expression.** `frustrated` worked first try (fist +
  palm at temple is a unique shape). `worried`/`shock` collapsed because both are wide-eyed
  with hands at the face — indistinguishable at cutout size.
- **Name and refuse plausible accessories explicitly.** A bindi appeared on one Maya image;
  a general "no props" ban didn't catch it.
- **Anonymous reads returning 0 is correct**, not a bug — every base policy is
  `to authenticated`. Verify seed data in the SQL editor (runs as `postgres`, bypasses RLS),
  which is why it disagrees with the app.
- **Env changes need a dev-server restart.** Next.js reads them at boot.
- **Supabase SQL Editor warns "destructive"** on any `DROP`. Our migrations use
  `drop policy if exists` before each `create` because Postgres has no
  `create policy if not exists`. Safe; safe to re-run.
- **Explicit ids don't advance identity sequences** — every seed file ends with `setval`.
- **Change the storage PATH when replacing an image**, don't overwrite. A cached signed URL
  serving stale bytes looks exactly like "the regeneration didn't work". The CMS does this
  automatically — every generated scene gets a fresh uuid.
- **A `head: true` Supabase count cannot detect a missing table.** A HEAD request has no
  response body, so PostgREST's 404 arrives with nothing to read and supabase-js reports **no
  error at all** — a probe written that way returns "the table is there" against a database
  where it is not. Use a one-row `select` when the answer matters. Caught by the Generate
  button staying enabled with the migration outstanding.
- **A missing table does not arrive as `42P01`.** Supabase queries go through PostgREST, which
  answers from its own schema cache: the code is `PGRST205` and the message is *"Could not find
  the table 'public.x' in the schema cache"*. Code matching only Postgres's own
  `relation ... does not exist` silently misses it — cost one round of "why is my friendly
  error not firing".

---

## Environment

- Windows 11, Node 24.18, npm 12.0.2, git 2.41, Python 3.14.6 (**no Pillow** — the PNG
  tools are pure stdlib on purpose)
- Project root: `D:\Claude Projects\PM learning Projects`
- Dev server: `.claude/launch.json` defines `codex-web` on port 3000 (`cd web && npm run dev`)
- No Supabase MCP connector — all SQL is run by the user in the Supabase SQL Editor
- `web/.env.local` keys in use: the two Supabase ones, `GEMINI_API_KEY` (set, working), and
  optionally `GEMINI_IMAGE_MODEL_DRAFT` / `GEMINI_IMAGE_MODEL_FINAL` / `CMS_ENABLED`.
  `ANTHROPIC_API_KEY` is still missing and only lesson generation needs it

### Tools
```bash
python tools/png_alpha.py assets/cutouts            # is transparency real?
python tools/png_bbox.py assets/cutouts             # scale + floor consistency
python tools/png_trim.py assets/cutouts assets/cutouts-trimmed
python tools/validate_lesson.py content/lessons/001-survivorship-bias.json
python tools/build_fixture.py content/lessons/001-survivorship-bias.json
python tools/lesson_to_sql.py content/lessons/001-survivorship-bias.json -o db/07-insert-lesson-001.sql
```

`validate_lesson.py` reads its vocabulary out of `db/*.sql` rather than keeping a private
copy, so a schema change it doesn't know about makes it fail. That is deliberate.

---

## Open questions

1. **Generated scene images, or gradients alone?** Photographs are out — sourcing was blocked
   indefinitely, so scenes become AI-generated in the cast's flat-vector register, lazily and
   bound to an existing key (`assets/scene-prompts.md`). What is still open is whether a
   generated scene beats the rebuilt gradient enough to be worth generating at all.
   **Note the earlier version of this question was unanswerable** — it rested on "the gradient
   fallbacks look good", and the fallbacks were not rendering. They now are, with a floor
   plane, and the comparison is finally a real one. **The test is now automatic**: generate the
   anchor in the CMS and the dev mirror writes `assets/scenes/office-desk-cluster.png` for you,
   so walking lesson 1 shows six real frames beside ten gradients in one pass. Answer it here,
   in writing, before generating the other four.
2. **Storage is not covered by Postgres backups** (M8 R6.3). At 58 images those become the
   most expensive assets in the system, living outside the database. Needs bucket
   replication or a scheduled export. Harmless at 28 cutouts and 0 scenes.
3. **Local-only git.** Still no remote — needed for the Vercel deploy at step 5. The
   irreplaceable-asset risk is now covered by the OneDrive backup above; this is a
   deployment blocker, no longer a data-loss one.

---

*This document is AI-generated and must be reviewed and approved before business or
regulatory use.*

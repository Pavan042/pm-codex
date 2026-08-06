# Project State — read this first

Current status of **The Product Manager's Codex**. `spec/` describes what to build;
this describes what *is* built, what is verified, and what to do next.

Last updated: **2026-08-05**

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

**SQL generated, not yet run.** `db/07-insert-lesson-001.sql` — 16 frames, 20 `frame_cast`
rows — produced by `tools/lesson_to_sql.py`. Run it in the Supabase SQL editor; the trailing
`select` reports frame and cast counts to check against those two numbers.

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

1. **`ANTHROPIC_API_KEY` in `web/.env.local`.** Generation throws a clear message
   without it. Next.js reads env at boot — restart the dev server after adding.
2. **Wire Gemini image generation into the CMS** — the user's last request, not yet
   started. They have an existing Gemini API key. The goal is M7/M9's automated path:
   the site calls the image API server-side (admin-only, rate-limited per M8 R3.3),
   fetches the result, uploads to the private `assets` bucket, writes
   `scenes.storage_path`. Prompts are already written in `assets/scene-prompts.md`
   — the locked style prefix and per-key subject blocks. **Ask which env var name
   holds the key rather than guessing**; do not read `.env.local` values.
3. **Run `db/07-insert-lesson-001.sql`** so the CMS and reader have real data.
   Expect `16` frames, `20` cast rows, `0` frames missing a scene.

## Blocked on the user

1. **5 scene photographs** — `office-openplan`, `meeting-room`, `office-desk-cluster`,
   `office-empty-evening`, `whiteboard`. Search terms in `assets/scene-sourcing.md`.
   Save to `assets/scenes/{key}.jpg` (renderer accepts jpg/png/webp).
2. **The photo-vs-gradient decision** — see "Open questions" below.
3. The two verification queries above.

---

## Next steps, in order

1. **One photograph → compare against the gradient.** Could delete 30 photographs of work.
2. **Port the renderer into React** inside `web/`, reusing the CSS from
   `prototype/lesson-renderer.html`.
3. **Insert lesson 1** — write a JSON→SQL generator so the JSON stays source of truth.
4. **Auth (M3 onboarding)** — required to see any data in the app as a signed-in user.
5. Then M9 (CMS), M2 (generation), M6 at volume. **Not before** two or three lessons have
   been authored by hand.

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
  serving stale bytes looks exactly like "the regeneration didn't work".

---

## Environment

- Windows 11, Node 24.18, npm 12.0.2, git 2.41, Python 3.14.6 (**no Pillow** — the PNG
  tools are pure stdlib on purpose)
- Project root: `D:\Claude Projects\PM learning Projects`
- Dev server: `.claude/launch.json` defines `codex-web` on port 3000 (`cd web && npm run dev`)
- No Supabase MCP connector — all SQL is run by the user in the Supabase SQL Editor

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
   plane, and the comparison is finally a real one. Test: drop one image into
   `assets/scenes/{key}.png` and walk lesson 1 — that key's frames switch, the rest stay on
   gradients, side by side in one pass.
2. **Storage is not covered by Postgres backups** (M8 R6.3). At 58 images those become the
   most expensive assets in the system, living outside the database. Needs bucket
   replication or a scheduled export. Harmless at 28 cutouts and 0 scenes.
3. **Local-only git.** Still no remote — needed for the Vercel deploy at step 5. The
   irreplaceable-asset risk is now covered by the OneDrive backup above; this is a
   deployment blocker, no longer a data-loss one.

---

*This document is AI-generated and must be reviewed and approved before business or
regulatory use.*

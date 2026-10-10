# Project State — read this first

Current status of **The Product Manager's Codex**. `spec/` describes what to build;
this describes what *is* built, what is verified, and what to do next.

Last updated: **2026-10-11** (v5 section below; the rest is the 2026-09-06 state and still accurate
for the database, cast pipeline and CMS)

---

## v5 redesign (branch `redesign-v5`, not yet merged)

Detailed status and next steps live in **`design/redesign/HANDOFF.md`**; the rules every page is
built against are in `design/redesign/BUILD.md`. In short:

| Area | State |
|---|---|
| Look | Complete overhaul benchmarked on growth.design: dark warm theme, Geist, one yellow CTA. Mockup `design/redesign/v5.html` |
| Pages | New homepage, catalogue, site-wide and lesson 404s (real 404 status) |
| Art | Illustrated cast (Maya, Priya, Sam, Dev) and rooms, made free on the Cloudflare Workers AI free tier (`tools/cf_batch.py`), served as static WebP |
| Lesson player | Full-screen layout, sheets for principle / framework / decision (bottom sheet on phones). Reducer, saved progress, meter, analytics, keyboard and swipe unchanged |
| Sizing | Every character is the same height in every frame (`web/src/lib/codex/scene-stage.ts`); rooms are fitted to the people |
| Lessons | Content pass (`db/migrations/007-v5-lesson-pass.sql`) **run on the live DB**; 361 frames verified. Not yet tested with real readers |
| Checking | `cd web && npm run audit:lessons` walks all 26 lessons at desktop and phone size; all clear on 2026-10-11 |

Open: redraw the `canteen` room, 5-reader validation, small art fixes, mobile pass on the
non-player pages, then merge to master with the user's approval.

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
| `db/07-insert-lesson-001.sql` | Applied. Lesson 1 present, **16 frames**, now `published` + `public` |
| Cast cutouts in Storage | **28/28 uploaded and wired** by `web/scripts/upload-cutouts.mjs`. Were all null until 2026-08-10 |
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

### Lesson 1 — authored, validated, and PUBLISHED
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

### Lessons 2, 3 and 4 — AUTHORED, VALIDATED AND IN THE DATABASE

Three new lessons for **Volume I · Seeing Reality**, hand-authored. All four lessons are now loaded,
verified on `/cms` at 16 · 14 · 14 · 14 frames.

**Lessons no longer go in as pasted SQL. `web/scripts/insert-lesson.mjs` loads them through the API:**

```bash
cd web && node --env-file=.env.local scripts/insert-lesson.mjs ../content/lessons/*.json
```

Idempotent, takes any number of files, and prints what it read back rather than what it wrote. It
keeps `lesson_to_sql.py`'s semantics exactly: the lesson row upserts on `(module_id, number)`,
`status` / `visibility` / `published_at` are set on INSERT ONLY, and frames are replaced wholesale.
Proven on a live row — re-running it over lesson 1 reported *"kept published + public"*.

**Why it exists: the SQL Editor could not load lesson 3 at all, and the cause was the prose.**
The editor cuts statements without respecting string literals, so ordinary punctuation inside a
sentence splits the INSERT and the tail is parsed as SQL. Lesson 3 gave
`ERROR: 42P01: relation "two" does not exist` from *"...split these accounts into two groups"*; after
that sentence was reworded it gave `relation "a" does not exist` from *"...sort themselves into a
group"*. The file was valid every time — quote state balanced, `lessons`/`lesson_frames`/`frame_cast`
the only real `into` targets, same character set as the three files that loaded fine.

Three diagnoses were wrong before the fourth was right, and the pattern in the mistakes is the
lesson: **each one assumed the error message named the fault.** It never did.

1. `into onboarding` parsed as `INSERT INTO onboarding`. Rewording changed nothing.
2. An LLM-based linter reacting to the bare word `onboarding`. Also wrong.
3. Semicolons in prose splitting the statement. Real, and `validate_lesson.py` now rejects them —
   it caught two more the same day — but fixing them only moved the error to the next bare noun.
4. The approach was wrong. Prose does not belong in a text box that tokenises it.

The tell that should have ended it at step one: **lessons 2 and 4 loaded and lesson 3 did not.** A
per-lesson failure means per-lesson content. One file per lesson so the database names the culprit.

`db/07`-`db/10` are kept as the readable artefact — the thing to hand someone who wants to see what
will happen before it happens — but the script is how lessons land.

| # | Title | Concept | Depth | Arc |
|---|---|---|---|---|
| 2 | You Asked Until You Heard Yes | Leading questions | L100 | `investigation` |
| 3 | The Feature That Caused Nothing | Selection effect | L200 | `two_paths` |
| 4 | Three Angry Emails | Base rate neglect | L200 | `dilemma` |

14 frames each, all seven frame kinds, Maya as protagonist throughout — which the roster asks for
(`cast_members.bio` calls her "the protagonist, carries most lessons"; Sam is the *commercial*
counterpart who brings the request, not a PM lead).

> **This paragraph described a policy that was deliberately reversed.** It used to say the three
> lessons used only lesson 1's five keys and so cost zero image generation. Commit `d55b9d3`
> ("Grow the scene library per lesson instead of reusing five rooms") changed that on purpose:
> confining every lesson to five rooms made the curriculum look like it happened in one office.
> The four lessons now draw on **10 distinct keys**, and `web/scene-map.mjs` prints the real
> per-lesson breakdown from the database rather than from any document.
>
> The lazy-scene economics are unchanged and still the point — an image is drawn **once per key,
> ever**, so the marginal cost of a lesson keeps falling as the library fills. It is the *first*
> lesson to visit a room that pays, not every lesson set there.

Each has its own framework, its own concepts and its own revision cards — checked, not assumed:

- L2 *The Leading Question Test v1.0* — could they have said no; what does yes cost; did you name the solution first
- L3 *Cause or Company v1.0* — who put them in the group; name one thing that could cause both; what would a holdout cost
- L4 *Denominator First v1.0* — how many out of how many; how bad for those affected; who are they and are they load-bearing

Lesson 4's turn is deliberately **not** "ignore the loud minority". The denominator says 0.07% and
that reasoning is correct — and the three accounts still matter, because they carry 31% of revenue.
A lesson whose moral is "always check the denominator" teaches a reflex; this one teaches that volume
and severity are different questions.

### `content/lessons/002-churn-review.json` is REJECTED — do not insert it

It passes `validate_lesson.py`, and it is not publishable. **This is the single most useful thing to
know about the generation pipeline: passing validation is not the same as being any good.**

| Problem | Detail |
|---|---|
| It is lesson 1 re-skinned | `concepts_introduced` **identical** to lesson 1, `frameworks_used` identical, revision card 2 **word-for-word identical**, same premise beat for beat with Sam substituted for Maya. Two tiles, one lesson — and because search indexes concepts, both would match the same queries |
| Three numbers for one fact | Narration says "Four hundred responses", the device shows `Active 7d 312`, the principle says "The 412 answers" |
| Two undeclared payload keys | `payload.screen` on the device frame and `kind: "ladder"` on the framework. **This is NOT evidence about the generation pipeline** — see the correction below |
| Miscast protagonist | Sam is the commercial counterpart per the roster, not a PM running a churn review |
| A false comment | Its `_comment` claims "HAND-AUTHORED golden fixture" |

Committed as a specimen of what a plausible-but-derivative draft looks like. It is **not** referenced
by any SQL file.

**Correction — the two undeclared keys are lesson 1's, not Gemini's.** `001-survivorship-bias.json`
carries the same pair, hand-authored, long before any model was involved: `screen` on frame 5 and
`kind` on frame 13. `002-churn-review.json` inherited them from the fixture it was modelled on. So
they say nothing about the generation pipeline, and the earlier claim in the commit message for
`5cb1d73` that they were "the stripped `additionalProperties` showing up in real output" is wrong.
The other four grounds for rejecting that lesson stand.

Worth knowing about the pair either way: `screen` **is** declared in `FramePayload` in
`lib/types.ts` and is read by nothing — a dead field. Framework `kind` is not in the type at all.
Lessons 2-4 use neither, so they are cleaner here than the golden fixture is.

### What lessons 2-4 were checked against

There is no benchmark document in this repo. Lesson 1 is the stated golden example, so the bar is
lesson 1 plus the criteria used to reject `002-churn-review`. Measured, not asserted:

| Check | Result |
|---|---|
| `validate_lesson.py` | All three PASS |
| Cross-lesson duplication of concepts / frameworks / revision cards | **None.** Every pair is distinct; the script that catches `001`↔`002-churn-review` flags nothing among 2-4 |
| Undeclared payload keys | **Zero** — cleaner than lesson 1, which has two |
| Internal arithmetic | Verified: 71/24 = 2.96 ("three times"), 19→63 = 3.3x ("tripled"), 38.1−37.6 = 0.5 ("less than a point"), 3/4182 = 0.072% ("0.07%") |
| Frame kinds / count | All 7 kinds, 14 frames each, inside 12-20 |
| Bubble + narration limits | Max bubble 83 (same as lesson 1), max narration 127 against a 200 cap |
| Image cost | **Zero** — five already-drawn scene keys only |

**Where they are heavier than lesson 1, and it is not a defect.** Card text runs 25-50% longer on
every dimension — worst is lesson 4 at +62 chars on a principle paragraph, +46 on a rung detail, +62
on quiz feedback. This is **not** a clipping risk: `.codex-reader .card` is `overflow-y: auto` and
the comment at that rule says a card must never clip its own content. It does mean more scrolling on
a short stage, which is a pacing cost on a lesson meant to be read in a sitting. Lesson 4 is the one
to tighten first if it reads long.

> **The renderer test has NOT been run on any of the three.** STATE.md calls that the test that
> matters, and it is gated on `db/08`-`db/10` being run — a bubble across a face or a figure on a bright
> window is only visible in the real renderer. Every check above is structural.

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

### Scene image generation — built, wired into the CMS, and now used in anger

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

**The generate form was cut back to two controls on 2026-08-25.** Provider, model tier, style LoRA
and LoRA strength are now fixed hidden inputs; the Gemini model-check panel is gone from
`/cms/scenes`. None of them offered a working alternative — Gemini 429s at the provider, fal wants a
funded balance, base SD 1.5 cannot reach this register, and every generation to date ran at strength
1.0. **A dropdown whose other options fail is worse than no dropdown, because it reads as a decision
someone is expected to make.** What survives is speed and seed, which are the two knobs actually
used when an image comes back wrong, plus a line stating what will run. Every provider code path and
`checkModels()` still exist; restoring a control is re-adding a `<select>` around the same `name`.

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

**Three providers, because the first two turned out to cost money.** Chosen per generation in
the CMS; `local` is the default.

| Provider | Cost | References? | Prompt budget | Notes |
|---|---|---|---|---|
| **`local`** SD 1.5 | **Free** | No | **77 tokens** | This machine's GPU. **~95s/image** at 768x432 on the 8-step Hyper-SD default, ~173s on the 28-step baseline |
| `fal` Z-Image-Turbo | ~$0.003/image | No | Long prose | Modern quality, native 16:9, prepaid balance |
| `gemini` Nano Banana | Needs billing | **Yes** | Long prose | The only one where M7 R4.3 reference locking works |

**The reference-image column is the architecturally important one.** M7 R4.3's whole consistency
story is that each approved image joins the reference set and the next generation matches it more
closely — drift decreases as the library grows. **That only works on Gemini.** On `local` and
`fal`, the locked style prefix is the entire mechanism holding thirty rooms in one visual
register, and approving the anchor buys the next scene nothing. Good enough to answer "is a
generated scene better than the gradient at all"; weaker for building the library.

### Why local SD 1.5, and what it costs in quality

The GPU is a **GTX 1050 Ti, 4 GB VRAM**, on 8 GB of system RAM. SD 1.5 (0.9B params, 1.7 GB in
fp16) is the last image model that fits there — Z-Image-Turbo is 6B and wants ~16 GB, so
"download the open-source model" was never viable for the model actually being discussed.

> **"SDXL Hyper" is not a thing that runs here, and the name causes real confusion.** What ships is
> **SD 1.5** plus ByteDance's **Hyper-SD** speed LoRAs — SD 1.5 LoRAs, from the same authors as the
> SDXL ones. `tools/sdxl-probe/` is a *measurement* that was never wired into the CMS, and its
> verdict was no. If a revision's `model` string starts `local:stable-diffusion-v1-5`, it is SD 1.5.

**SDXL does not fit either, and the binding constraint is system RAM rather than the 4 GB of
VRAM everyone reaches for first.** Worth recording so it does not get rediscovered:
`enable_sequential_cpu_offload()` genuinely does work around 4 GB of VRAM — it streams submodules
to the GPU one at a time — but it relocates the model into *system* RAM, and SDXL in fp16 is
~6.9 GB (UNet 5.0, two text encoders 1.65, VAE 0.16) against **8.52 GB total, 2.15 GB free when
measured**. The weights would page to disk on every denoise step. So SDXL Lightning is out on this
machine no matter how few steps it needs, and the number to watch when that changes is free RAM,
not VRAM.

**The few-step technique itself was still available, from the same authors.** ByteDance ship
Hyper-SD as SD 1.5 LoRAs, and those are now the default: 8 steps instead of 28, ~95s instead of
~173s, and — unexpectedly — *better* style rather than worse, because the guidance drop that
few-step sampling requires turned out to be what the flat-vector look needed all along. See
`tools/sd15/README.md` for the measurements and the CFG/negative-prompt trap that constrains them.

Everything about this provider follows from those 4 GB and SD 1.5's age:

- **77-token prompt ceiling.** The locked Gemini prefix alone is ~350 tokens. diffusers does not
  error on a long prompt — it warns and **drops the tail**, so sending the prose would silently
  discard the camera geometry and every prohibition. `web/src/lib/images/prompt-sd15.ts` is
  therefore a **second, separate prompt contract**: ~30 tokens of style keywords, a ~40-word
  condensed subject per key, and — the one genuine upside — the prohibitions inverted into a
  **negative prompt**, which gets its own encoder pass and actually suppresses. The scene detail
  page edits both subjects side by side; the long one stays the source of truth for what a scene
  *is*.
- **768x432**, true 16:9, multiples of 8. SD 1.5 duplicates furniture as you move away from its
  512x512 training resolution; 1024x576 is where that starts in earnest.
- fp16 + attention slicing + VAE slicing + no safety checker, all four required at 4 GB. The VAE
  **decode**, not the denoise, is what OOMs the card.
- It is a **separate process**: `tools/sd15/server.py`, its own Python **3.11** venv (PyTorch has
  no 3.14 wheels), loopback-only on port 7860, returning base64 in the response body so there is
  no shared filesystem and no URL to fetch. `/cms/scenes` shows whether it is up, because a
  stopped server is the most likely cause of a failed generation. Full notes in
  `tools/sd15/README.md`.

**Verified end to end, with real images.** Five generations on the GPU at 65–93s each. The full
success path that had never run before now has: base64 → magic-byte sniff → Storage upload →
`asset_revisions` insert → dev mirror to `assets/scenes/` → daily counter. torch 2.5.1+cu121,
`sm_61`, model loads in ~12s once cached.

### The whole library the four lessons need is approved and live — 9 of 10 keys, 2026-08-25

**The four scenes this section used to describe are gone.** The scene library was wiped and
regenerated from scratch on 2026-08-24 (`web/scene-reset.mjs --delete`) once Hyper-SD landed, so
none of the old revision numbers below mean anything any more. What exists now is a fresh batch
covering **every key the four authored lessons actually use**, read from `lesson_frames` rather
than from a document.

| Key | Frames | Approved revision |
|---|---|---|
| `office-desk-cluster` **(anchor)** | 20 | rev 1 |
| `meeting-room` | 11 | rev 2 |
| `office-openplan` | 6 | rev 1 |
| `one-to-one` | 3 | rev 1 |
| `whiteboard-wall` | 3 | rev 1 |
| `office-empty-evening` | 2 | rev 3 |
| `home-desk` | 2 | rev 1 |
| `corridor-chat` | 1 | rev 2 |
| `canteen` | 1 | rev 2 |
| `whiteboard` | 1 | **Deliberately left on its gradient** — see below |

All nine carry alt text and are mirrored to `assets/scenes/`. Verified by walking lesson 1 in the
React reader with cutouts on top — **the test that matters** — with no console errors: the cast
land on the floor plane in every room rather than reading as pasted on.

**Where the newest revision was NOT the one approved.** Six keys fired twice, and the newest won
only three times. Pull every revision before choosing — `web/scene-pull.mjs` fetches the *latest*
per key, which is exactly the wrong set to judge from:

- **The anchor went to rev 1, and this is the one worth understanding.** Rev 2 was the more
  literal answer to a brief that says "closer in on a small cluster of desks" — a denser pod, more
  monitors. It also had an angled rather than straight-on camera, a thicket of desk legs through the
  middle, and a saturated lime cabinet (the palette drift the README pins to high LoRA scale). Rev 1
  is a calmer room with a wide clean floor band, and **that band is where the cast stand.** This is
  the third time the same trade has been settled the same way: *compositing wins, camera distance is
  what gives.*
- `meeting-room` rev 1 came back as a row of lounge chairs with no table; rev 2 has the table.
- `corridor-chat` rev 1 was a room, not a corridor; rev 2 has the corridor.

### `office-empty-evening` rendered as noon twice, and the fix was word order

Revisions 1 and 2 both came back in full daylight with hard sun shafts — on a key whose entire job
is the after-hours beat in lessons 1 and 4. The subject already said "at evening" and "dim cool
light", so this was not a missing instruction.

**The cause is guidance 1.5.** At the low guidance this project runs (and must run — see the
inverted finding below), the style LoRA's bright-sunlit-room prior beats a lighting adjective
sitting late in the sentence, and the neighbouring words `warm` and `pale` were actively arguing
for brightness. Two fixes in `prompt-sd15.ts`, both instances of rules already banked here:

1. **Night nouns moved to the front** — `night, dark navy sky outside black windows` leads now.
   Early tokens carry more weight, and a model can draw a dark sky where it can quietly ignore
   "dim".
2. **A negative-prompt entry naming the actual artefact** — `daylight, sunlight, sun shafts,
   sunbeams, window glare`. Same principle as the fake UI on the whiteboard: name the thing you
   fear.

Rev 3 reads as after-hours — navy walls, lit pendants, dark floor. **Its windows are still bright**,
which is a real miss, and it was approved anyway under the locked "rough scenes ship" decision: it
passes all four structural checks and the remaining complaint is fidelity, which is the accepted
cost. Do not re-open it on quality grounds alone.

> **The speed dropdown lies about the negative prompt.** It appends ", no negative prompt" to four
> of the six few-step recipes, from ByteDance's model card. The app overrides guidance to 1.5 for
> **every** speed LoRA (`scenes.ts`, `SD15_FEWSTEP_GUIDANCE`), which is above the CFG cutoff, so the
> negative prompt is always live. Confirmed in the server log: `guidance=1.5`. Believe the log, not
> the label.

**`whiteboard` is not a gap.** It carries one frame, a `framework` card, and a card frame renders
full-screen with the scene dimmed behind it — screenshotted, the background is essentially
invisible. Three attempts went: no board at all, then a **flat-design device mockup** (a blank
framed rectangle reads as a *screen* to this LoRA, so it drew monitors and fake UI), then a
duplicate of `meeting-room`. Stopping was the right allocation, and M7 R5.4's graceful degradation
is exactly what covers it.

Three findings worth more than the images:

1. **Establish the ROOM before the distinguishing object.** Leading with "one large blank white
   board, thin frame" produced a device mockup with no room at all. The frame's job is an interior
   a figure can stand in; the object that names the key comes second.
2. **A "closer in" brief cannot coexist with a clear foreground.** `office-desk-cluster` asks for a
   close view of desks while the negative prompt forbids furniture in the foreground — because that
   is where the cast stand. Asking for both returned an empty wall with a floor lamp. **Compositing
   wins; camera distance is what gives.** Any key whose brief says "closer in" inherits this.
3. **The mirror means what the database means.** `assets/scenes/{key}.png` exists only for an
   approved scene now, so a missing file is a real "no image yet" rather than a stale draft.

### A style LoRA is mandatory, and the art direction is NOT settled

**Base SD 1.5 cannot produce this project's register.** Attempt 1 came back a photorealistic 3D
render; attempt 2, with heavier anti-photorealism negatives and guidance 9.5, came back *worse* —
a high-angle photo with pseudo-text on a sign. A prior that strong is not beaten by prompt
weighting. That is why `tools/sd15/loras/` exists (gitignored; see `tools/sd15/README.md` for the
two installed files and the **unverified provenance** caveat on both).

With the flat-illustration LoRA the register arrived immediately — genuinely flat vector art. But
**a LoRA brings its own compositional priors, and for flat-design office art those are
*isometric* and *populated*** — both of which fight this project head-on, because a bottom-anchored
cutout needs a straight-on floor and a drawn person beside a cutout reads as a mistake.

| LoRA scale | What happened |
|---|---|
| **0.8** | Style exactly right. Isometric floating island, people seated at desks, lime palette, pseudo-text |
| **0.6** | People, green and text gone; camera near eye level. Flat-vector conviction weakened toward a semi-3D product render, and "completely empty room" produced furniture on a **void** — no wall, no floor, nothing for a contact shadow to land on |
| **0.7** | Current default. **Untested midpoint**, chosen because the two failures point opposite ways |

Two prompt lessons are already banked in `prompt-sd15.ts`:

- **Order the negative prompt by what actually goes wrong.** `isometric` and `people` had to move
  to the front once a LoRA was in play; early tokens carry more weight.
- **Ask for the room positively.** "Completely empty room" deletes the architecture along with the
  people. It needs `empty office room interior, visible wall and floor`.

**This is where a human with taste has to take over.** The loop is ~90s per attempt and works; what
it needs is judgment about which compromise to accept, or a LoRA better suited to interiors.

### The Gemini finding that caused all of this

**Exercised against the live API on 2026-08-06 — and blocked at the provider, not in the code.**

Four real Generate clicks, both tiers. The request assembles and is sent; Google refuses every
image model with **HTTP 429 `limit: 0`**, on both the draft and the final chain:

```
gemini-2.5-flash-image       429  limit: 0
gemini-3.1-flash-lite-image  429  limit: 0
gemini-3.1-flash-image       429  limit: 0
gemini-3-pro-image           429  limit: 0
gemini-3-pro-image-preview   429  limit: 0
```

`limit: 0` is **"not on your tier"**, not "you have used your allowance". So:

> **Image generation on the Gemini API has no free tier. It needs billing enabled on the
> `GEMINI_API_KEY` project's Google Cloud account.** The key itself is fine — listing models
> returns 200, and text models are unaffected, which is exactly why the model check passes and
> generation still fails.

**This disproves M7 R7.1's "Nano Banana 2 — free tier around 500 requests/day".** That figure was
third-party and the spec flagged it as needing verification before any spend. It is now verified,
and it was wrong. Treat the ~$0.134/image figure with the same suspicion until checked at source.

**Still unverified, and this is the important part:** the success path has never run. The base64
decode, the magic-byte sniff, the Storage upload, the revision insert, the dev mirror and the
approve flow are all written and typechecked but have never seen a real image. The first
*successful* generation is still the moment the rest of the pipeline gets tested.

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

**Routes that exist, as of 2026-08-10:**

| Route | State |
|---|---|
| `/lessons/[id]` | **The reader.** Ported from the prototype. Works anonymously |
| `/cms` | Lesson list + status controls + the artwork-health strip |
| `/cms/lessons/[id]` | **Frame review** — the reader under the secret key, plus publish controls |
| `/cms/lessons/[id]/scenes` | Per-lesson scene batch + frame scene picker |
| `/cms/scenes`, `/cms/scenes/[key]` | Scene library, generate / review / approve |
| `/` | **The homepage.** Featured lesson over the WHOLE library — search, topic/depth rail, tile grid |
| `/lessons` | The volume-ordered sub-view. Card grid + volume / story-shape filter rail |
| `/setup` | The old setup/health page, moved here |

**Every route in the app now exists. There are no 404s left.**

### `/cms/new` — built, and the drafting model is now GEMINI, not Claude

`/cms/new` (`page.tsx` + `new-lesson-form.tsx`) is the brief → draft form. A client component, for
the same reason as the scene generate form: drafting takes tens of seconds and a plain form that
sits there with no pending state is indistinguishable from a broken one.

**`lib/generate.ts` was switched from Claude Opus to Gemini.** `ANTHROPIC_API_KEY` was never
obtained and `GEMINI_API_KEY` was already set and working for text, so this was the difference
between M2 existing and M2 being blocked indefinitely. `MODEL` is
`process.env.GEMINI_LESSON_MODEL ?? 'gemini-3.6-flash'`, called with plain `fetch` like
`lib/images/gemini.ts`.

> **This is a decision about lesson quality, and lesson writing is the product.** Revisit it the
> moment an Anthropic key exists. `@anthropic-ai/sdk` is still in `package.json` and now unused —
> left there deliberately, because restoring the old path is otherwise a dependency install as well
> as a revert.

Three things the swap broke, all now fixed:

| Was | Fix |
|---|---|
| **The Effort control did nothing.** Anthropic had a first-class `output_config.effort`; Gemini has no equivalent, so the setting was read, threaded through `draftLesson`, passed into `generateLesson` — and dropped. The form still promised "fewer frames" / "full ~16-frame lesson" | Effort is now `EFFORT_FRAMES` (12 / 14 / 16) injected into the user prompt, clamped inside the validator's `FRAMES_MIN`/`FRAMES_MAX`. The labels state the numbers, so the claim is checkable |
| **The "Vol N ·" prefix never rendered** in the module dropdown. `volumes` is a to-ONE embed and PostgREST returns an **object**, but the code read `vols[0]` — always undefined, so every module looked unplaced. Silent, because the cast to `[]` kept TypeScript quiet | Reads it as an object, matching `lib/lessons.ts` and `lib/cms.ts`. Verified: the dropdown now shows `Vol 1 · Seeing Reality` |
| **`additionalProperties` is stripped** from the schema — Gemini rejects the key — so the model may return properties nobody asked for | Cannot be fixed at the provider, so it is documented at the site. `validateLesson()` is the real gate and always was: it reads its vocabulary from the live DB and enforces the closed frame vocabulary (M8 R3.2). **This weakening is not theoretical** — see the rejected lesson below, which came back with two undeclared keys |

### The public site — homepage and catalogue, done 2026-08-10

`src/components/site/` — `site-chrome.tsx` (header + footer), `lesson-browser.tsx`, `lesson-tile.tsx`,
`lesson-card.tsx`, `volume-palette.ts`.

**The homepage is the library, not a teaser.** The user's reference was a full Growth.Design
screengrab: a featured lesson at the top, then every case study as a compact colour tile beside a
search box and a filter rail. The first version here showed a hero plus six cards and a "browse all"
link, and the correction was explicit — *"the sessions should not only [be] at a volume level, this
is good for a sub menu"*. Volume is a way to order a catalogue, not a way to discover one. `/lessons`
kept the volume rail and is that sub-view; `/` is the front door and filters by **topic and depth**.

**`LessonBrowser` is a client component, and that is a deliberate reversal** of how the rest of the
site filters. The catalogue's rail is server-rendered links because they are few and they deep-link.
Search is neither: a recurring reader expects the grid to narrow as they type, and a round trip per
keystroke is a Supabase request per keystroke. The whole curriculum arrives with the page, so the
server has nothing left to tell us. With JS off you get every lesson and no filters — a degraded
browse, not a blank page.

Search matches title, premise, module, volume, arc, depth **and the concept slugs**, which are never
displayed. Someone who half-remembers "survivorship bias" is searching for a tag, not a title. Terms
match in any order — "churn maya" and "maya churn" find the same lesson (verified).

Facet counts are computed against the search result but ignore the *other* facet's selection, so a
count says what that filter would give you rather than what it gives you alongside everything else.
A rail whose numbers all collapse to 0 on the first click is a rail nobody trusts.

**`difficulty` and `concepts` were dead columns and are now wired.** Both have existed in
`db/01-schema.sql` since the start and `tools/lesson_to_sql.py` never wrote either, so they were
empty on every row — the depth filter and concept search would have been silently useless. The
generator now carries `lesson.difficulty` and `meta.concepts_introduced` through, `validate_lesson.py`
checks difficulty against **the schema's own CHECK regex** (read out of the SQL, not copied), and
lesson 1 is tagged `L100`.

> **`db/07-insert-lesson-001.sql` has been regenerated and NOT yet run.** Until the user runs it,
> lesson 1 has no difficulty and no concepts, so the **Depth group does not render** and concept
> search finds nothing. Verified in the browser: that is exactly what it does, degrading to a
> hidden group rather than an empty one. Safe to re-run; it does not touch status/visibility.

Depth labels (`L100` → "Foundations" … `L700` → "Executive") are an **editorial choice**, not
something the schema dictates. They live in `DEPTH_LABEL` in `lesson-tile.tsx` and nothing else
names a level, so change them there and the site follows.

Verified in the browser: no console errors on any route, the reader's **"All lessons" link no longer
404s**, search narrows and "Clear everything" restores, and no horizontal overflow at 375px.

**One trap paid for on the tile.** At two columns on a 375px screen the 16:9 tile is 87px tall and
its badge row, two-line title and module line need ~130 — and because the tile is `overflow-hidden`,
the excess was cut off with `scrollHeight` still reporting no overflow. Nothing but measuring the
children finds that. Fixed with `min-h-[136px]`.

Verified in the browser: no console errors on any of the three routes, the reader's **"All lessons"
link no longer 404s**, the volume filter narrows and the facet counts follow it, and there is no
horizontal overflow at 375px.

| Decision | Why |
|---|---|
| **Card art is the lesson's OPENING SCENE image**, not a colour block alone | The approved `office-openplan` PNG is what renders on lesson 1's card — verified 200, `image/png`, 403 KB — under the reader's own `saturate(55%) brightness(78%)` treatment, with the volume colour washed over it. A lesson whose opening scene is undrawn gets that scene's **reader gradient** instead, so the no-artwork case is a duller card rather than an empty one |
| **Colour is assigned per VOLUME, never per lesson** | Nine is a number a reader can learn, so the colour eventually means "this is a Measuring Products lesson". A per-lesson colour or a hash of the title looks identical on the first screen and carries no information on any later one |
| **The catalogue's filter rail is built from the lessons present, not from the 9 seeded volumes** | A rail offering eight filters that all return nothing describes the seed data, not the curriculum. The **homepage's** curriculum map does show all nine, because there it is the shape of the thing being built rather than a control |
| **The header is NOT on the reader** | A reader is a full-attention surface with its own back link and completion screen; a sticky site nav above a 16-frame story competes with the frame |
| **No sign-in link anywhere** | Auth is M3 and does not exist. A nav item that leads nowhere is worse than an absent one |
| **The CMS link renders only when the CMS is open** | New `isCmsOpen()` in `lib/cms.ts`, which `assertCmsOpen()` now calls — one predicate, not two. Without it the deployed site would carry a nav link to a route that throws |
| **The empty state names WHICH switch is probably missing** | "Published" and "public" are separate axes, so the likeliest cause of an empty catalogue is a published members-only lesson, not an empty database. It says so, and links `/setup` for the other case |

**`listPublicLessons()` now returns `coverSceneKey` + signed `coverUrl`**, via a second query
(`readCovers`) rather than an embed: PostgREST cannot both aggregate `lesson_frames(count)` and take
the first row of that same relation in one select. Signing is batched through the existing
`signLessonAssets`, and **every failure path in it falls through to the gradient** — card art is
decoration and must not be able to fail a page.

**The setup page's own explanation was stale and is fixed.** It claimed *"All zeros is the correct
result"*, which stopped being true when migration 002 granted anon reads on the curriculum spine —
the page now reads 9 volumes / 12 modules / 1 lesson / 30 scenes / 4 cast / 28 poses, so it was
telling you correct output was a failure. It now says non-zero is correct, that **a zero means the
seed or migration 002 did not run**, that `lessons` counts only published-and-public rows, and that
the seven learner tables are absent from the list on purpose — which this page cannot prove, and
migration 002's verification query can.

### The reader — ported, working, anonymous

`src/components/reader/` — `lesson-reader.tsx`, `reader.css`, `scene-fallbacks.ts`. One component
serves both the learner route and the CMS review page, deliberately: **a review surface that shows
frames as fields tells you the data is present, not that the lesson works.** The failures worth
catching — a bubble across a face, a figure on a bright window, a card that does not fit — are only
visible in the real renderer.

- All CSS is scoped under `.codex-reader` because the prototype's `--ink` is near-BLACK while the
  app's `--color-ink` maps to near-white. Sharing that token would invert every speech bubble.
- Progression is a **reducer**, not separate `useState` values. See the traps section — this is a
  correctness requirement, not tidiness.
- The reader sets `background-image` as a **longhand only** and never touches the `background`
  shorthand, which makes the prototype's tiling bug structurally unreachable.
- New beyond the prototype: a **completion screen** (next lesson / all lessons / read again) and a
  back link above the stage. The prototype simply stopped on the last frame.

### Lesson 1 is LIVE, locally

`published` + `public`, so `http://localhost:3000/lessons/1` renders for an anonymous visitor with
no sign-in. That works because migration 002 grants anon read on `status='published' and
visibility='public'` (lessons, frames, frame_cast) and 003 grants anon Storage reads — **no new
migration was needed.** Reverting is one click on `/cms/lessons/1`.

### The 28 cutouts are in Storage — they were not before

`cast_poses.storage_path` was **null on all 28 rows**, so every figure was missing from every frame
in the React reader. It was invisible for two reasons: a missing cutout degrades silently by design
(M7 R5.4), and the prototype reads local files instead of Storage, so it looked perfect there.

Fixed by `web/scripts/upload-cutouts.mjs`, which replaces the manual "drag 28 files into the
Storage UI then run `db/06-record-cast-paths.sql`" step:

```bash
cd web && node --env-file=.env.local scripts/upload-cutouts.mjs
```

It uploads the **trimmed** cutouts (the renderer's scale maths is denominated in the tallest trimmed
height, and an untrimmed canvas is ~93% transparent, so CSS would be positioning empty pixels),
records all 28 paths, and verifies each is reachable. Idempotent. `db/06` remains the reference for
what it does.

**`/cms` now carries an artwork-health strip** reporting three distinct states — no path / path but
no file / usable — because they have three different fixes and every one of them is otherwise
completely silent.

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

Nothing is broken. Two servers, then read the state below.

1. **Dev server:** `cd web && npm run dev`. Lesson 1 is live at `/lessons/1`.
2. **Local SD 1.5, only if generating scenes** — not needed to run the site:
   ```
   tools\sd15\.venv\Scripts\python.exe tools\sd15\server.py
   ```
   Wait for `ready`. `/cms/scenes` shows a green banner when it is up and the exact command when it
   is not. No key, no quota, nothing to enable.
3. `ANTHROPIC_API_KEY` is still absent and only `/cms/new` (lesson generation, M2) needs it.
   `GEMINI_API_KEY` and `FAL_KEY` are set. Next.js reads env at boot — restart after any change.

## What the user asked for next, in their words

> "we also have to work on the home page for this and finalize the cms also make this live"

That is three pieces of work, and the third has a hard prerequisite the first two do not.

### 1 · Homepage + `/lessons` catalogue — **DONE 2026-08-10**

See "The public site" above.

### 2 · Finish the CMS

`/cms/new` is the last 404. `draftLesson` is written; it needs the Anthropic key and a form.

### 3 · Going live — READ THIS BEFORE DEPLOYING

**The CMS has no authentication.** `assertCmsOpen()` refuses to serve it from a production build
unless `CMS_ENABLED=true`, and that guard is the only thing standing between a deployed site and a
stranger being able to publish lessons, generate images against your keys, and reassign artwork.

> **Deploy with `CMS_ENABLED` unset.** The public site and the reader work without it. Do NOT set it
> to `true` on a public deployment until M3 auth and an admin role check exist — at which point
> `assertCmsOpen()` should be deleted rather than kept, because leaving it looks like authorization
> while checking nothing about who is asking.

**The production build has now been run, and the CMS guard is verified — 2026-08-20.** Both were
untested until today; `npm run build` had never been run in this project at all.

| Check | Result |
|---|---|
| `npm run build` | **Passes.** Compiled in 15.2s, TypeScript clean |
| Route rendering | **Every route is dynamic (`ƒ`)** — nothing prerenders, which is why `assertCmsOpen()` does not throw during the build even though it throws at request time |
| `next start`, `CMS_ENABLED` unset | `/` `/lessons` `/lessons/1` `/setup` → **200**. `/cms` `/cms/scenes` → **500**, and the log carries `assertCmsOpen()`'s own message, so it is the guard firing and not an unrelated fault |
| Public pages under production | Homepage rendered the featured lesson, `/lessons/1` rendered `.codex-reader` |
| Secrets | `.env*` is gitignored; the only tracked env file is `web/.env.example` and it holds placeholders. **Safe to push to a remote** |

So the deployment story in this section is no longer theory: the guard does hold in a real production
build, and the public site works without it. That was the single riskiest untested assumption about
going live.

Other deployment facts:

| | |
|---|---|
| **No git remote** | Local-only repo. Vercel needs one. This is the mechanical blocker |
| Env vars on the host | The two Supabase keys. `GEMINI_API_KEY`/`FAL_KEY` only if generating in prod, which you should not |
| **Scene generation cannot run on Vercel** | SD 1.5 needs the local GPU. Authoring stays local; the deployed site only ever reads approved artwork from Storage. That is by design, not a limitation to fix |
| Storage is not in Postgres backups | M8 R6.3, still open. The 4 scenes and 28 cutouts are the irreplaceable assets |

## Blocked on the user

1. ~~Run the lesson SQL files.~~ **Done — and superseded.** Lessons now load with
   `web/scripts/insert-lesson.mjs`, which needs nothing from you. All four are in the database.
   ~~What IS still yours: on `/cms`, publish lessons 2-4.~~ **Done** — `/cms` shows all four at
   `PUBLISHED` as of 2026-08-25.

   <details><summary>the old SQL-paste instructions</summary>
   - `db/07-insert-lesson-001.sql` — regenerated, now carries `difficulty` and `concepts`, which the
     homepage's depth filter and concept search read.
   - `db/08-insert-lesson-002.sql`, `db/09-insert-lesson-003.sql`, `db/10-insert-lesson-004.sql` —
     one paste each, NOT concatenated. They land as `draft` + `members`.
   </details>
2. The two RLS verification queries above — **still never run**, and they are the highest-value
   untested thing in the schema now that a lesson is genuinely public.
3. A git remote, for deploying.
4. Nothing blocks artwork or authoring.

---

## Next steps, in order

1. ~~`/lessons` catalogue + real homepage, setup page moved to `/setup`.~~ **Done 2026-08-10.**
2. **`/cms/new`**, which needs `ANTHROPIC_API_KEY`. The last 404 in the app.
3. **Auth (M3)** — the gate on deploying the CMS, and what lets `assertCmsOpen()` be deleted.
4. **Deploy** — git remote → Vercel, `CMS_ENABLED` unset until 3 is done.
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
| **SD 1.5 gets its own prompt module, not a truncated one** | 77 tokens against the Gemini prefix's ~350, and diffusers drops the tail *silently*. A shared prompt would mean the prohibitions vanish with no error — the invisible kind of failure. `prompt-sd15.ts` is keyword-shaped because SD 1.5 matches vibes rather than following instructions, and the prohibitions move to a negative prompt where they actually work |
| **The image model runs as a separate local service, not in-process** | PyTorch is Python and needs 3.11; loading SD 1.5 takes 20-40s, so a per-image CLI would pay that every time. One resident process on loopback, base64 over HTTP, no shared filesystem |
| **Generated scenes are also mirrored to `assets/scenes/` in dev** | The prototype renderer probes exactly that path. Production writes only to the bucket — a deployed server has no repo to write into |
| **Rough generated scenes ship; perfect ones are not worth waiting for** | A background's job is to set context, which a gradient cannot do at all. Aesthetic quality is an accepted cost while this is pre-commercial. The bar is the four structural checks in open question 1, not fidelity to the authored prose |
| **git is local-only** | No remote. A remote will be needed for Vercel deploy at step 5. Commits authored as `Pavan042 / pavanchaudhari0@gmail.com` (personal, pre-existing global config) |

---

## Traps already paid for

- **Never describe a checkerboard** in an image prompt. A checkerboard is how an editor
  *renders* transparency; asked for one, the model paints one, producing an opaque image.
  Cost a full regeneration round.
  - **This generalises, and it has now cost three separate rounds.** A blank framed board became a
    device mockup. Blank sign boards became a legible shop sign — and escalating the denial made the
    lettering *clearer*. **Naming a thing in the positive prompt summons it no matter how the
    sentence denies it.** If you do not want it drawn, it belongs in the negative prompt and nowhere
    else.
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
- **A SEMICOLON IN LESSON PROSE BREAKS THE INSERT. This is the real one, and `validate_lesson.py`
  now rejects it.** Lesson 3 shipped a principle titled *"Users chose the feature; you did not
  assign it"*. The generated SQL was **valid** — two quotes on the line, the semicolon inside the
  literal, quote state balanced across the file — and Supabase answered
  `ERROR: 42P01: relation "two" does not exist`. The editor cuts a statement at a semicolon
  **without respecting string literals**, so everything after it was parsed as SQL, and it reached
  *"...accounts into two groups..."*.
  - **The diagnosis took two wrong turns. Do not repeat them.** First theory: `into onboarding` was
    being read as `INSERT INTO onboarding`. Rewording it changed nothing. Second theory: the bare
    word `onboarding` was tripping an LLM-based detector. Also wrong. Both failed for the same
    reason — they assumed the *warning* named the fault. The fault was punctuation, and Postgres,
    not the linter, is what finally said so.
  - **The tell that would have found it in one step:** lessons 2 and 4 ran, lesson 3 did not. A
    per-lesson failure means per-lesson *content*, not a paste problem and not an editor problem.
    One file per lesson so the database tells you which lesson is wrong.
  - **Enforced now.** `validate_lesson.py` walks every authored string in `lesson`, `frames` and
    `revision_cards` and errors on any `;`. It caught two more immediately — lesson 4's revision
    card and the rejected `002-churn-review` — so this was never a one-off. An em dash, a comma or a
    full stop reads the same and costs nothing.
  - **Separately, the "creates a table without enabling RLS ... `onboarding`" warning is advisory and
    wrong.** These files contain zero DDL. Prove it rather than trusting the warning:
    `grep -oE "^[a-z_]+" db/08-*.sql | sort -u` yields only `begin commit delete insert on select
    values`. **"Run and enable RLS" is the safe button** — it can only act on a table the query
    creates, and there is none. Never **Run without RLS**: the answer to a bogus warning is never to
    disable the control it names.
  - **Do not rewrite lesson vocabulary to satisfy that warning.** "Onboarding" is ordinary PM
    language. Semicolons are the thing to remove.
- **Supabase SQL Editor warns "destructive"** on any `DROP`. Our migrations use
  `drop policy if exists` before each `create` because Postgres has no
  `create policy if not exists`. Safe; safe to re-run.
- **Explicit ids don't advance identity sequences** — every seed file ends with `setval`.
- **Change the storage PATH when replacing an image**, don't overwrite. A cached signed URL
  serving stale bytes looks exactly like "the regeneration didn't work". The CMS does this
  automatically — every generated scene gets a fresh uuid.
- **Artwork is encoded to WebP by us, offline — never by Vercel, per request.** The optimiser
  did the right thing and billed for it: a transformation plus a cache write per distinct
  (image, width, quality), re-paid whenever its cache turns over, against a 5,000-transformation
  allowance this curriculum's 58 originals can exhaust on their own before any real traffic
  arrives. It was also a request-time answer to a question settled offline — the art is drawn
  once, on a GPU, and a scene's path is content-addressed, so "has this changed" is NO by
  construction. `npm run images` (scripts/build-image-variants.mjs) writes every original into
  the bucket as WebP at 256/384/768 as `<original>-w<width>.webp`; a custom `next/image` loader
  points at those files and `/_next/image` is never touched. **Run it after adding art.** A
  missing variant is not a broken page — /api/art serves the original under a one-minute cache —
  but it is the big file.
- **The width ladder is a contract between three files, not a preference.** `LADDER` in
  `src/lib/images/ladder.ts`, `deviceSizes`+`imageSizes` in `next.config.ts`, and what the encoder
  actually wrote must be the same three numbers. `next/image` stamps each srcset entry with a `w`
  descriptor and the browser chooses on it; a width listed in the config but never built is not a
  404 — the loader rounds up to a rung that exists — it is worse, because the browser made its
  bandwidth decision on a number that was a lie. Change one, change all three, re-run the encoder.
- **The encoder must never upscale, and that is load-bearing.** `withoutEnlargement: true` is what
  makes a rung `min(rung, source width)`, exactly as the optimiser behaved. `intrinsicHeight()` in
  player/frames/cast.tsx recovers a pose's true height by undoing the srcset density descriptor,
  and its whole premise is that the file it got back is the pose at its own full size. That is also
  why both cast rungs are built even though every pose is narrower than either: the `1x` and `2x`
  candidates have to stay **distinct URLs** or the density division collapses and every retina
  figure comes out half height.
- **A model appearing in Google's `/models` list does not mean the key can call it.** All six
  image models list fine on a project with no billing, and every one answers 429 `limit: 0` when
  actually called. There is no cheap callability probe — the only test is a real generation, which
  costs money when it works — so the tiers are fallback *chains* that skip the unavailable, and
  the model-check UI prints the caveat instead of pretending to have checked.
- **`limit: 0` in a 429 is not rate limiting.** It means the model is not on your tier at all.
  Conflating the two sends you off to wait for a reset that will never help. The code branches on
  it: `limit: 0` advances to the next model in the chain, any other 429 stops and reports.
- **A gate read from `useState` inside a callback is not a gate.** The reader's first version
  checked "has this quiz been answered?" against captured state, so rapid input evaluated several
  presses against one stale snapshot: two Backs moved one frame, and 22 quick arrow presses sailed
  straight past a quiz that must block. All progression now lives in a **reducer**, so each input is
  evaluated against the state React actually holds. Verified with 40 rapid presses. If you add
  another gate — a required interaction, a minimum dwell — put it in the reducer, not in a callback.
- **`background` shorthand + longhand is a real bug, not a lint nit.** React warns about mixing
  them, and the warning was pointing at the same defect that made scenes tile: the shorthand resets
  `background-size` to `auto` and `background-repeat` to `repeat`. A gradient IS a background-image,
  so nothing ever needs the shorthand. The React reader avoids it entirely.
- **Two overlays can both be "current".** The completion screen rendered on top of the final
  `lookahead` frame — two cards, both illegible — because `done` did not suppress the frame's own
  overlays. Any new full-stage layer needs to say what it hides.
- **`web/scene-pull.mjs` downloads the LATEST revision per key, which is the wrong set to judge
  from.** Six keys had two revisions and the newest won only three times — including the anchor,
  where rev 1 beat rev 2. Reviewing only the latest silently discards half the candidates and reads
  exactly like "these are the images we got". Use `web/scene-pull-all.mjs`, which pulls every
  revision of any key that has more than one, named `key-revN.png`.
- **A coordinate click on `/cms/scenes/{key}` lands somewhere else.** The page reflows as the
  ~300 KB revision PNGs decode, so the button measured in a screenshot has moved by the time the
  click fires — twice this landed in the reject-note field instead of Generate. Approve and reject
  are plain progressively-enhanced forms (`name="alt_text"` + hidden `revision_id`), so the reliable
  route is to fill the field and `requestSubmit()` the form that contains the matching hidden input.
  Same server action, same validation, no layout race.
- **The prototype and the app read artwork from different places.** `prototype/` reads
  `assets/cutouts-trimmed/` and `assets/scenes/` off disk; the app reads Supabase Storage. **The
  prototype looking right proves nothing about the app** — 28 unwired cutouts were invisible in
  exactly that gap. Check the artwork strip on `/cms`, which reports what Storage actually has.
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
- **GPU: GTX 1050 Ti, 4 GB VRAM**, 8 GB system RAM. This is why the local image model is SD 1.5
  and not anything newer — see the provider table above
- **Python 3.11** also installed, at `C:\Users\Pavan\AppData\Local\Programs\Python\Python311`.
  `tools/sd15/.venv` uses it because PyTorch has no 3.14 wheels. The pure-stdlib tools in
  `tools/` still run on 3.14 and must keep doing so
- Project root: `D:\Claude Projects\PM learning Projects`
- Dev server: `.claude/launch.json` defines `codex-web` on port 3000 (`cd web && npm run dev`), now
  with `"autoPort": true`. **Next 16 refuses a second `next dev` in the same directory whatever port
  you give it** — it holds a per-directory lock, so autoPort alone does not let two sessions each run
  one. A second session must point its browser at the server that is already up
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

### The remaining 20 scene keys were authored and drawn — 2026-08-25

`SD15_SUBJECTS` now covers **all 30 keys**. The 20 written in round three are a deliberate
departure from "generate only when an authored lesson needs one": authoring is free, the GPU is
otherwise idle, and a full library means the next lesson can be set anywhere in the index without
stopping to draw a room first. The per-key-once economics are untouched.

Two briefs could not be honoured as written, and both were resolved the way the index already
resolves this class of problem:

- **`call-multi`** asks for "a grid call seen over a shoulder". A grid of participants is a grid of
  *people* (structural rejection 1) made of interface tiles (rejection 4). It renders as a room with
  a blank wall screen, and **the call belongs on a `device` frame** — which is M7 R3.3's standing
  answer: the picture supplies the shape of a screen, the app supplies what is on it.
- **`conference-audience`** asks for "faces indistinct", which invites the model to draw people
  badly rather than not at all. It renders as empty seats. Same meaning, and the only version a
  cutout can stand in front of.

The two night keys (`call-headset-night`, `home-desk-night`) were written night-nouns-first from
the start rather than after two daylight failures, which is the one lesson `office-empty-evening`
cost in full.

**Result: 27 of 30 keys are live.** `whiteboard` stays on its gradient by the earlier decision;
`retail-checkout` and `retail-street` are new gradient keys, explained below.

#### The hit rate collapses outside the office, and that is the headline

Pass one of round three scored **2 clean passes out of 8**. Every failure was a non-office key —
`call` came back a living room with a television, `coffee-shop-window` a corridor with radiators,
`factory-floor` **a car dealership with a yellow truck**. The nine office keys had landed first or
second try.

The cause is the style LoRA: its prior is office and domestic interiors, so asking for anything
else gets the nearest thing it knows. Budget two or three attempts for any key outside that
domain, and one for anything office-shaped.

#### Four prompt rules, each paid for

1. **Lead with the distinguishing OBJECT, not the room's name.** "an empty home office corner"
   bought nothing; "a wooden desk with a blank monitor and a webcam" fixed it in one attempt. A
   room name is a category, and a category is exactly what a weak-adherence model substitutes
   freely within.
2. **A camera position is not a drawable object.** `conference-audience` asked for an auditorium
   "seen from the stage" and got the stage seen from the audience, with no seats anywhere. Naming
   the seats and telling them to *fill the frame* worked. `townhall` needed the same phrase; without
   it the model rendered the room and simply skipped the rows.
3. **Banning one wrong room moves the model to the next wrong room.** `home-kitchen-table` gave a
   living room; once sofas were negated it gave a **bedroom**. It took banning every domestic
   non-kitchen at once, plus leading with the cupboards and worktop, to land a kitchen on attempt
   three.
4. **THE CHECKERBOARD TRAP, THIRD CONFIRMED INSTANCE — and the most useful thing here.**
   `retail-street` said "blank unlettered signs" and drew a lettered sign; escalating to "completely
   blank empty sign boards with nothing written on them" drew a *more* legible one. **Naming a thing
   in the POSITIVE prompt summons it, even when every word around it is a denial.** Suppression is
   the negative prompt's job. This is the same failure as asking for a checkerboard and getting a
   painted one, and asking for a blank framed board and getting a device mockup.

#### The review rubric, and why two keys were abandoned

Adopted mid-run because fire-and-forget was shipping junk and unlimited retries would never end:

- **Structural — pass/fail, no leniency.** The four in open question 1. Any one is an automatic
  regenerate.
- **Identity — 0/1/2.** 2 = unmistakably this room · 1 = generic but not contradictory · 0 = reads
  as a *different place*.
- **Ship at 1 or 2. Regenerate only at 0. Hard cap of two retries per key**, then take the best, and
  if it is still failing leave it on the gradient.

The cap is what makes this finishable, and it is what retired `retail-checkout` and `retail-street`.
Both hit three attempts. Retail is precisely where the LoRA's prior *is* shop signage, so every
attempt came back carrying letterforms — `TUPOOR`, `DRASTHIERS`, `SAPROPIER`. Legible text is a hard
reject under M7 R3.3, so **shipping them was never an option and the gradient is the correct
outcome**, not a gap to fill later. Do not reopen these without a different LoRA.

The keys shipped at 1 rather than 2, worth knowing before using them: `meeting-room-glass` is a
plain breakout room and does not deliver "seen from outside through glass"; `workshop-table` is an
office credenza wall with no scattered materials; `townhall` has a screen and a platform but no rows
of chairs.

### Three reader layout bugs, found and fixed by walking the lessons — 2026-08-25

All three were invisible until real backgrounds went in, and **all three hid text**. They are also a
chain: fixing each one exposed the next, which is the argument for walking every frame rather than
checking one.

1. **The narration card painted over speech bubbles.** Lesson 1 frame 15 left the single word
   "exports." legible. Fixed by moving the *narration*, not the bubble — a bubble carries a tail
   pointing at a speaker, so relocating it breaks the link between the words and who said them,
   while the narration card is nobody's line and has no anchor to lose. It drops to the floor
   (`.narration.low`) only when it would actually collide.
2. **Bubbles were guillotined by the stage.** The stage is `overflow: hidden`, so a bubble anchored
   above a tall figure on a short stage did not overflow visibly — it lost its first line silently.
   At 375px a three-line bubble started 23px above the stage. Now clamped, same as the separation
   pass already clamped its lift.
3. **...which then exposed a collision the old code could not resolve.** With both bubbles clamped
   into the stage they landed at the same height, and the 8%-at-a-time sideways push shoved one
   clean off the left edge. **An incremental push assumes each step buys separation, and that stops
   being true at the stage edge.** Replaced with pinning the two to opposite edges in one move — the
   widths genuinely fit (~157px each in a ~343px stage), so side by side is achievable exactly when
   the incremental version was about to give up.

Verified on lessons 1 and 4 at 375px and desktop: no clipping, no overlap, no console errors.

### The lesson pipeline is built, and blocked on a 20-requests-per-DAY quota

Built 2026-08-26 for the "20+ lessons" goal. Three pieces:

| File | What it does |
|---|---|
| `content/briefs/volume-1.json` | 22 briefs, two per module, for Volume I modules 2-12 (all empty). Each names the **concept and the turn**, because a brief that names only a topic produces a lesson with no moment in it |
| `web/src/app/api/cms/draft-lesson/route.ts` | One lesson per POST. Exists so the batch reuses `generate.ts` — the prompt, the DB-derived schema and the validator — rather than keeping a second copy that would drift |
| `web/scripts/batch-lessons.mjs` | Sequential driver, `--limit` / `--only`, plus a **duplicate pass** over card titles and lesson titles, because passing validation is not the same as being any good |

**It does not work yet, and the reason is quota, not code.**

> **The Gemini free tier allows 20 `generateContent` requests per DAY, and the
> limit is shared across models.** `gemini-3.6-flash` and `gemini-flash-latest`
> both report `limit: 20`; `gemini-pro-latest` reports **`limit: 0`**, the same
> "not on your tier at all" signal the image models gave. Only
> `gemini-flash-lite-latest` had quota left, and it is too weak — it returns a
> structurally sound lesson with **zero card frames**, failing the same way on the
> retry.

So 22 lessons cannot be drafted in a day on the free tier even if every one
succeeded first time, and each may take two attempts. **This needs billing on the
`GEMINI_API_KEY` project, or an `ANTHROPIC_API_KEY`** — and STATE.md already says
lesson writing is the product and to revisit the model choice the moment an
Anthropic key exists. This is that moment.

#### Four bugs found on the way, all fixed, none of them about briefs

The first three all produced the *same* misleading symptom — the validator
reporting `a lesson is 12-20 frames; got 1`, which reads like a bad brief and
never was one.

1. **`payload` was an object with no declared properties.** It was
   `{ type: 'object', additionalProperties: true }`, and `additionalProperties`
   is stripped before sending because Gemini rejects it — so what went over the
   wire was an object type with nowhere to write. The model returned `{}` every
   time and every card frame failed. Now declared as the union of all kinds'
   payloads; `validateLesson()` remains the per-kind gate.
2. **`maxOutputTokens: 16000` was not enough, because thinking tokens come out
   of the same budget.** Raised to 32000 with `thinkingConfig.thinkingBudget`
   capped at 4000. A truncated run is now reported as one: `finishReason` is
   checked on every response, not only when the text is empty.
3. **`minItems`/`maxItems` on the frames array make Gemini reject the entire
   request** with a bare `400 INVALID_ARGUMENT` naming nothing. Bisected against
   the real schema — removing exactly those two keys returns 200. **They work on
   a small toy schema**, which is what makes this worth recording: a five-line
   repro will tell you they are fine.
4. **An array-of-arrays at `frames → items → payload → rows → items → items` is
   also rejected.** Device rows are `[label, value]` pairs at runtime, so the
   schema asks for `{label, value}` objects and `normalizeDeviceRows()` converts
   them back before validation.

Also added: transient 503/429 retries with backoff (4s, 12s, 36s) inside
`generateLesson`, kept separate from the two validation attempts so a busy
minute at the provider does not cost a brief its only real retry.

### The reader on a phone — three faults, 2026-08-26

Found by looking at it on an actual handset, which nothing else in this project
had done. All three were invisible at desktop width.

1. **The cast overlapped in 9:16.** `FIG_PCT` is denominated in stage HEIGHT,
   which keeps the roster's relative heights (a 632px Sam stays taller than a
   594px Maya) and says nothing about whether two figures fit side by side. On
   16:9 a figure lands at ~19% of the width. Rotate to 9:16 and the same 66% of a
   much taller box becomes ~49%, so two characters simply covered each other.
   Now clamped by `FIG_MAX_W` (0.3 of stage width), which **never binds on 16:9**
   — desktop is byte-identical.
2. **Sizing ran once, in `onLoad`, and never again.** So the aspect toggle could
   not resize anything: a figure kept 66% of a stage that had just changed shape.
   Moved into `layout()`, which already re-runs on frame change, resize and
   toggle. It is a **separate pass** from the bubble loop on purpose — that loop
   skips anyone who is not speaking, so folding sizing into it would leave silent
   characters unsized.
3. **The default aspect was wrong on a phone.** At 375px the 16:9 stage is
   343x193, and a framework card with three rungs needs about twice that, so
   cards read as cut off rather than as scrollable. 9:16 gives 343x610 — same
   stage, three times the height, and all three rungs fit with room to spare. Now
   the default under `(max-width: 820px) and (orientation: portrait)`, set once on
   mount and deliberately NOT re-applied on rotate: once a reader touches the
   toggle the app should stop having opinions.

Also added an explicit `viewport` export permitting zoom to 5x. Next's default
already allows it, but stating it stops someone later adding `maximum-scale=1`
for a keyboard-jump fix and silently removing pinch-to-zoom, which is how that
accessibility regression usually arrives.

**The general lesson: a fixed-aspect stage has two constraints and this code only
ever checked one.** Anything sized against stage height needs a width clamp too,
or it breaks the moment the stage changes shape.

## Fixed defect — the narration card covers speech bubbles

Found on 2026-08-25 walking lesson 1 with the new backgrounds in. On frames carrying **both**
narration and dialogue from a left-standing character, the yellow narration box is painted **on top
of** the speech bubble. Frame 15 is the worst case: the only legible fragment of Maya's line is the
word "exports." Frame 11 clips the first words of Dev's.

**This is a layout bug, not an artwork bug** — it reproduces on a gradient too. Real backgrounds
just made it obvious, because a bubble over a flat dark rectangle still reads.

The fix belongs in the same separation pass that already handles bubble-vs-bubble collision; the
narration card is simply another occupied rectangle on the stage that the pass does not know about.
The locked constraint still binds: **separate by lifting, never by lowering a bubble onto a face.**

## SEO — rebuilt, 2026-09-05

The site had good bones (`metadataBase`, generated `robots.txt` and `sitemap.xml`, self-hosted
fonts, an AVIF image proxy) and three defects that cancelled most of the benefit.

**What was actually wrong**

| | Was | Now |
|---|---|---|
| Lesson `<title>` | `Lesson` — the same static string on all 26 | The lesson's own title, from `generateMetadata` |
| Lesson description | The site-wide tagline on all 26 | The lesson's `premise_situation`, trimmed at a word boundary |
| Indexable lesson text | ~120 words. The player is a client component showing one frame; frames 2-16 existed only in React state | ~660 words. A server-rendered transcript carries every frame |
| Structured data | None | `WebSite` · `Person` · `Course` · `LearningResource` · `ItemList` · `BreadcrumbList` · `FAQPage`, one `@graph` per page, shared `@id`s |
| Canonical URLs | None anywhere | Every page. `/lessons` is canonical for all its filter permutations |
| Share image | `twitter:card` promised `summary_large_image`; no image existed | A generated card per lesson plus one for the site, prerendered at build |
| Missing lesson | HTTP 200 saying "not available" — a soft 404 | `notFound()`, so a real 404. Same words, moved to `not-found.tsx` |
| `/cms`, `/setup` | `robots.txt` disallow only, which prevents crawling but not indexing | Also `noindex` in their own metadata |
| `/lessons` | Orphaned — nothing on the site linked to it | Linked from the homepage nav and the "Browse all" CTA |
| Lesson rendering | Dynamic, four queries per visit | Prerendered per lesson, hourly ISR |

**URLs changed.** `/lessons/1` is now `/lessons/1-the-users-who-arent-there` and the numeric form
answers **308** to it. The id stays at the front deliberately — one match resolves it, no new column,
no uniqueness constraint on titles, and retitling a lesson cannot break a link. Everything that
builds a lesson URL goes through `lessonPath()` in `src/lib/seo.ts`, so the link, the canonical tag
and the sitemap entry cannot drift apart.

**New files:** `src/lib/seo.ts` (every machine-readable claim the site makes), `src/lib/og-font.ts`,
`src/components/og/card.tsx`, `src/components/player/transcript.tsx`,
`src/app/{opengraph-image,manifest}.ts[x]`, `src/app/lessons/[id]/{not-found,opengraph-image}.tsx`,
`src/app/feed.xml/route.ts`, `src/app/llms.txt/route.ts`.

### READ BEFORE BUILDING AUTH (M3)

`src/app/lessons/[id]/page.tsx` reads through `createSupabaseBuildClient()` — the anon key with
**no session attached** — which is what lets the route prerender. While M3 does not exist this is
exactly equivalent to what shipped before: every session is anonymous, every published lesson is
public, RLS returns the same rows either way. **The moment a lesson can be visible to one reader and
not another, it is wrong** — a prerendered page is one page for everybody. Delete `READ_AS_ANYONE`
and the `revalidate` export and the route goes back to dynamic. The tripwire is written into the
file above the constant.

### The domain moved — 2026-09-05

The site is **https://www.thepmcodex.com**. `pm-codex-eight.vercel.app` bought on Vercel, replaced
the same day the SEO pass shipped, which is the cheapest moment to move: one page was indexed.

How it is wired, because each piece matters and none of it is obvious later:

| | |
|---|---|
| `www.thepmcodex.com` | primary. Everything canonicalises here |
| `thepmcodex.com` | 308 to www — Vercel's own apex redirect |
| `pm-codex-eight.vercel.app` | 308 to www, **path-preserving**: `/lessons/1-x` lands on `/lessons/1-x`, not the homepage. That is what carries per-page ranking signal rather than dumping it all on `/` |
| `NEXT_PUBLIC_SITE_URL` | `https://www.thepmcodex.com` in Vercel production. The single edit the whole move needed — canonicals, sitemap, feed, llms.txt and share cards all derive from it |

**The `www` is load-bearing.** A canonical pointing at the bare apex would name a URL that
redirects, which is the one thing a canonical must never do.

**`NEXT_PUBLIC_SITE_URL` is baked in at build time, not read at runtime** — it is a `NEXT_PUBLIC_`
variable, so changing it in Vercel does nothing until a redeploy, and a redeploy *with build cache*
can serve pages that still carry the old value. Uncheck the cache when changing it.

### Still the user's to do
2. ~~**Google Search Console and Bing Webmaster Tools**~~ **DONE 2026-09-05.** Both engines
   verified and sitemaps submitted, on the old domain and again on the new one. Four properties
   exist in total and all four are kept: the old pair is the rear-view mirror. Their indexed page
   count should fall to zero as the new pair rises; if the old pair *holds* pages, the redirect has
   stopped working and that is the thing to investigate.

   Both Search Console properties are the **URL prefix** kind, not Domain — Domain needs a DNS TXT
   record, and it was not worth it for a move this small.

   **`web/public/google0865b5eb174ea314.html` is the ownership proof. Do not delete it.** Google
   re-checks it periodically and the property un-verifies if it 404s. Its contents are the single
   line Google's format requires and nothing else — no comment header, because the file is parsed
   rather than read. A custom domain later means verifying that domain separately; this file keeps
   the vercel.app property valid regardless.
3. Re-share any lesson link already posted to LinkedIn, so the new card is scraped.

## Testimonials — built 2026-09-06, migration APPLIED and verified end to end

Reader feedback from LinkedIn, republished on the homepage. Two sections out of one table:

| Section | What it is | Where |
|---|---|---|
| **Readers, recently** | the **hero band** — an ink panel carrying the first **5** featured people, quote set large, ordered by hand | under the stats rule, above "How a lesson runs" |
| **What people say** | the wall — every published quote, praise and criticism, newest first | after the volumes, before the FAQ |

**The hero is a flex row, not a grid, and that is the layout decision.** A grid of N columns
leaves a hole whenever the count does not divide by it — five cards in three columns is 3 + 2
beside an empty cell, and five is a number the editor is explicitly invited to pick. A wrapping
flex row stretches each row's own items to fill it, so nothing is ever stranded. The cards per
row come from `--tm-basis`, which steps up as the page narrows, because the constraint is the
readable width of a 15px italic quote rather than a column count.

`HERO_LIMIT` is exported from `components/home/testimonials.tsx` so the CMS states the same
number instead of repeating it in prose, and the list marks anyone pushed past it ("below the
cut") with a banner saying the wall still carries them.

Both render **nothing at all** when they have no rows — not an empty state, not a
placeholder. So the code is live and the homepage is unchanged until the first quote is
published, which is why this could ship before anyone had agreed to be quoted.

### Verified end to end, 2026-09-06
`db/migrations/006-testimonials.sql` is **applied**. The whole loop was then walked against the
live database: add through the CMS form → published + featured → the hero band appeared on `/`
immediately (the actions revalidate `/`, so nothing waits out the homepage's 5-minute cache) →
deleted → both sections vanished and the table is back to zero rows. The CMS still degrades to a
"run the migration" banner rather than an error screen if it ever meets a database without it.

### Seeing them before there is data — `/cms/testimonials/preview`

Both sections render nothing when empty, which is right on a live homepage and useless while
building: "the section is missing" and "the section is broken" look identical. So the CMS has
a **Preview** page that renders the REAL components against the REAL homepage stylesheet,
inside the homepage's own `hm` / `hm-shell` wrapper so the spacing is honest.

It shows published rows when there are any. When there are none — or the migration has not
been run — it shows **four rows marked "(sample)"**, drawn from the curriculum's own cast,
behind a banner saying they are not real people. They vanish permanently the moment one real
testimonial is published. The page lives under `/cms`, so it inherits `noindex, nofollow` and
the `assertCmsOpen()` gate: a fabricated testimonial with a plausible name must never be
reachable on the live site.

### How it is wired

| Piece | File |
|---|---|
| table, index, two read policies | `db/migrations/006-testimonials.sql` |
| shared types, slug rule, monogram, date format | `web/src/lib/testimonials.ts` |
| the site's read — publishable key, RLS decides | `web/src/lib/testimonials-read.ts` |
| the CMS's read and every write — secret key | `web/src/lib/cms-testimonials.ts` |
| photo fetching, and why it mostly cannot work | `web/src/lib/linkedin-photo.ts` |
| CMS list, strip reorder, add form | `web/src/app/cms/testimonials/` |
| the two reader sections | `web/src/components/home/testimonials.tsx` |
| the preview, with sample rows | `web/src/app/cms/testimonials/preview/page.tsx` |

**`featured` and `status` are two axes, exactly like `lessons`.** Publishing is what puts
something on the page; featuring is emphasis on something already published. A row that is
featured and unpublished is in no section at all, and the CMS says so in a banner rather
than letting it sit there looking live.

**There is no write policy on the table, deliberately.** Writes go through the secret key in
the CMS. A leaked publishable key cannot put words in a stranger's mouth on this site.

### LinkedIn profile photos: what actually works

Asked for, and the honest answer is that a profile URL cannot be turned into a photo
reliably. **Verified 2026-09-06** against a real profile with one plain logged-out GET:
**HTTP 999, no `og:image` in the body.** 999 is LinkedIn's own invented status for "you are
not signed in". There is no public API for a profile photo, and their terms prohibit
scraping around it.

So the CMS offers three paths, in descending order of reliability, and says which is which:

1. **Upload a file.** Works. This is the one to use.
2. **Paste the image address** (right-click the photo → Copy image address). Works whenever
   the picture is publicly readable. The bytes are **downloaded into our own bucket**, never
   hotlinked — `media.licdn.com` URLs are signed and expire, so a linked photo would quietly
   break weeks later.
3. **Try fetching it from the profile URL.** Best effort, usually fails, and the failure
   message says so and names the other two. One request, no retry, nothing stored on failure.

**No photo is a first-class state**, not a degraded one: the card draws an initials monogram
in the amber wash. A wrong face is silent; a missing one is obviously fine.

### The bring-your-own-image path that `scenes.ts` warned about

`sniffImage` in `lib/images/scenes.ts` carries a note saying its input comes from one pinned
provider and that a user-upload path would need revisiting. This is that path. What guards it:

- magic-byte sniff, and **SVG is not on the allowlist** — it is the one image format that is a
  document and can carry script, and it has no magic bytes, so it fails the sniff
- 4 MB cap, checked on the declared length and again on what arrived
- stored under our own sniffed content type, served with `X-Content-Type-Options: nosniff`
- content-addressed at `testimonials/<slug>/<uuid>.<ext>`, so replacing a photo writes a new
  path and the old URL stays immutable — same scheme as scenes and covers
- `/api/art` allowlists `testimonials.avatar_path` **under the publishable key**, so the anon
  policy applies: a draft row's photo is not servable by URL either

Still not done, same as everywhere else: no server-side re-encode. There is no image library
on the request path in this project.

## Open questions

1. ~~**Generated scene images, or gradients alone?**~~ **ANSWERED 2026-08-06: generated scenes,
   and a rough one beats a gradient.** The user's call, and the reasoning is product rather than
   aesthetic — *a background sets context for the scene, and a gradient does not, so a 50%-accurate
   room is worth more than a perfect abstraction.* This is not a commercial product yet; paid
   providers and the reference-locking upgrade are deferred until there is traction or a reason to
   commercialise. **Do not re-litigate this by pointing at image quality** — quality was the
   accepted cost, not an oversight.

   **What that does NOT license.** Three failure modes are structural rather than cosmetic,
   because they break the composite instead of merely looking cheap, and they stay grounds for
   rejection at any quality level:

   | Reject | Why it is not a polish issue |
   |---|---|
   | A drawn person in the scene | Reads as a bug next to a cutout, not as a background |
   | Isometric or high-angle camera | A bottom-anchored cutout on an isometric floor looks pasted on |
   | No clear floor at left / mid / right | That is literally where the cast stand |
   | Legible text | M7 R3.3 — untranslatable, unsearchable, silent to a screen reader |

   "Flimsy but correct" ships. "Structurally wrong" does not.
2. **Storage is not covered by Postgres backups** (M8 R6.3). At 58 images those become the
   most expensive assets in the system, living outside the database. Needs bucket
   replication or a scheduled export. Harmless at 28 cutouts and 0 scenes.
3. **Local-only git.** Still no remote — needed for the Vercel deploy at step 5. The
   irreplaceable-asset risk is now covered by the OneDrive backup above; this is a
   deployment blocker, no longer a data-loss one.

---

*This document is AI-generated and must be reviewed and approved before business or
regulatory use.*

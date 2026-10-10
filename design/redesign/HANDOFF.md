# Redesign v5: handoff (2026-10-10)

Read this first in a new chat, then `design/redesign/BUILD.md` (the designer /
learning-psychologist / product-manager rules every page is built against).

Branch: **`redesign-v5`** (local git, not on master). Dev server: `.claude/launch.json` →
`codex-web` (port 3000). Mockup server: `redesign-mockup` (port 4173, serves `pmcodex/`).

## What the user decided (do not re-litigate)

- Complete visual overhaul; the reference and minimum bar is **growth.design/case-studies**.
- Approved direction: the mockup **`design/redesign/v5.html`** (dark warm theme, Geist, one
  yellow CTA, topic-coloured tiles, full-screen lesson player).
- New illustrated cast (Maya, Priya, Sam, Dev), **Maya keeps her lanyard badge**.
- Must be **free**: images come from Cloudflare Workers AI free tier (10k neurons/day).
- Free hand to change lessons themselves (story writing and presentation), as long as
  nothing that works is lost.

## Done and verified

**Art pipeline (free, repeatable)**
- `tools/cf_image.py` / `tools/cf_batch.py`: FLUX.2 klein on Cloudflare; job queue, resumable,
  stops cleanly at the daily limit. Keys: `CF_ACCOUNT_ID` / `CF_API_TOKEN` in `web/.env.local`
  (gitignored). **The user pasted the token in chat: recommend rotating it.**
- `tools/cutout.py`: rembg (isnet-anime) + shadow removal + edge decontamination.
  Use `--keep-canvas` for cast (keeps scale). Runs in the scratch venv with rembg; install
  `pip install "rembg[cpu]" scipy pillow numpy` into any 3.11 venv to reuse.
- `tools/publish_art.py` (run with `tools/sd15/.venv/Scripts/python`): writes WebP to
  `web/public/art/{cast,scenes,covers}` and `web/src/lib/art-manifest.ts`.
- Sources: `design/redesign/gen/` (`cast/` 40 poses, `scenes2/` 12 scenes, `covers/` 26,
  job builders `make_jobs.py`, `make_scenes.py`, `make_covers.py`). Contact sheet:
  `design/redesign/contact.html`.

**App**
- `lib/lessons.ts`: lesson assets prefer `/art/...` when the manifest has the key, else the
  bucket (no DB change). Covers: `/art/covers/<slugify(title)>.webp`.
- `lib/images/loader.ts`: `/art/scenes/*` served as `-sm.webp` at ≤768 px.
- `app/layout.tsx`: Geist + Geist Mono (`--font-site-sans/mono`), skip link, imports `site.css`.
- `app/site.css`: the whole public design system, scoped under `.site` (CMS untouched).
- New homepage `app/page.tsx` (hero cast conversation, library, how it works, cast cards,
  volumes, testimonials, FAQ, final CTA). SEO, JSON-LD, revalidate, anchors kept.
- New catalogue `app/lessons/page.tsx`. Filters in URL: `?arc= ?volume=` (old names kept) plus
  new `?depth= ?q=`.
- Components: `components/home/library.tsx` (replaces `shelf.tsx`), `hero-cast.tsx`,
  `cast-gallery.tsx`, `testimonials.tsx` (restyled), `components/site/site-header.tsx`,
  `site-footer.tsx`. Analytics: `filter_apply` gained `depth`; new `library_search`
  (length + count only, never the words).
- CMS testimonial preview now wraps in `.site`.
- Verified in browser: home + catalogue render, no console errors, typecheck + lint clean.

## Next, in order

1. **Lesson player redesign** (`components/player/player.tsx`, `frames/index.tsx`,
   `player.css`). Keep the reducer, saved progress, meter maths, analytics, keyboard/swipe
   exactly. Rebuild layout to the v5 full-screen player (see `v5.html` Lesson player tab):
   top bar (exit, segmented progress, Judgment pill), full-bleed scene, bubbles in scene,
   principle / framework / decision as a side sheet (bottom sheet on phones), yellow next.
   Two learning additions agreed: show the chosen option's `followUp` right after commit;
   completion screen recaps the lesson's principle heading.
   Watch: `frames/cast.tsx` sizes figures by image height / `REF_H` (645); new cutouts are
   680 px canvases (height factor per person), side-trimmed.
2. Restyle the lesson 404 (`app/lessons/[id]/not-found.tsx`) and add a site-wide
   `app/not-found.tsx` (mockup copy in `v5`/`index.html` 404 screen).
3. Remove dead code once nothing imports it: `components/home/shelf.tsx`, `meter-arc.tsx`,
   `lesson-arc.tsx`, `home.css` (check `lib/images/prompt-cover.ts` comment reference).
4. Lesson content pass (user asked): audit lessons as a learning designer / story editor and
   rewrite where it helps. Lesson text lives in Supabase; ship rewrites as SQL files for the
   user to run in the Supabase SQL editor (no DB connector in session).
5. Small art fixes: a few covers contain stray words ("ON", "nothing"); Maya `determined`
   looks like `proud`. Regenerate via the batch tools (free).
6. Update `STATE.md` with the v5 state; commit; mobile pass on every page.

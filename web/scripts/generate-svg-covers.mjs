/**
 * Render the lesson covers, and optionally publish them.
 *
 * Replaces the GPU path in scripts/generate-covers.mjs. Same output contract —
 * 768x432 WebP at `covers/<slug>/<uuid>.webp`, `lessons.cover_path` re-pointed
 * afterwards — so everything downstream (the art proxy's allowlist, the card's
 * fallback chain, the immutable cache header) is unchanged and untouched.
 * See scripts/covers/art.mjs for why this is drawn rather than generated.
 *
 * WHY WEBP AND NOT SVG, given the source is vector and SVG would be smaller:
 *
 *   1. `next/image` and the project's custom loader work on raster. Serving one
 *      asset class as SVG would need a second path through the proxy, the
 *      optimiser and the ladder in src/lib/images/ladder.ts, to save ~30 KB.
 *   2. An SVG in an <img> is a document the browser parses. The bucket is
 *      private and the proxy is allowlisted, so this is not a live risk — but a
 *      raster file cannot become one later either.
 *   3. Covers sit beside 30 scene WebPs already. One pipeline, one cache policy,
 *      one shape of bug.
 *
 * The SVG source is written alongside under --preview anyway, because that is
 * the thing worth editing when a cover is wrong.
 *
 *   node --env-file=.env.local scripts/generate-svg-covers.mjs --preview ../assets/covers-svg --no-upload
 *   node --env-file=.env.local scripts/generate-svg-covers.mjs            # publish
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

import { svgV2 as svg, COVERS_V2 as COVERS, W, H } from './covers/v2.mjs';

/**
 * Covers I am NOT willing to publish yet, and why each one fails.
 *
 * A shelf is judged by its worst card, not its best, so a cover that does not
 * state its lesson is worse than no cover at all — and "no cover" is not blank
 * here, it is the opening scene the card has shown all along. Skipping costs
 * nothing and publishing a bad one costs the set's credibility.
 *
 * Two failure patterns run through all of these: PALE-ON-PALE, where the idea is
 * drawn without enough contrast to read, and ABSTRACT MARKS where the idea needs
 * a recognisable object. Both are mine, not the method's.
 */
const PENDING = new Map([
  // Empty, and the mechanism stays. Everything here was published once it read
  // correctly; the seven that were listed are fixed. Add a slug back the moment
  // a cover stops stating its lesson — a card that falls back to its opening
  // scene is today's behaviour, and a wrong picture is worse than an old one.
]);

const argv = process.argv.slice(2);
const has = (f) => argv.includes(`--${f}`);
const value = (f) => {
  const i = argv.indexOf(`--${f}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

const NO_UPLOAD = has('no-upload');
const PREVIEW_DIR = value('preview');
const ONLY = value('only')?.split(',').map((s) => s.trim()).filter(Boolean);
const BUCKET = 'assets';

/**
 * 82 is the scenes' setting, kept deliberately.
 *
 * Flat vector art has hard edges and large uniform areas, which is the case WebP
 * handles best — these land around 6-10 KB against a scene's 40-50 KB at the
 * same quality, because there is no photographic noise to encode.
 */
const WEBP_QUALITY = 82;

/** Mirrors lessonSlug() in src/lib/images/prompt-cover.ts. Titles, not ids. */
function lessonSlug(title) {
  return title
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY. Run with --env-file=.env.local');
    process.exitCode = 1;
    return;
  }
  const db = createClient(url, key, { auth: { persistSession: false } });

  const { data: lessons, error } = await db
    .from('lessons')
    .select('id, title')
    .order('id');
  if (error) {
    console.error(`Could not read lessons: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const todo = lessons
    .map((l) => ({ ...l, slug: lessonSlug(l.title) }))
    .filter((l) => (ONLY ? ONLY.includes(l.slug) : true));

  if (PREVIEW_DIR) await mkdir(PREVIEW_DIR, { recursive: true });

  const missing = [];
  const sheet = [];
  let done = 0;

  for (const l of todo) {
    if (PENDING.has(l.slug) && !has('include-pending')) {
      // Left with whatever it has — which is the opening scene, i.e. exactly
      // today's behaviour. Never a regression.
      console.log(`[--/${todo.length}] ${l.slug} — SKIPPED: ${PENDING.get(l.slug)}`);
      continue;
    }

    const draw = COVERS[l.slug];
    if (!draw) {
      // Named, not silently skipped. A lesson with no drawing keeps the opening
      // scene it has today — the read path falls back — but nobody finds out
      // there is a gap unless it is said here.
      missing.push(l.slug);
      continue;
    }

    const markup = svg(draw());
    const webp = await sharp(Buffer.from(markup), { density: 144 })
      .resize(W, H, { fit: 'fill' })
      .webp({ quality: WEBP_QUALITY, effort: 6 })
      .toBuffer();

    if (PREVIEW_DIR) {
      await writeFile(path.join(PREVIEW_DIR, `${l.slug}.svg`), markup);
      await writeFile(path.join(PREVIEW_DIR, `${l.slug}.webp`), webp);
      sheet.push(l.slug);
    }

    const kb = (webp.length / 1024).toFixed(1);
    process.stdout.write(`[${++done}/${todo.length}] ${l.slug} — ${kb} KB`);

    if (NO_UPLOAD) {
      console.log(' · not uploaded');
      continue;
    }

    const storagePath = `covers/${l.slug}/${randomUUID()}.webp`;
    const { error: upErr } = await db.storage
      .from(BUCKET)
      .upload(storagePath, webp, { contentType: 'image/webp', upsert: false });
    if (upErr) {
      console.log(` FAILED: ${upErr.message}`);
      process.exitCode = 1;
      continue;
    }

    // Row after object, never before: the other order points a live card at
    // bytes that do not exist yet.
    const { error: rowErr } = await db
      .from('lessons')
      .update({
        cover_path: storagePath,
        cover_prompt: `drawn:${l.slug}`,
        cover_seed: null,
        // Distinguishes these from the SD 1.5 rows an earlier bench left behind,
        // so `where cover_model <> 'drawn-svg-v2'` finds anything stale.
        cover_model: 'drawn-svg-v2',
      })
      .eq('id', l.id);
    if (rowErr) {
      console.log(` FAILED: ${rowErr.message}`);
      process.exitCode = 1;
      continue;
    }
    console.log(' · stored');
  }

  // A contact sheet, because 26 covers have to be judged as a SET — the accent
  // appearing once per card is a property of the collection, not of any one of
  // them, and it is invisible when they are opened one at a time.
  if (PREVIEW_DIR && sheet.length) {
    const cols = 4;
    const tw = 320;
    const th = Math.round((H / W) * tw);
    const rows = Math.ceil(sheet.length / cols);
    const tiles = await Promise.all(
      sheet.map(async (slug, i) => ({
        input: await sharp(path.join(PREVIEW_DIR, `${slug}.webp`)).resize(tw, th).toBuffer(),
        left: (i % cols) * (tw + 12) + 12,
        top: Math.floor(i / cols) * (th + 12) + 12,
      })),
    );
    await sharp({
      create: {
        width: cols * (tw + 12) + 12,
        height: rows * (th + 12) + 12,
        channels: 3,
        background: '#efe9de',
      },
    })
      .composite(tiles)
      .webp({ quality: 88 })
      .toFile(path.join(PREVIEW_DIR, '_contact-sheet.webp'));
    console.log(`\ncontact sheet: ${path.join(PREVIEW_DIR, '_contact-sheet.webp')}`);
  }

  console.log(`\n${done}/${todo.length} drawn.`);
  if (missing.length) {
    console.log(`\nNo drawing for ${missing.length} lesson(s) — they keep their opening scene:`);
    for (const m of missing) console.log(`  ${m}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

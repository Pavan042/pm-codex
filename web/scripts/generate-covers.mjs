/**
 * Draw every lesson's cover art, in one pass, on this machine's own GPU.
 *
 *   node --env-file=.env.local scripts/generate-covers.mjs --dry
 *   node --env-file=.env.local scripts/generate-covers.mjs --preview ../assets/covers
 *   node --env-file=.env.local scripts/generate-covers.mjs
 *   node --env-file=.env.local scripts/generate-covers.mjs --only three-date-pickers --force
 *
 * WHY A SCRIPT AND NOT THE CMS. The CMS generates ONE scene at a time behind a
 * review step, which is right for a shared asset thirty lessons composite onto:
 * a bad room breaks every frame that uses it. A cover is used by exactly one
 * card, is never composited on, and there are twenty-six of them. Twenty-six
 * trips through a single-image form is the shape of a job that should have been
 * a loop, and the loop is also what makes the twenty-seventh lesson cheap.
 *
 * WHAT IT DOES PER LESSON
 *
 *   1. Picks the authored subject for the lesson's slug (prompt-cover.ts).
 *   2. Renders 768x432 on the local SD 1.5 server, same style LoRA, same speed
 *      LoRA and same guidance the CMS uses for scenes — so a cover lands in the
 *      same world as the rooms rather than merely near it.
 *   3. Encodes the PNG to WebP.
 *   4. Uploads to the private bucket and points `lessons.cover_path` at it.
 *
 * WHY IT ENCODES TO WEBP AND THE SCENE PATH DOES NOT. A scene is uploaded as
 * whatever the provider returned, and `next/image` re-encodes it to AVIF/WebP at
 * request time — so the optimised bytes are what a learner downloads either way,
 * and this step buys nothing THERE. It buys something here because a cover is
 * fetched by a second path as well: the shelf renders twenty-six of them at
 * once, and the origin object is also what the proxy streams on a cold optimiser
 * cache. WebP at quality 82 is ~70% smaller than the PNG at a difference nobody
 * can see on a 380px card, and it is smaller in the bucket, in the proxy's
 * response, and in the optimiser's input all at once.
 *
 * IT DOES NOT WRITE `asset_revisions`. That table is the review trail behind a
 * SCENE — every attempt, prompt, seed and verdict, with approval as the only
 * write that touches the live row (see lib/images/scenes.ts). Covers have no
 * review step to trail: `--preview` renders them to disk to look at, and a cover
 * that is wrong is re-run with `--force`, which is one command rather than a
 * draft/approve cycle. The reproduction record that DOES matter — prompt, seed,
 * model — is on the lesson row itself.
 *
 * SAFE TO RE-RUN. A lesson that already has a cover is skipped unless `--force`
 * is passed, so an interrupted run continues where it stopped. Nothing is
 * deleted: `--force` uploads a new object under a new uuid and re-points the
 * row, leaving the old object in the bucket rather than risking a live card
 * pointing at nothing if the update fails after the delete.
 */
import { register } from 'node:module';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

register('./ts-specifier-hook.mjs', import.meta.url);

const { createClient } = await import('@supabase/supabase-js');
const sharp = (await import('sharp')).default;
const { coverSubjectSd15For, lessonSlug, COVER_WIDTH, COVER_HEIGHT } =
  await import('../src/lib/images/prompt-cover.ts');
const {
  CLIP_TOKEN_LIMIT,
  SD15_FEWSTEP_GUIDANCE,
  SD15_LORA_SCALE,
  assembleSd15Negative,
  assembleSd15Prompt,
  estimateSd15Tokens,
} = await import('../src/lib/images/prompt-sd15.ts');

/**
 * Covers use the SCENES' style prefix and negative prompt, unchanged.
 *
 * The first pass had a cover-specific pair — the room-framing clauses stripped
 * out, the foreground-clutter prohibitions dropped — on the reasoning that a
 * cover is never composited on and so wants a close, object-led composition.
 * Both changes were right in principle and neither survived contact: the
 * pictures that came back were a furnished dining room and a monitor covered in
 * pseudo-interface, and every measured token in prompt-sd15.ts had been tuned
 * against the prefix it ships with. Deviating from a tuned prompt to chase a
 * theory cost more than it bought, so covers now run the same locked pair as the
 * rooms, and the subject does all the distinguishing. `office-desk-cluster` is
 * passed only to select the negative — no key-specific extras apply to covers.
 */
const NEGATIVE_KEY = 'office-desk-cluster';
const { SD15_DEFAULT_SPEED_LORA, SD15_MODEL_LABEL } = await import('../src/lib/images/localsd.ts');

const SD_HOST = process.env.SD15_URL ?? 'http://127.0.0.1:7860';
const BUCKET = 'assets';

/**
 * The style LoRA, chosen the way the CMS chooses it — `loras[0]` from /health —
 * rather than hardcoded. Dropping a new style into tools/sd15/loras/ and
 * restarting is the whole install procedure there, and pinning a filename here
 * would make covers the one surface that ignores it.
 */
const STYLE_LORA_FROM_HEALTH = 0;

/** WebP quality. 82 is where the flat-fill artwork stops changing to the eye. */
const WEBP_QUALITY = 82;

// ------------------------------------------------------------------ arguments

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const value = (name) => {
  const at = argv.indexOf(`--${name}`);
  return at === -1 ? null : (argv[at + 1] ?? null);
};

const DRY = flag('dry');
const FORCE = flag('force');
const NO_UPLOAD = flag('no-upload');
const PREVIEW_DIR = value('preview');
const ONLY = (value('only') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const SEED_OVERRIDE = value('seed') ? Number(value('seed')) : null;

/**
 * How many seeds to draw per cover.
 *
 * THE MAIN QUALITY LEVER ON THIS HARDWARE, and the reason a 2022 model is still
 * the right answer here. A single roll of SD 1.5 lands anywhere between exactly
 * the asked-for arrangement and a generically furnished room; the difference
 * between rolls is far larger than the difference any prompt edit makes. Drawing
 * four and keeping one turns a coin-flip into a near-certainty, and it costs
 * only GPU time on a card that is otherwise idle.
 *
 * Variants are written to --preview as `<slug>--<n>.webp` for review. Uploading
 * is deliberately NOT automatic when variants > 1: picking which of four reads
 * best is the one step in this pipeline a human has to do.
 */
const VARIANTS = Math.max(1, Number(value('variants') ?? 1) || 1);

/**
 * A stable seed per lesson, derived from its slug.
 *
 * NOT random, and not a shared constant. Random means a re-run after a prompt
 * tweak changes two variables at once and the tweak cannot be judged; one shared
 * seed across twenty-six prompts is how you get twenty-six pictures with the same
 * composition, which is the failure being fixed. Slug-derived gives each cover
 * its own fixed starting point, so `--force` after an edit re-rolls the PROMPT
 * and nothing else — and `--seed` still overrides when a particular cover needs
 * a different roll of the dice rather than different words.
 */
function seedFor(slug, variant = 0) {
  if (SEED_OVERRIDE != null) return SEED_OVERRIDE + variant;
  let h = 2166136261;
  for (const ch of `${slug}#${variant}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2 ** 31;
}

// ------------------------------------------------------------------ the work

function die(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!DRY && !NO_UPLOAD && (!url || !secret)) {
  die(
    'NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are needed to read lessons and write art.\n' +
      'Run with --env-file=.env.local. The bucket is server-write-only, so this needs the SECRET key,\n' +
      'not the publishable one (db/05-storage-buckets.sql).',
  );
}

const db = DRY || NO_UPLOAD ? null : createClient(url, secret);

/**
 * Every lesson to consider, with what it already has.
 *
 * `--dry` and `--no-upload` read the slugs from the PROMPT TABLE instead of the
 * database, and that is worth more than it looks. Both modes exist to judge the
 * prompts — one reads them, the other draws them to disk — and neither writes
 * anything, so neither should need credentials, a migration, or a reachable
 * Supabase to run. It means the words and the pictures can be iterated on before
 * the schema for storing them exists, which is the order the work actually
 * happened in. The trade is that `--only` takes slugs rather than lesson ids in
 * those two modes; ids are a database fact and there is no database here.
 */
async function loadLessons() {
  if (DRY || NO_UPLOAD) {
    const { COVER_SUBJECTS } = await import('../src/lib/images/prompt-cover.ts');
    return Object.keys(COVER_SUBJECTS).map((slug) => ({ id: null, title: slug, slug, cover_path: null }));
  }

  const { data, error } = await db
    .from('lessons')
    .select('id, title, cover_path, number, modules ( number, volumes ( number ) )')
    .order('id');
  if (error) die(`Could not read lessons: ${error.message}`);

  return (data ?? [])
    .map((l) => ({ id: l.id, title: l.title, slug: lessonSlug(l.title), cover_path: l.cover_path }))
    .sort((a, b) => a.id - b.id);
}

async function sdHealth() {
  const res = await fetch(`${SD_HOST}/health`, { signal: AbortSignal.timeout(10_000) }).catch(
    () => null,
  );
  if (!res?.ok) {
    die(
      `The local SD 1.5 server is not answering at ${SD_HOST}.\n\n` +
        'Start it in its own terminal and wait for "listening":\n' +
        '  tools\\sd15\\.venv\\Scripts\\python.exe tools\\sd15\\server.py\n\n' +
        'It holds the model in VRAM between images, which is why it is a server and not a CLI —\n' +
        'twenty-six covers would otherwise pay the 20-40s load twenty-six times.',
    );
  }
  return res.json();
}

async function render({ prompt, seed, styleLora }) {
  const res = await fetch(`${SD_HOST}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      negative_prompt: assembleSd15Negative(NEGATIVE_KEY),
      width: COVER_WIDTH,
      height: COVER_HEIGHT,
      // The same override the CMS makes, for the same reason: the 8-step LoRA's
      // own recipe is guidance 0, which switches classifier-free guidance off and
      // silently discards the entire negative prompt. See SD15_FEWSTEP_GUIDANCE.
      guidance: SD15_FEWSTEP_GUIDANCE,
      seed,
      lora: styleLora,
      lora_scale: SD15_LORA_SCALE,
      speed_lora: SD15_DEFAULT_SPEED_LORA,
    }),
    // A cover is ~95s on a 1050 Ti; the first request of a server's life can also
    // be waiting on weights.
    signal: AbortSignal.timeout(600_000),
  });

  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.image_base64) {
    throw new Error(body?.error ?? `sd15 returned ${res.status}`);
  }
  return {
    png: Buffer.from(body.image_base64, 'base64'),
    seed: body.seed,
    seconds: body.seconds,
    warnings: body.warnings ?? [],
    negativeApplied: body.negative_prompt_applied,
  };
}

async function main() {
  const lessons = (await loadLessons()).filter(
    (l) => ONLY.length === 0 || ONLY.includes(l.slug) || ONLY.includes(String(l.id)),
  );

  if (ONLY.length && !lessons.length) {
    die(`--only matched no lesson. Known slugs are derived from lesson titles; see prompt-cover.ts.`);
  }

  const todo = lessons.filter((l) => FORCE || !l.cover_path);
  const skipped = lessons.length - todo.length;

  console.log(
    `${lessons.length} lesson(s); ${todo.length} to draw` +
      (skipped ? `, ${skipped} already covered (pass --force to redraw)` : ''),
  );

  // ---- dry run: the prompts and their token cost, no GPU, no writes.
  if (DRY) {
    let over = 0;
    for (const l of todo) {
      const { subject, authored } = coverSubjectSd15For(l.title);
      const prompt = assembleSd15Prompt(subject);
      const tokens = estimateSd15Tokens(prompt);
      if (tokens > CLIP_TOKEN_LIMIT * 2) over++;
      console.log(
        `\n${l.slug}${authored ? '' : '  [NO AUTHORED SUBJECT — generic still life]'}\n` +
          `  ~${tokens} tokens (chunks at ${CLIP_TOKEN_LIMIT}; two is the working limit)\n` +
          `  seeds ${Array.from({ length: VARIANTS }, (_, v) => seedFor(l.slug, v)).join(', ')}\n  ${prompt}`,
      );
    }
    console.log(
      `\nnegative: ~${estimateSd15Tokens(assembleSd15Negative(NEGATIVE_KEY))} tokens, its own budget.` +
        (over ? `\n${over} prompt(s) run past two chunks — adherence degrades there.` : ''),
    );
    return;
  }

  const health = await sdHealth();
  const styleLora = health.loras?.[STYLE_LORA_FROM_HEALTH] ?? null;
  if (!styleLora) {
    die(
      'No style LoRA is installed, and base SD 1.5 does not produce this style at all — its prior\n' +
        'for "office" is a stock photograph. Run tools\\sd15\\fetch_loras.py and restart the server.',
    );
  }
  console.log(`sd15 on ${health.gpu ?? health.device}, style ${styleLora}, speed ${SD15_DEFAULT_SPEED_LORA}\n`);

  if (PREVIEW_DIR) await mkdir(PREVIEW_DIR, { recursive: true });

  const failures = [];
  let done = 0;

  for (const l of todo) {
    const { subject, authored } = coverSubjectSd15For(l.title);
    const prompt = assembleSd15Prompt(subject);
    const label = `[${++done}/${todo.length}] ${l.slug}`;

    for (let v = 0; v < VARIANTS; v++) {
      const seed = seedFor(l.slug, v);
      const tag = VARIANTS > 1 ? ` v${v + 1}/${VARIANTS}` : '';

    try {
      process.stdout.write(`${label}${tag} drawing… `);
      const out = await render({ prompt, seed, styleLora });

      // Encode before anything is written anywhere, so a failure here costs the
      // GPU time and nothing else.
      const webp = await sharp(out.png).webp({ quality: WEBP_QUALITY, effort: 6 }).toBuffer();
      const saved = Math.round((1 - webp.length / out.png.length) * 100);
      process.stdout.write(
        `${out.seconds}s, ${Math.round(out.png.length / 1024)}KB png -> ${Math.round(webp.length / 1024)}KB webp (-${saved}%)`,
      );

      if (PREVIEW_DIR) {
        const name = VARIANTS > 1 ? `${l.slug}--${v + 1}.webp` : `${l.slug}.webp`;
        await writeFile(path.join(PREVIEW_DIR, name), webp);
      }

      // Uploading a variant sweep would store four covers and leave the row
      // pointing at whichever finished last, which is not a choice anyone made.
      if (NO_UPLOAD || VARIANTS > 1) {
        console.log(VARIANTS > 1 ? ' · variant, not uploaded' : ' · not uploaded');
      } else {
        const storagePath = `covers/${l.slug}/${randomUUID()}.webp`;
        const { error: upErr } = await db.storage
          .from(BUCKET)
          .upload(storagePath, webp, { contentType: 'image/webp', upsert: false });
        if (upErr) throw new Error(`upload failed: ${upErr.message}`);

        // The row is pointed at the object only after the object exists. The
        // other order would leave a card pointing at nothing for as long as the
        // upload took, and longer if it failed.
        const { error: rowErr } = await db
          .from('lessons')
          .update({
            cover_path: storagePath,
            cover_prompt: subject,
            cover_seed: String(out.seed),
            cover_model: SD15_MODEL_LABEL,
          })
          .eq('id', l.id);
        if (rowErr) throw new Error(`row update failed: ${rowErr.message}`);

        console.log(' · stored');
      }

      if (!authored) {
        console.log('    note: no authored subject for this slug — it got the generic still life.');
      }
      // The one warning that means the picture is not what was asked for: with
      // CFG off nothing suppressed people or lettering.
      if (out.negativeApplied === false) {
        console.log('    WARNING: the negative prompt did not apply — expect people and pseudo-text.');
      }
      for (const w of out.warnings) console.log(`    ${w}`);
    } catch (err) {
      console.log(' FAILED');
      console.log(`    ${err.message}`);
      failures.push({ slug: l.slug, message: err.message });
    }
    }
  }

  console.log(`\n${todo.length - failures.length}/${todo.length} covered.`);
  if (failures.length) {
    console.log('Re-run just these once the cause is fixed:');
    console.log(`  node --env-file=.env.local scripts/generate-covers.mjs --only ${failures.map((f) => f.slug).join(',')}`);
    process.exitCode = 1;
  }
}

await main();

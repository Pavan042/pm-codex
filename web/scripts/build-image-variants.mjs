/**
 * Encode every piece of artwork to WebP, at every width the site can ask for,
 * once — so that nothing is encoded at request time ever again.
 *
 *   node --env-file=.env.local scripts/build-image-variants.mjs --dry
 *   node --env-file=.env.local scripts/build-image-variants.mjs
 *   node --env-file=.env.local scripts/build-image-variants.mjs --only cast --force
 *
 * WHY THIS EXISTS
 * ---------------
 * The site used to ship PNGs and let Vercel's image optimiser turn them into
 * AVIF/WebP on demand. That is a metered service — a billed transformation plus
 * a cache write for every distinct (image, width, quality), re-paid whenever the
 * optimiser's cache turns over — and this curriculum's art is enough to stand
 * against the allowance on its own, before any real traffic arrives. It was also
 * a per-request answer to a question settled offline: the pictures are drawn
 * once, on a GPU, and never change afterwards. A scene's path is even
 * content-addressed, so "has this image changed" has the answer NO by
 * construction.
 *
 * So the encode moved here. Each original keeps its place in the bucket and its
 * row in the database; alongside it this writes one WebP per rung of the ladder
 * in src/lib/images/ladder.ts, named `<original>-w<width>.webp`. The custom
 * `next/image` loader asks for those files directly, and `/_next/image` is never
 * touched. WebP rather than AVIF because it encodes in a fraction of the time,
 * decodes faster on low-end phones, is understood by every browser this site
 * supports, and lands within a few KB of AVIF at these sizes — the difference
 * mattered when someone else was paying for the encode.
 *
 * WHAT IT WILL NOT DO
 * -------------------
 * Upscale. A rung is written at `min(rung, source width)`, which is exactly what
 * the optimiser did and is depended on by the cast layout — read NEVER_UPSCALED
 * in ladder.ts before changing it. So a 240px-wide cutout produces two files of
 * identical pixels under two names, deliberately, because the `1x`/`2x` srcset
 * candidates have to stay distinguishable for the figure-height maths to work.
 *
 * SAFE TO RE-RUN. Existing variants are skipped unless `--force` is passed, so
 * an interrupted run continues where it stopped, and running it after adding one
 * lesson costs one lesson's worth of work. Nothing is ever deleted and no
 * original is touched.
 *
 * IT IS A WARM-UP, NOT A DEPLOY GATE. If a variant is missing, /api/art serves
 * the original in its place under a one-minute cache — bigger file, right
 * picture — so shipping art without running this degrades bandwidth rather than
 * breaking a page. Run it anyway.
 */
/*
 * `../src/lib/images/ladder.ts` is imported directly, by its real filename.
 *
 * Node strips the types itself, and ladder.ts is deliberately import-free — no
 * relative specifiers to resolve, no `@/` alias, no `server-only` guard — so
 * this needs none of the resolver hook that scripts/generate-covers.mjs
 * registers to reach the prompt modules. One fewer moving part between a shell
 * command and the width list it has to agree with.
 */
const { createClient } = await import('@supabase/supabase-js');

/**
 * `sharp` is reached through Next, which declares it as an OPTIONAL dependency,
 * and optional means exactly what it says: a `--no-optional` install or an
 * unsupported platform leaves it absent and npm reports success. It is not a
 * direct devDependency here only because adding one means regenerating the lock
 * file against the registry — do that (`npm install --save-dev sharp`) the next
 * time you touch dependencies, and delete this note.
 *
 * Until then, say so plainly rather than letting a bare module-not-found stand
 * in for it. scripts/generate-covers.mjs reaches it the same way.
 */
let sharp;
try {
  sharp = (await import('sharp')).default;
} catch {
  console.error(
    'sharp is not installed.\n' +
      'It normally arrives as an optional dependency of Next. Install it directly:\n' +
      '  npm install --save-dev sharp',
  );
  process.exit(1);
}

const { LADDER, variantPath } = await import('../src/lib/images/ladder.ts');

const BUCKET = 'assets';

/**
 * The quality each class of art is baked at — the same numbers the components
 * used to pass to the optimiser as a `quality` prop, so nothing visibly changes.
 *
 *   75  a shelf card: 26 of them on screen at once, none wider than ~380px.
 *   85  the stage, which is the one picture a learner actually looks at, and the
 *       cast, whose value is in clean edges against a transparent ground.
 */
const QUALITY = { covers: 75, scenes: 85, cast: 85 };

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const value = (n) => {
  const i = argv.indexOf(`--${n}`);
  return i === -1 ? null : argv[i + 1];
};

const DRY = flag('dry');
const FORCE = flag('force');
const ONLY = value('only');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    'Missing credentials. Run this from web/ as:\n' +
      '  node --env-file=.env.local scripts/build-image-variants.mjs',
  );
  process.exit(1);
}

/*
 * The SECRET key, where the serving route uses the publishable one, and the
 * difference is intentional. The route must only ever hand out art the anon
 * policies already expose. This script must reach everything the site could
 * EVENTUALLY serve — a lesson still in draft, a pose not yet on a frame — so
 * that publishing it is a database update rather than a database update plus a
 * forgotten encoding run. It writes derived files next to originals and reads
 * nothing it does not encode.
 */
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/* ---------------------------------------------------------- what to build -- */

const [scenes, poses, covers] = await Promise.all([
  db.from('scenes').select('storage_path').not('storage_path', 'is', null),
  db.from('cast_poses').select('storage_path').not('storage_path', 'is', null),
  db.from('lessons').select('cover_path').not('cover_path', 'is', null),
]);

for (const r of [scenes, poses]) {
  if (r.error) {
    console.error(`Could not read the artwork tables: ${r.error.message}`);
    process.exit(1);
  }
}

/*
 * Covers are allowed to be absent, and only covers.
 *
 * `lessons.cover_path` arrives with db/migrations/005-lesson-covers.sql, which
 * is applied by hand in the SQL editor and may not have been run yet on a given
 * database. A missing column there means "this database has no covers", which is
 * a normal state — the shelf falls back to the opening scene exactly as it did
 * before covers existed. Scenes and poses have no such excuse: those tables are
 * in the base schema, so a failure to read them is a broken connection, not a
 * pending migration, and must stop the run rather than silently encode nothing.
 */
if (covers.error) {
  console.log(`no lesson covers on this database (${covers.error.message})\n`);
  covers.data = [];
}

const originals = [
  ...scenes.data.map((r) => r.storage_path),
  ...poses.data.map((r) => r.storage_path),
  ...covers.data.map((r) => r.cover_path),
]
  .filter(Boolean)
  // A path recorded twice — two lessons pointing at one cover — is one encode.
  .filter((p, i, all) => all.indexOf(p) === i)
  .filter((p) => !ONLY || p.startsWith(ONLY))
  .sort();

if (originals.length === 0) {
  console.error(ONLY ? `Nothing recorded under "${ONLY}".` : 'No artwork is recorded at all.');
  process.exit(1);
}

console.log(
  `${originals.length} originals · ${LADDER.length} widths (${LADDER.join(', ')})` +
    `${FORCE ? ' · rebuilding existing' : ''}${DRY ? ' · dry run' : ''}\n`,
);

/* ------------------------------------------------- what is already there -- */

/**
 * One `list` per directory rather than one existence check per file: a scene
 * directory holds a handful of objects and there are ~60 directories, so this is
 * sixty round trips instead of several hundred.
 */
const listed = new Map();
async function existsInBucket(path) {
  const dir = path.slice(0, path.lastIndexOf('/'));
  if (!listed.has(dir)) {
    const { data, error } = await db.storage.from(BUCKET).list(dir, { limit: 1000 });
    if (error) throw new Error(`could not list ${dir}: ${error.message}`);
    listed.set(dir, new Set(data.map((o) => o.name)));
  }
  return listed.get(dir).has(path.slice(dir.length + 1));
}

/* -------------------------------------------------------------- the work -- */

const classOf = (path) => path.slice(0, path.indexOf('/'));

let built = 0;
let skipped = 0;
let bytesIn = 0;
let bytesOut = 0;
const failures = [];

for (const original of originals) {
  const wanted = [];
  for (const width of LADDER) {
    const target = variantPath(original, width);
    if (!FORCE && (await existsInBucket(target))) {
      skipped += 1;
      continue;
    }
    wanted.push({ width, target });
  }

  if (wanted.length === 0) continue;

  if (DRY) {
    for (const w of wanted) console.log(`would build  ${w.target}`);
    built += wanted.length;
    continue;
  }

  try {
    const { data, error } = await db.storage.from(BUCKET).download(original);
    if (error || !data) throw new Error(`download failed: ${error?.message ?? 'no data'}`);
    const source = Buffer.from(await data.arrayBuffer());
    bytesIn += source.length;

    const quality = QUALITY[classOf(original)] ?? 85;

    for (const { width, target } of wanted) {
      const out = await sharp(source)
        // `withoutEnlargement` is the whole "never upscale" contract in one
        // option. Removing it would silently break cast figure heights.
        .resize({ width, withoutEnlargement: true })
        // `effort: 6` is slower to encode and smaller forever, which is the
        // right trade when the encode happens once and the download happens
        // every time. `smartSubsample` keeps hard edges — line art and the
        // cutouts' alpha boundary — from bleeding.
        .webp({ quality, effort: 6, smartSubsample: true })
        .toBuffer();

      const { error: upErr } = await db.storage
        .from(BUCKET)
        .upload(target, out, { contentType: 'image/webp', upsert: FORCE });
      if (upErr) throw new Error(`upload ${target} failed: ${upErr.message}`);

      bytesOut += out.length;
      built += 1;
      console.log(`  ${target}  ${Math.round(out.length / 1024)}KB`);
    }
  } catch (err) {
    // One bad object must not cost the other fifty-nine their run.
    failures.push(`${original}: ${err.message}`);
    console.log(`  ${original}  FAILED — ${err.message}`);
  }
}

/* ------------------------------------------------------------- the report -- */

console.log(
  `\n${DRY ? 'would build' : 'built'} ${built} · skipped ${skipped} (already present)` +
    `${failures.length ? ` · failed ${failures.length}` : ''}`,
);

if (bytesIn > 0) {
  console.log(
    `${Math.round(bytesIn / 1024)}KB of originals -> ${Math.round(bytesOut / 1024)}KB ` +
      `across ${LADDER.length} widths`,
  );
}

if (failures.length) {
  console.error('\nFailures:');
  for (const f of failures) console.error(`  ${f}`);
  // Non-zero so a CI step or a shell `&&` notices, but only after everything
  // that could be built has been.
  process.exit(1);
}

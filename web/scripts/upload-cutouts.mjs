/**
 * Upload the cast cutouts into the private `assets` bucket and record their paths.
 *
 * Replaces the manual "drag 28 files into the Storage UI, then run
 * db/06-record-cast-paths.sql" step. Same result, idempotent, and it verifies
 * what it did.
 *
 * Run from web/ so --env-file finds the local environment:
 *
 *   node --env-file=.env.local scripts/upload-cutouts.mjs
 *
 * The secret key is read by Node from .env.local and never printed.
 *
 * WHY THE TRIMMED COPIES, NOT assets/cutouts/:
 * The renderer scales a figure by `naturalHeight / REF_H` where REF_H is the
 * tallest TRIMMED cutout, and it bottom-anchors the image to the stage floor. An
 * untrimmed cutout is a 1408x768 canvas that is ~93% transparent, so its visible
 * figure sits wherever it happens to sit — CSS positions the canvas, not the
 * person, which makes left/mid/right silently do nothing and every figure the
 * wrong size. Trimming is a locked decision in STATE.md for exactly that reason.
 *
 * Rebuild them first if the folder is missing:
 *   python tools/png_trim.py assets/cutouts assets/cutouts-trimmed
 */
import { createClient } from '@supabase/supabase-js';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const BUCKET = 'assets';
const MOODS = ['neutral', 'happy', 'think', 'worried', 'shock', 'proud', 'frustrated'];
const CHARACTERS = ['maya', 'sam', 'dev', 'priya'];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    'Missing credentials. Run this from web/ as:\n' +
      '  node --env-file=.env.local scripts/upload-cutouts.mjs',
  );
  process.exit(1);
}

// cwd is web/, and the artwork is its sibling.
const SRC = resolve(process.cwd(), '..', 'assets', 'cutouts-trimmed');

try {
  await stat(SRC);
} catch {
  console.error(
    `No trimmed cutouts at ${SRC}\n` +
      'Rebuild them (they are gitignored on purpose — derived from assets/cutouts/):\n' +
      '  python tools/png_trim.py assets/cutouts assets/cutouts-trimmed',
  );
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

// ---- 1. check the roster is complete before uploading any of it ----
const found = [];
const missing = [];
for (const character of CHARACTERS) {
  let files = [];
  try {
    files = await readdir(join(SRC, character));
  } catch {
    missing.push(`${character}/ (folder absent)`);
    continue;
  }
  for (const mood of MOODS) {
    if (files.includes(`${mood}.png`)) found.push({ character, mood });
    else missing.push(`${character}/${mood}.png`);
  }
}

console.log(`Found ${found.length} of ${CHARACTERS.length * MOODS.length} cutouts in ${SRC}`);
if (missing.length) {
  console.warn(`Missing ${missing.length}:\n  ${missing.join('\n  ')}`);
  console.warn('Uploading what exists. A missing cutout renders the frame without that figure.');
}

// ---- 2. upload ----
let uploaded = 0;
const failures = [];
for (const { character, mood } of found) {
  const path = `cast/${character}/${mood}.png`;
  const bytes = await readFile(join(SRC, character, `${mood}.png`));

  // PNG magic bytes. Cheap, and it catches a truncated or half-written file
  // before it becomes a broken image in a lesson.
  if (bytes.length < 8 || bytes.readUInt32BE(0) !== 0x89504e47) {
    failures.push(`${path}: not a PNG`);
    continue;
  }

  // upsert, because this script must be safe to re-run. The flat path scheme is
  // a deliberate narrowing of M7 R2.4 for the settled v1 roster; the CMS uses
  // uuid paths when it owns uploads, for cache busting.
  const { error } = await db.storage
    .from(BUCKET)
    .upload(path, bytes, { contentType: 'image/png', upsert: true });

  if (error) failures.push(`${path}: ${error.message}`);
  else uploaded += 1;
}
console.log(`Uploaded ${uploaded} file(s) to ${BUCKET}/cast/`);
if (failures.length) console.error(`Failed ${failures.length}:\n  ${failures.join('\n  ')}`);

// ---- 3. record the paths (what db/06-record-cast-paths.sql does) ----
const { data: members, error: mErr } = await db.from('cast_members').select('id, key');
if (mErr) {
  console.error(`Could not read cast_members: ${mErr.message}`);
  process.exit(1);
}

let wired = 0;
for (const m of members ?? []) {
  if (!CHARACTERS.includes(m.key)) continue;
  for (const mood of MOODS) {
    const path = `cast/${m.key}/${mood}.png`;
    const { error } = await db
      .from('cast_poses')
      .update({ storage_path: path })
      .eq('cast_member_id', m.id)
      .eq('mood', mood);
    if (!error) wired += 1;
  }
}
console.log(`Recorded ${wired} storage_path value(s) on cast_poses`);

// ---- 4. verify, the way the CMS does ----
const { data: poses } = await db.from('cast_poses').select('mood, storage_path, cast_members ( key )');
const withPath = (poses ?? []).filter((p) => p.storage_path);
const { data: signed } = await db.storage
  .from(BUCKET)
  .createSignedUrls(withPath.map((p) => p.storage_path), 60);
const reachable = (signed ?? []).filter((s) => s.signedUrl).length;

console.log(
  `\nVerified: ${poses?.length ?? 0} poses, ${withPath.length} with a path, ${reachable} reachable in Storage.`,
);
if (reachable === (poses?.length ?? 0) && reachable > 0) {
  console.log('All cutouts are usable. The reader will render figures.');
} else {
  console.warn('Some cutouts are still not reachable — see the artwork strip on /cms.');
  process.exitCode = 1;
}

/**
 * Draft a whole volume of lessons from a briefs file.
 *
 *   cd web && node scripts/batch-lessons.mjs ../content/briefs/volume-1.json
 *   cd web && node scripts/batch-lessons.mjs ../content/briefs/volume-1.json --limit 3
 *   cd web && node scripts/batch-lessons.mjs ../content/briefs/volume-1.json --only 5,6
 *
 * Needs the dev server up: every draft goes through POST /api/cms/draft-lesson,
 * which is the ONLY implementation of the prompt, the schema and the validator.
 * A standalone copy here would drift, and a drifted copy produces lessons the
 * CMS itself would have rejected.
 *
 * SEQUENTIAL ON PURPOSE. These are paid model calls that write rows. Firing
 * twenty at once turns one bad brief into twenty bad lessons and makes the cost
 * impossible to stop halfway. One at a time, printing as it goes, so a run can
 * be killed the moment the output looks wrong.
 *
 * Lessons land as `draft` + `members`, which saveDraft enforces. Nothing here
 * publishes anything, and nothing here is on a learner's path.
 *
 * --- THE PART THAT MATTERS ---
 *
 * PASSING VALIDATION IS NOT THE SAME AS BEING ANY GOOD. This is the single most
 * useful thing known about this pipeline, and it was learned from a generated
 * lesson that passed every automated check and was still unpublishable: it had
 * concepts identical to lesson 1, frameworks identical to lesson 1, and one
 * revision card word-for-word identical. Two tiles, one lesson — and because
 * search indexes concepts, both matched the same queries.
 *
 * So this script runs a duplicate pass over everything it wrote and prints the
 * collisions. It cannot judge whether a lesson is *good*; it can catch the
 * specific failure that a model producing twenty lessons in one sitting is most
 * likely to commit, which is writing the same lesson repeatedly.
 *
 * Read the flagged pairs before publishing anything.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = /^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}

const BASE = process.env.CMS_BASE_URL ?? 'http://localhost:3000';
const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/batch-lessons.mjs <briefs.json> [--limit N] [--only i,j]');
  process.exit(1);
}

const argOf = (flag) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? null : process.argv[i + 1];
};
const limit = Number(argOf('--limit')) || Infinity;
const only = argOf('--only')?.split(',').map((n) => Number(n.trim()));

const doc = JSON.parse(readFileSync(file, 'utf8'));
let briefs = doc.briefs ?? [];
if (only) briefs = only.map((i) => briefs[i]).filter(Boolean);
briefs = briefs.slice(0, limit);

console.log(`${briefs.length} briefs from ${file}`);
console.log(`posting to ${BASE}/api/cms/draft-lesson\n`);

const made = [];
const failed = [];

for (const [i, b] of briefs.entries()) {
  const tag = `[${i + 1}/${briefs.length}] mod${b.module}`;
  process.stdout.write(`${tag} drafting... `);
  const t0 = Date.now();
  try {
    const res = await fetch(`${BASE}/api/cms/draft-lesson`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brief: b.brief, moduleId: b.module, effort: b.effort ?? 'high' }),
    });
    const json = await res.json();
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    if (!json.ok) {
      console.log(`FAILED (${secs}s) — ${json.error}`);
      if (json.problems) for (const p of json.problems) console.log(`      - ${p}`);
      failed.push({ i, module: b.module, error: json.error, problems: json.problems });
      continue;
    }
    console.log(`ok (${secs}s, ${json.attempts} attempt${json.attempts === 1 ? '' : 's'}) #${json.lessonId} "${json.title}" — ${json.frames} frames, ${json.arcType}`);
    made.push({ ...json, module: b.module, difficulty: b.difficulty });
  } catch (err) {
    console.log(`ERROR — ${err.message}`);
    failed.push({ i, module: b.module, error: err.message });
  }
}

console.log(`\n=== drafted ${made.length}, failed ${failed.length} ===`);

if (!made.length) process.exit(failed.length ? 1 : 0);

// ---- the duplicate pass ----
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const { data: lessons, error } = await db
  .from('lessons')
  .select('id, title, arc_type, module_id')
  .order('id');
if (error) throw error;

const { data: frames } = await db
  .from('lesson_frames')
  .select('lesson_id, kind, payload, narration, bubbles');

const byLesson = new Map();
for (const f of frames ?? []) {
  if (!byLesson.has(f.lesson_id)) byLesson.set(f.lesson_id, []);
  byLesson.get(f.lesson_id).push(f);
}

// Card TITLES are the sharpest duplicate signal available without concepts:
// a principle or framework titled the same thing in two lessons is the same
// lesson twice, whatever the surrounding prose does.
const cardTitles = (id) =>
  (byLesson.get(id) ?? [])
    .filter((f) => ['principle', 'framework', 'quiz'].includes(f.kind))
    .map((f) => String(f.payload?.title ?? '').trim().toLowerCase())
    .filter(Boolean);

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();

const collisions = [];
for (let a = 0; a < lessons.length; a++) {
  for (let b = a + 1; b < lessons.length; b++) {
    const A = lessons[a];
    const B = lessons[b];
    const shared = cardTitles(A.id).filter((t) => cardTitles(B.id).includes(t));
    const sameTitle = norm(A.title) === norm(B.title);
    if (shared.length || sameTitle) {
      collisions.push({ a: A, b: B, shared, sameTitle });
    }
  }
}

if (!collisions.length) {
  console.log('\nDuplicate pass: no shared card titles, no repeated lesson titles.');
} else {
  console.log(`\n!!! Duplicate pass: ${collisions.length} collision(s). REVIEW BEFORE PUBLISHING.`);
  for (const c of collisions) {
    console.log(`  #${c.a.id} "${c.a.title}"  <->  #${c.b.id} "${c.b.title}"`);
    if (c.sameTitle) console.log('     same lesson title');
    for (const s of c.shared) console.log(`     shared card title: "${s}"`);
  }
}

console.log('\nAll drafts are `draft` + `members`. Publish from /cms, one at a time, after reading them.');

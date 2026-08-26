/**
 * Take every draft lesson live: draft -> in_review -> published, then public.
 *
 *   cd web && node scripts/publish-lessons.mjs --dry
 *   cd web && node scripts/publish-lessons.mjs
 *
 * WHY A SCRIPT AND NOT THE CMS. The CMS does this one lesson at a time behind
 * three separate form submits, which is 66 round trips for 22 lessons. This
 * mirrors `setLessonStatus` and `setLessonVisibility` in lib/cms.ts exactly —
 * the same transition map, the same refusal to publish a lesson with no frames,
 * and the same published_at rule — rather than issuing bare UPDATEs.
 *
 * The three guarantees that matter, copied deliberately:
 *
 *   1. STATUS_TRANSITIONS is respected. draft cannot jump straight to
 *      published, so each lesson goes through in_review the way a human
 *      clicking the buttons would.
 *   2. A lesson with no frames is refused. Cheap to check, and the failure it
 *      prevents — a published lesson that renders as a blank stage — is one a
 *      learner hits before anyone else does.
 *   3. published_at is stamped on the FIRST publish and never overwritten. It
 *      means "when did this go live", not "when was it last touched".
 *
 * Publishing is the highest-privilege action in the app: it puts content in
 * front of every learner on the live site, because production reads this same
 * database. So --dry prints the plan and changes nothing, and the real run
 * prints each transition as it happens.
 */
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = /^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

// Mirrors STATUS_TRANSITIONS in lib/cms.ts.
const TRANSITIONS = {
  draft: ['in_review', 'archived'],
  in_review: ['published', 'draft', 'archived'],
  published: ['draft', 'archived'],
  archived: ['draft'],
};

const DRY = process.argv.includes('--dry');

const { data: lessons, error } = await db
  .from('lessons')
  .select('id, number, title, status, visibility, published_at, module_id, lesson_frames(count)')
  .order('module_id')
  .order('number');
if (error) throw error;

const todo = lessons.filter((l) => l.status !== 'published' || l.visibility !== 'public');
console.log(`${lessons.length} lessons, ${todo.length} not yet live${DRY ? '  (DRY RUN)' : ''}\n`);

let done = 0;
let skipped = 0;

for (const l of todo) {
  const frames = l.lesson_frames?.[0]?.count ?? 0;
  const tag = `#${String(l.id).padEnd(3)} ${l.title}`;

  if (!frames) {
    console.log(`SKIP ${tag} — no frames, refusing to publish`);
    skipped++;
    continue;
  }

  // Walk the state machine rather than jumping, exactly as the CMS would.
  const path = [];
  let cur = l.status;
  while (cur !== 'published') {
    const next = TRANSITIONS[cur]?.includes('published') ? 'published' : 'in_review';
    if (!TRANSITIONS[cur]?.includes(next)) {
      console.log(`SKIP ${tag} — cannot move from ${cur} to ${next}`);
      break;
    }
    path.push(next);
    cur = next;
  }

  const needsVisibility = l.visibility !== 'public';
  if (!path.length && !needsVisibility) continue;

  const plan = [...path.map((p) => `status=${p}`), needsVisibility ? 'visibility=public' : null]
    .filter(Boolean)
    .join(' -> ');
  console.log(`${DRY ? 'PLAN' : ' GO '} ${tag}  (${frames}f)  ${l.status}/${l.visibility}  ${plan}`);
  if (DRY) continue;

  for (const next of path) {
    const patch = { status: next };
    // First publish only, never overwritten.
    if (next === 'published' && !l.published_at) patch.published_at = new Date().toISOString();
    const { error: e } = await db.from('lessons').update(patch).eq('id', l.id);
    if (e) {
      console.log(`     FAILED at status=${next}: ${e.message}`);
      break;
    }
  }
  if (needsVisibility) {
    const { error: e } = await db.from('lessons').update({ visibility: 'public' }).eq('id', l.id);
    if (e) console.log(`     FAILED at visibility: ${e.message}`);
  }
  done++;
}

console.log(`\n${DRY ? 'would publish' : 'published'} ${done}, skipped ${skipped}`);

if (!DRY) {
  const { data: live } = await db
    .from('lessons')
    .select('id')
    .eq('status', 'published')
    .eq('visibility', 'public');
  console.log(`live now: ${live.length} of ${lessons.length}`);
}

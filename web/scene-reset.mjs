/**
 * One-off: inventory (and optionally delete) every SCENE background.
 *
 * Scope guard: only rows with scene_id set. Cast/cutout revisions use
 * cast_pose_id and the table's check constraint makes those mutually
 * exclusive, so cast artwork cannot be touched by this script.
 *
 * Run with --delete to actually remove. Without it, reports only.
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

const DELETE = process.argv.includes('--delete');
const BUCKET = 'assets';

// ---- scenes table
const { data: scenes, error: sErr } = await db
  .from('scenes')
  .select('id, key, storage_path')
  .order('key');
if (sErr) throw sErr;

// ---- scene revisions only
const { data: revs, error: rErr } = await db
  .from('asset_revisions')
  .select('id, scene_id, revision, status, storage_path, model, created_at')
  .not('scene_id', 'is', null)
  .order('created_at');
if (rErr) throw rErr;

const keyById = new Map(scenes.map((s) => [s.id, s.key]));

console.log('=== scenes table: which keys have a LIVE background ===');
for (const s of scenes) {
  console.log(
    `  ${s.key.padEnd(24)} ${s.storage_path ? `LIVE  ${s.storage_path}` : 'gradient (no image)'}`,
  );
}

console.log(`\n=== scene revisions (${revs.length}) ===`);
for (const r of revs) {
  console.log(
    `  ${(keyById.get(r.scene_id) ?? '?').padEnd(24)} rev${String(r.revision).padEnd(3)} ` +
      `${r.status.padEnd(11)} ${r.created_at.slice(0, 16)}  ${r.model}`,
  );
}

const byStatus = revs.reduce((a, r) => ((a[r.status] = (a[r.status] ?? 0) + 1), a), {});
console.log('\nby status:', JSON.stringify(byStatus));

// ---- storage objects actually present under scenes/
// list() is not recursive and scenes/ holds one FOLDER per key, so descend one
// level to reach the real .png objects. A folder entry has a null id.
const objs = [];
const { data: top, error: oErr } = await db.storage.from(BUCKET).list('scenes', { limit: 1000 });
if (oErr) console.log('storage list failed:', oErr.message);
else {
  for (const entry of top) {
    if (entry.id === null) {
      const { data: inner } = await db.storage.from(BUCKET).list(`scenes/${entry.name}`, { limit: 1000 });
      for (const f of inner ?? []) objs.push(`scenes/${entry.name}/${f.name}`);
    } else {
      objs.push(`scenes/${entry.name}`);
    }
  }
  console.log(`\n=== storage ${BUCKET}/scenes/ (${objs.length} objects) ===\n  ${objs.join('\n  ') || '(empty)'}`);
}

if (!DELETE) {
  console.log('\n--- report only. Re-run with --delete to remove all of the above. ---');
  process.exit(0);
}

console.log('\n############ DELETING ############');

// 1. storage objects referenced by any scene revision, plus everything under scenes/
const paths = new Set();
for (const r of revs) if (r.storage_path) paths.add(r.storage_path);
for (const s of scenes) if (s.storage_path) paths.add(s.storage_path);
for (const o of objs) paths.add(o);

if (paths.size) {
  const { data: rm, error: rmErr } = await db.storage.from(BUCKET).remove([...paths]);
  if (rmErr) console.log('storage remove error:', rmErr.message);
  else console.log(`storage: removed ${rm?.length ?? 0} of ${paths.size} object(s)`);
}

// 2. the revision rows (scene-only)
const ids = revs.map((r) => r.id);
if (ids.length) {
  const { error } = await db.from('asset_revisions').delete().in('id', ids);
  if (error) throw error;
  console.log(`asset_revisions: deleted ${ids.length} scene revision row(s)`);
}

// 3. unpoint every scene so frames fall back to the gradient
const { error: upErr } = await db
  .from('scenes')
  .update({ storage_path: null, attribution: null })
  .not('storage_path', 'is', null);
if (upErr) throw upErr;
console.log('scenes: storage_path cleared on all keys');

console.log('\nDone. Every scene key is now blank, so all of them count as "missing".');

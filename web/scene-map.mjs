/** Which scene keys each lesson needs, so a batch run can be planned. */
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

const { data: lessons, error: lErr } = await db.from('lessons').select('id, title').order('id');
if (lErr) throw lErr;
const { data: frames } = await db
  .from('lesson_frames')
  .select('lesson_id, scene_id, scenes(key)')
  .not('scene_id', 'is', null);

const perLesson = new Map();
const globalKeys = new Map();
for (const f of frames) {
  const key = f.scenes?.key;
  if (!key) continue;
  if (!perLesson.has(f.lesson_id)) perLesson.set(f.lesson_id, new Map());
  const m = perLesson.get(f.lesson_id);
  m.set(key, (m.get(key) ?? 0) + 1);
  globalKeys.set(key, (globalKeys.get(key) ?? 0) + 1);
}

for (const l of lessons) {
  const m = perLesson.get(l.id) ?? new Map();
  const keys = [...m.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`\nLesson ${l.id} — ${l.title}  (${keys.length} distinct keys, ${[...m.values()].reduce((a, b) => a + b, 0)} frames)`);
  for (const [k, n] of keys) console.log(`   ${k.padEnd(24)} ${n} frame(s)`);
}

console.log(`\n=== all keys in use (${globalKeys.size}) ===`);
for (const [k, n] of [...globalKeys.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`  ${k.padEnd(24)} ${n}`);
}

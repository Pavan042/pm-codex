/**
 * Download the newest draft per scene key so they can be reviewed as files.
 *
 * Latest-per-key: the batch fired twice for six keys, and only the most recent
 * revision is worth looking at.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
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

const OUT = process.argv[2] ?? 'D:/Claude Projects/PM learning Projects/tools/sd15/review-new';
mkdirSync(OUT, { recursive: true });

const { data: revs, error } = await db
  .from('asset_revisions')
  .select('id, revision, status, storage_path, model, created_at, scenes(key)')
  .not('scene_id', 'is', null)
  .order('created_at', { ascending: false });
if (error) throw error;

const latest = new Map();
for (const r of revs) {
  const key = r.scenes?.key;
  if (key && !latest.has(key)) latest.set(key, r);
}

console.log(`${latest.size} keys with a draft\n`);
for (const [key, r] of [...latest].sort()) {
  const { data, error: dErr } = await db.storage.from('assets').download(r.storage_path);
  if (dErr) { console.log(`  ${key}: download failed — ${dErr.message}`); continue; }
  const buf = Buffer.from(await data.arrayBuffer());
  writeFileSync(`${OUT}/${key}.png`, buf);
  console.log(`  ${key.padEnd(24)} rev${r.revision}  ${(buf.length / 1024).toFixed(0)}KB  ${r.id}`);
}
console.log(`\nwrote to ${OUT}`);

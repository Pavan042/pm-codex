/** Pull EVERY scene revision, named key-revN.png, so revisions can be compared. */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = {};
for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
  const m = /^([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const OUT = process.argv[2];
mkdirSync(OUT, { recursive: true });

const { data: revs, error } = await db
  .from('asset_revisions')
  .select('id, revision, status, storage_path, scenes(key)')
  .not('scene_id', 'is', null)
  .order('created_at');
if (error) throw error;

// Only keys that have more than one revision are worth downloading again.
const counts = new Map();
for (const r of revs) counts.set(r.scenes?.key, (counts.get(r.scenes?.key) ?? 0) + 1);

for (const r of revs) {
  const key = r.scenes?.key;
  if (!key || counts.get(key) < 2) continue;
  const { data, error: dErr } = await db.storage.from('assets').download(r.storage_path);
  if (dErr) { console.log(`  ${key} rev${r.revision}: ${dErr.message}`); continue; }
  const buf = Buffer.from(await data.arrayBuffer());
  writeFileSync(`${OUT}/${key}-rev${r.revision}.png`, buf);
  console.log(`  ${key}-rev${r.revision}.png  ${(buf.length / 1024).toFixed(0)} KB  ${r.id}`);
}

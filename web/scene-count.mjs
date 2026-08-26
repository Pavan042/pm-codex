/**
 * Print the number of scene revisions, and exit non-zero until it reaches a
 * target. Lets a batch driver wait on "the generation actually landed" rather
 * than on a guessed sleep — a ~95s image on a busy GPU is not a fixed number.
 *
 *   node scene-count.mjs           # report
 *   node scene-count.mjs 20        # exit 0 only once there are >= 20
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

const { data, error } = await db
  .from('asset_revisions')
  .select('id, scenes(key)')
  .not('scene_id', 'is', null);
if (error) throw error;

const target = Number(process.argv[2]);
console.log(`${data.length} scene revisions`);
if (Number.isFinite(target)) process.exit(data.length >= target ? 0 : 1);

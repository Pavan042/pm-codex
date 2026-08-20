/**
 * Insert a lesson from its JSON, straight through the API. No SQL text.
 *
 * Run from web/ so --env-file finds the local environment:
 *
 *   node --env-file=.env.local scripts/insert-lesson.mjs ../content/lessons/003-caused-nothing.json
 *   node --env-file=.env.local scripts/insert-lesson.mjs ../content/lessons/*.json
 *
 * The secret key is read by Node from .env.local and never printed.
 *
 * WHY THIS EXISTS, AND WHY IT REPLACES PASTING SQL
 * ------------------------------------------------
 * `tools/lesson_to_sql.py` emits correct SQL. Getting it into Postgres was the
 * problem: the Supabase SQL Editor cuts a statement without respecting string
 * literals, so a lesson whose PROSE contains ordinary punctuation splits the
 * INSERT and the tail is parsed as SQL. Lesson 3 produced
 * `ERROR: 42P01: relation "two" does not exist` from the sentence "…split these
 * accounts into two groups", then, after that was reworded,
 * `relation "a" does not exist` from "…sort themselves into a group".
 *
 * The file was valid every time — quote state balanced, the only real `into`
 * targets being `lessons`, `lesson_frames` and `frame_cast`. Chasing it meant
 * rewriting sentences to avoid words the editor might mis-tokenise, which is the
 * curriculum bending around a text box. Two reworded lessons in and the error had
 * only moved to the next bare noun, so the approach was wrong, not unfinished.
 *
 * Here the prose is a JSON string in an HTTP body. There is no statement to
 * split and no tokeniser to satisfy, so no sentence a writer types can break the
 * load. `lesson_to_sql.py` stays — it is the readable artefact and the thing to
 * hand someone who wants to see what will happen — but this is how lessons land.
 *
 * SEMANTICS ARE lesson_to_sql.py's, DELIBERATELY IDENTICAL:
 *   - the lesson row upserts on (module_id, number)
 *   - status / visibility / published_at are set on INSERT ONLY, so re-running
 *     can never unpublish a live lesson
 *   - frames are derived from the JSON, so they are REPLACED wholesale rather
 *     than merged; frame_cast cascades from the frame delete
 *   - cast and scene keys are resolved to ids here rather than baked into the
 *     file, so a reseeded database still works
 */
import { createClient } from '@supabase/supabase-js';
import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error(
    'Missing credentials. Run this from web/ as:\n' +
      '  node --env-file=.env.local scripts/insert-lesson.mjs <lesson.json>',
  );
  process.exit(1);
}

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error(
    'Give it at least one lesson JSON:\n' +
      '  node --env-file=.env.local scripts/insert-lesson.mjs ../content/lessons/003-caused-nothing.json',
  );
  process.exit(1);
}

const db = createClient(url, key, { auth: { persistSession: false } });

/** key -> id, for the two closed vocabularies the frames reference. */
async function lookup(table) {
  const { data, error } = await db.from(table).select('id, key');
  if (error) throw new Error(`reading ${table}: ${error.message}`);
  return new Map(data.map((r) => [r.key, r.id]));
}

const [castIds, sceneIds] = await Promise.all([lookup('cast_members'), lookup('scenes')]);

let failures = 0;

for (const p of paths) {
  const file = basename(p);
  try {
    const doc = JSON.parse(await readFile(resolve(p), 'utf8'));
    const L = doc.lesson ?? {};
    const frames = doc.frames ?? [];

    // Resolve every key BEFORE writing anything. A lesson that references a
    // scene or character that does not exist must fail without having half
    // replaced the frames of a lesson that was previously fine.
    const unknownCast = new Set();
    const unknownScene = new Set();
    if (L.premise_protagonist && !castIds.has(L.premise_protagonist)) unknownCast.add(L.premise_protagonist);
    for (const f of frames) {
      if (f.scene && !sceneIds.has(f.scene)) unknownScene.add(f.scene);
      for (const c of f.cast ?? []) if (!castIds.has(c.member)) unknownCast.add(c.member);
    }
    if (unknownCast.size || unknownScene.size) {
      throw new Error(
        `unknown keys — cast: [${[...unknownCast]}] scenes: [${[...unknownScene]}]. ` +
          'Seed them or fix the JSON; nothing was written.',
      );
    }

    const concepts = doc.meta?.concepts_introduced ?? [];
    const moduleId = L.module_id ?? null;
    const number = L.number ?? null;

    // --- the lesson row ---
    const editable = {
      title: L.title,
      premise_protagonist: castIds.get(L.premise_protagonist) ?? null,
      premise_situation: L.premise_situation ?? null,
      arc_type: L.arc_type ?? null,
      difficulty: L.difficulty ?? null,
      concepts,
    };

    let q = db.from('lessons').select('id, status, visibility').limit(1);
    q = moduleId === null ? q.is('module_id', null) : q.eq('module_id', moduleId);
    const { data: existing, error: exErr } = await q.eq('number', number).maybeSingle();
    if (exErr) throw new Error(`looking up the lesson: ${exErr.message}`);

    let lessonId;
    let verb;
    if (existing) {
      // NOTE the omission: status, visibility and published_at are not in
      // `editable`, so a published lesson stays published through a re-run.
      const { error } = await db.from('lessons').update(editable).eq('id', existing.id);
      if (error) throw new Error(`updating the lesson: ${error.message}`);
      lessonId = existing.id;
      verb = `updated (kept ${existing.status} + ${existing.visibility})`;
    } else {
      const { data, error } = await db
        .from('lessons')
        .insert({ ...editable, module_id: moduleId, number, status: L.status ?? 'draft' })
        .select('id')
        .single();
      if (error) throw new Error(`inserting the lesson: ${error.message}`);
      lessonId = data.id;
      verb = `inserted as ${L.status ?? 'draft'}`;
    }

    // --- frames, replaced wholesale ---
    const { error: delErr } = await db.from('lesson_frames').delete().eq('lesson_id', lessonId);
    if (delErr) throw new Error(`clearing frames: ${delErr.message}`);

    const rows = frames.map((f) => ({
      lesson_id: lessonId,
      ordinal: f.ordinal,
      kind: f.kind,
      scene_id: f.scene ? sceneIds.get(f.scene) : null,
      narration: f.narration ?? null,
      bubbles: f.bubbles ?? [],
      payload: f.payload ?? {},
      meter: f.meter ?? null,
    }));
    const { data: inserted, error: frErr } = await db
      .from('lesson_frames')
      .insert(rows)
      .select('id, ordinal');
    if (frErr) throw new Error(`inserting frames: ${frErr.message}`);

    const idByOrdinal = new Map(inserted.map((r) => [r.ordinal, r.id]));

    // --- frame_cast ---
    const castRows = frames.flatMap((f) =>
      (f.cast ?? []).map((c) => ({
        frame_id: idByOrdinal.get(f.ordinal),
        cast_member_id: castIds.get(c.member),
        mood: c.mood,
        position: c.position,
      })),
    );
    if (castRows.length) {
      const { error } = await db.from('frame_cast').insert(castRows);
      if (error) throw new Error(`inserting frame_cast: ${error.message}`);
    }

    // --- read back what is actually there, rather than trusting the writes ---
    const [{ count: frameCount }, { count: missingScene }] = await Promise.all([
      db.from('lesson_frames').select('*', { count: 'exact', head: true }).eq('lesson_id', lessonId),
      db
        .from('lesson_frames')
        .select('*', { count: 'exact', head: true })
        .eq('lesson_id', lessonId)
        .is('scene_id', null)
        .not('kind', 'in', '("title","lookahead")'),
    ]);

    console.log(
      `OK   ${file}\n` +
        `     lesson ${lessonId} "${L.title}" — ${verb}\n` +
        `     ${frameCount} frames, ${castRows.length} frame_cast rows` +
        (missingScene ? `, ${missingScene} frames missing a scene` : ''),
    );
  } catch (e) {
    failures += 1;
    console.error(`FAIL ${file}\n     ${e instanceof Error ? e.message : e}`);
  }
}

if (failures) {
  console.error(`\n${failures} of ${paths.length} failed.`);
  process.exit(1);
}
console.log(`\n${paths.length} lesson${paths.length === 1 ? '' : 's'} loaded.`);

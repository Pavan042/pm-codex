/**
 * M7 Parts 1 and 4 for scenes: generate → store → review → approve.
 *
 * The shape of this module follows R6.2's split, and it is the thing to hold on
 * to while reading it:
 *
 *   scenes.storage_path   what the renderer draws. One row. Always approved.
 *   asset_revisions       how we got there. Every attempt, prompt, seed, verdict.
 *
 * So generation NEVER touches the `scenes` row. Approval is the only write that
 * does, and it is one UPDATE. That is what makes a bad generation harmless: it
 * lands as a draft revision, the live scene keeps whatever it had, and a learner
 * sees nothing change until someone approves.
 */
import 'server-only';
import { randomInt, randomUUID } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { DRAFT_MODEL, FINAL_MODEL, MAX_REFERENCES, generateImage, type ReferenceImage } from './gemini';
import { SUBJECT_MAX, assemblePrompt } from './prompt';
import type { AssetRevision, RevisionStatus, SceneRow, Tier } from './types';

const BUCKET = 'assets';
const SIGNED_URL_TTL = 3600; // M8 R5.5 caps signed URLs at one hour

/** M8 R3.3 — images, 50/day. Keyed per-admin once M3 lands; org-wide until then. */
export const DAILY_IMAGE_LIMIT = 50;

/** The style anchor. Referenced by every scene generated after it (R4.3). */
export const ANCHOR_KEY = 'office-desk-cluster';

/** Cutouts attached so the scene's palette binds to the real artwork. */
const REFERENCE_CAST: { member: string; mood: string }[] = [
  { member: 'maya', mood: 'neutral' },
  { member: 'sam', mood: 'neutral' },
];

// ---------------------------------------------------------------- reads

function toSceneRow(r: Record<string, unknown>): SceneRow {
  return {
    id: r.id as number,
    key: r.key as string,
    title: r.title as string,
    description: (r.description as string) ?? null,
    tags: ((r.tags as string[]) ?? []) as string[],
    storagePath: (r.storage_path as string) ?? null,
    attribution: (r.attribution as string) ?? null,
  };
}

function toRevision(r: Record<string, unknown>): AssetRevision {
  return {
    id: r.id as string,
    sceneId: (r.scene_id as number) ?? null,
    revision: r.revision as number,
    parentId: (r.parent_id as string) ?? null,
    subjectPrompt: (r.subject_prompt as string) ?? null,
    fullPrompt: (r.full_prompt as string) ?? null,
    seed: (r.seed as string) ?? null,
    model: (r.model as string) ?? null,
    referenceIds: ((r.reference_ids as string[]) ?? []) as string[],
    status: r.status as RevisionStatus,
    inReferenceSet: Boolean(r.in_reference_set),
    feedback: (r.feedback as string) ?? null,
    altText: (r.alt_text as string) ?? null,
    storagePath: (r.storage_path as string) ?? null,
    attribution: (r.attribution as string) ?? null,
    createdAt: r.created_at as string,
  };
}

const REVISION_COLUMNS =
  'id, scene_id, revision, parent_id, subject_prompt, full_prompt, seed, model, ' +
  'reference_ids, status, in_reference_set, feedback, alt_text, storage_path, attribution, created_at';

/**
 * The scenes page in one query set: every scene, its revision counts, and how
 * many authored frames are waiting on it.
 *
 * Frame usage is what orders the work — `assets/scene-prompts.md` picks the
 * anchor because it carries six of lesson 1's sixteen frames, and that number
 * should come from the database rather than from a document that can go stale.
 */
export async function listSceneAssets() {
  const db = createAdminClient();

  const [{ data: scenes, error: sErr }, { data: revs, error: rErr }, { data: frames, error: fErr }] =
    await Promise.all([
      db.from('scenes').select('id, key, title, description, tags, storage_path, attribution').order('id'),
      db
        .from('asset_revisions')
        .select('id, scene_id, revision, status, created_at')
        .not('scene_id', 'is', null)
        .order('revision', { ascending: false }),
      db.from('lesson_frames').select('scene_id').not('scene_id', 'is', null),
    ]);

  if (sErr) throw sErr;
  if (fErr) throw fErr;

  // A missing revisions table is reported, not thrown: the thirty scene keys are
  // still worth showing, and the page's own banner is a better place to say
  // "run the migration" than an error screen is.
  let migration: string | null = null;
  if (rErr) {
    const wrapped = revisionTableError(rErr);
    if (!(wrapped instanceof MigrationRequired)) throw wrapped;
    migration = wrapped.message;
  }

  const frameCount = new Map<number, number>();
  for (const f of frames ?? []) {
    const id = f.scene_id as number;
    frameCount.set(id, (frameCount.get(id) ?? 0) + 1);
  }

  const bySceneId = new Map<number, { drafts: number; total: number; latestStatus: RevisionStatus | null }>();
  for (const r of revs ?? []) {
    const id = r.scene_id as number;
    const entry = bySceneId.get(id) ?? { drafts: 0, total: 0, latestStatus: null };
    entry.total += 1;
    if (r.status === 'draft') entry.drafts += 1;
    // revs are ordered revision desc, so the first one seen is the newest.
    if (entry.latestStatus === null) entry.latestStatus = r.status as RevisionStatus;
    bySceneId.set(id, entry);
  }

  const rows = (scenes ?? []).map((raw) => {
    const scene = toSceneRow(raw as Record<string, unknown>);
    const stats = bySceneId.get(scene.id) ?? { drafts: 0, total: 0, latestStatus: null };
    return { scene, framesUsing: frameCount.get(scene.id) ?? 0, ...stats };
  });

  return { rows, migration };
}

export async function getSceneByKey(key: string): Promise<SceneRow | null> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('scenes')
    .select('id, key, title, description, tags, storage_path, attribution')
    .eq('key', key)
    .maybeSingle();
  if (error) throw error;
  return data ? toSceneRow(data as Record<string, unknown>) : null;
}

export async function listSceneRevisions(sceneId: number): Promise<AssetRevision[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('asset_revisions')
    .select(REVISION_COLUMNS)
    .eq('scene_id', sceneId)
    .order('revision', { ascending: false });
  if (error) throw revisionTableError(error);
  return (data ?? []).map((r) => toRevision(r as unknown as Record<string, unknown>));
}

export async function getRevision(id: string): Promise<AssetRevision | null> {
  const db = createAdminClient();
  const { data, error } = await db.from('asset_revisions').select(REVISION_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw revisionTableError(error);
  return data ? toRevision(data as unknown as Record<string, unknown>) : null;
}

/**
 * Thrown when `asset_revisions` is not in the database yet — the single most
 * likely failure on a fresh checkout, since the migration is run by hand in the
 * SQL editor. Its own type so the read pages can degrade to a banner instead of
 * an error screen, while every write still refuses outright.
 */
export class MigrationRequired extends Error {
  readonly file = 'db/migrations/004-asset-revisions.sql';
}

/**
 * Neither layer's message for a missing table tells anyone which file to run,
 * so this says it. Both phrasings are matched because the request never reaches
 * Postgres: PostgREST answers `PGRST205 Could not find the table ... in the
 * schema cache` from its own cache, and only a direct SQL path would produce
 * Postgres's own `42P01 relation ... does not exist`.
 */
function revisionTableError(err: { message?: string; code?: string }): Error {
  const message = err.message ?? '';
  const missing =
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /relation .*asset_revisions.* does not exist/i.test(message) ||
    /could not find the table .*asset_revisions/i.test(message);
  if (missing) {
    return new MigrationRequired(
      'The asset_revisions table does not exist yet. Run db/migrations/004-asset-revisions.sql ' +
        'in the Supabase SQL Editor — it is where every generated image records its prompt, ' +
        `seed and review state. Postgres said: ${message}`,
    );
  }
  return new Error(message || 'Could not read asset_revisions.');
}

/** Signed previews for the CMS. Batched — the review page shows every revision. */
export async function signPreviews(paths: (string | null)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!unique.length) return {};
  const db = createAdminClient();
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls(unique, SIGNED_URL_TTL);
  if (error) throw error;
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

// ---------------------------------------------------------------- per lesson

/**
 * What does one lesson still need drawn?
 *
 * THE POINT OF THIS FILE, restated because it is easy to lose: a scene image is
 * generated ONCE PER KEY, EVER — not once per lesson. `scenes.storage_path` is a
 * single row shared by the whole curriculum, so the fortieth lesson set in
 * `meeting-room` renders the same approved image the first one did and generates
 * nothing. What a new lesson can need is only the keys nobody has drawn yet,
 * and for a mature library that is usually none of them.
 *
 * So this is a diminishing list by construction. Lesson 1 needs five images;
 * lesson 2 will need one or two; lesson 20 will very often need zero.
 */
export type LessonSceneNeed = {
  lessonId: number;
  number: number | null;
  title: string;
  status: string;
  keys: {
    sceneId: number;
    key: string;
    title: string;
    frames: number;
    hasImage: boolean;
    /** False for a key whose subject block is still the auto-derived draft. */
    ready: boolean;
  }[];
};

export async function listLessonSceneNeeds(): Promise<LessonSceneNeed[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('lessons')
    .select('id, number, title, status, lesson_frames ( scenes ( id, key, title, description, tags, storage_path, attribution ) )')
    .order('number', { ascending: true, nullsFirst: false });
  if (error) throw error;

  // Imported lazily: prompt.ts is pure, but keeping the import at the top would
  // pull the whole prompt module into anything that only wants a scene list.
  const { subjectFor } = await import('./prompt');

  return (data ?? []).map((row) => {
    const frames = (row.lesson_frames ?? []) as unknown as { scenes: Record<string, unknown> | null }[];
    const byKey = new Map<string, LessonSceneNeed['keys'][number]>();

    for (const f of frames) {
      if (!f.scenes) continue;
      const scene = toSceneRow(f.scenes);
      const existing = byKey.get(scene.key);
      if (existing) {
        existing.frames += 1;
        continue;
      }
      byKey.set(scene.key, {
        sceneId: scene.id,
        key: scene.key,
        title: scene.title,
        frames: 1,
        hasImage: Boolean(scene.storagePath),
        ready: subjectFor(scene).authored,
      });
    }

    return {
      lessonId: row.id as number,
      number: (row.number as number) ?? null,
      title: row.title as string,
      status: row.status as string,
      keys: [...byKey.values()].sort((a, b) => b.frames - a.frames || a.key.localeCompare(b.key)),
    };
  });
}

/** One generation per key, capped per call so a click cannot empty the budget. */
const BATCH_MAX = 8;

export type BatchResult = {
  key: string;
  outcome: 'generated' | 'skipped' | 'failed';
  detail: string;
};

/**
 * Generate every image this lesson is still missing — one click, not one per key.
 *
 * Deliberately NOT automatic on lesson save. Each of these costs money and needs
 * a human to look at it, and a generate-on-write trigger is how a typo in a
 * premise turns into eight images nobody asked for. This is the same work
 * without the clicking: explicit, batched, and it reports what it skipped.
 *
 * Sequential rather than parallel: the provider rate-limits, and a batch that
 * half-succeeds because six calls raced is worse than one that takes a minute.
 */
export async function generateMissingForLesson(lessonId: number, tier: Tier): Promise<BatchResult[]> {
  const needs = (await listLessonSceneNeeds()).find((l) => l.lessonId === lessonId);
  if (!needs) throw new Error(`No lesson ${lessonId}.`);

  const missing = needs.keys.filter((k) => !k.hasImage);
  if (!missing.length) return [];

  const results: BatchResult[] = [];
  const { subjectFor } = await import('./prompt');

  for (const need of missing.slice(0, BATCH_MAX)) {
    if (!need.ready) {
      results.push({
        key: need.key,
        outcome: 'skipped',
        detail:
          'No authored subject block — only an auto-derived draft, which is a starting point, not ' +
          'something to send. Open the key and write the shot first.',
      });
      continue;
    }

    const scene = await getSceneByKey(need.key);
    if (!scene) {
      results.push({ key: need.key, outcome: 'failed', detail: 'The scene row disappeared mid-batch.' });
      continue;
    }

    try {
      const { revision, warnings } = await generateSceneImage({
        sceneKey: need.key,
        subject: subjectFor(scene).subject,
        tier,
      });
      results.push({
        key: need.key,
        outcome: 'generated',
        detail: `Revision ${revision.revision} on ${revision.model}, awaiting review.${
          warnings.length ? ` ${warnings.join(' ')}` : ''
        }`,
      });
    } catch (e) {
      results.push({ key: need.key, outcome: 'failed', detail: e instanceof Error ? e.message : String(e) });
      // A cap breach or a bad key will fail identically for every remaining
      // item, so stop rather than logging the same message eight times.
      if (e instanceof Error && /Daily image cap|API key|quota/i.test(e.message)) break;
    }
  }

  const overflow = missing.length - Math.min(missing.length, BATCH_MAX);
  if (overflow > 0) {
    results.push({
      key: '',
      outcome: 'skipped',
      detail: `${overflow} more key${overflow === 1 ? '' : 's'} not attempted — ${BATCH_MAX} per click. Run it again.`,
    });
  }

  return results;
}

/** Every key that already has an approved image, for the frame picker. */
export async function listApprovedScenes(): Promise<SceneRow[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('scenes')
    .select('id, key, title, description, tags, storage_path, attribution')
    .not('storage_path', 'is', null)
    .order('key');
  if (error) throw error;
  return (data ?? []).map((r) => toSceneRow(r as Record<string, unknown>));
}

/** Frames of one lesson, with their current scene. For the review picker. */
export async function listLessonFrameScenes(lessonId: number) {
  const db = createAdminClient();
  const { data, error } = await db
    .from('lesson_frames')
    .select('id, ordinal, kind, narration, scenes ( id, key, title, storage_path )')
    .eq('lesson_id', lessonId)
    .order('ordinal');
  if (error) throw error;

  return (data ?? []).map((f) => {
    const scene = (f.scenes as unknown as { id: number; key: string; title: string; storage_path: string | null } | null);
    return {
      id: f.id as string,
      ordinal: f.ordinal as number,
      kind: f.kind as string,
      narration: (f.narration as string) ?? null,
      sceneId: scene?.id ?? null,
      sceneKey: scene?.key ?? null,
      sceneTitle: scene?.title ?? null,
      sceneHasImage: Boolean(scene?.storage_path),
    };
  });
}

/**
 * Point one frame at a different scene key.
 *
 * The cheapest fix in the whole pipeline, and the one most often correct: if a
 * frame looks wrong in a room, the answer is frequently another room that has
 * already been drawn and approved, not another generation. Costs nothing and
 * takes effect immediately.
 *
 * Bound to the closed index like everything else — a key that does not exist is
 * rejected rather than created.
 */
export async function setFrameScene(frameId: string, sceneKey: string) {
  const db = createAdminClient();
  const scene = await getSceneByKey(sceneKey);
  if (!scene) throw new Error(`No scene with key "${sceneKey}". The index is closed.`);

  const { error } = await db.from('lesson_frames').update({ scene_id: scene.id }).eq('id', frameId);
  if (error) throw error;
  return scene;
}

// ---------------------------------------------------------------- rate limit

/**
 * M8 R3.3, images 50/day. Counted off asset_revisions rather than a counter
 * table: one row per generation is already written there, so the count cannot
 * drift from reality the way a separate tally can.
 *
 * Org-wide today because there is no auth (M3) and therefore no per-admin
 * identity to key on. `created_by` is already on the table for when there is.
 */
export async function dailyImageCount(): Promise<number> {
  const db = createAdminClient();
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const { count, error } = await db
    .from('asset_revisions')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', since.toISOString());
  if (error) {
    const wrapped = revisionTableError(error);
    // No table means nothing has been generated, which is a true answer to this
    // question. Generation itself refuses before it spends anything — see the
    // revision read at the top of generateSceneImage().
    if (wrapped instanceof MigrationRequired) return 0;
    throw wrapped;
  }
  return count ?? 0;
}

/**
 * Is the history table there? One row at most.
 *
 * Read paths that never touch `asset_revisions` — the per-lesson view is all
 * `lessons` and `scenes` — otherwise cannot tell, and would offer a Generate
 * button that fails on its first write.
 *
 * Deliberately NOT a `head: true` count. A HEAD request has no response body, so
 * PostgREST's 404 arrives with nothing to read and supabase-js reports no error
 * at all — the probe came back "ready" against a database that had no such
 * table. A one-row select gets the JSON error body and the PGRST205 code with it.
 */
export async function revisionsTableReady(): Promise<boolean> {
  try {
    const db = createAdminClient();
    const { error } = await db.from('asset_revisions').select('id').limit(1);
    if (error) throw revisionTableError(error);
    return true;
  } catch (e) {
    if (e instanceof MigrationRequired) return false;
    throw e;
  }
}

// ---------------------------------------------------------------- references

/**
 * Build the reference set for one generation (M7 R4.3).
 *
 * Order matters, because the cap truncates: approved scenes first — that is the
 * style lock, and the anchor is the most important image in the library — then
 * the cast cutouts, which bind palette and line weight.
 *
 * Cast poses were uploaded flat, before asset_revisions existed (R2.4), so they
 * are identified by Storage path rather than by revision id. `reference_ids`
 * records whichever applies.
 */
async function loadReferences(excludeSceneId: number | null) {
  const db = createAdminClient();
  const out: ReferenceImage[] = [];
  const ids: string[] = [];

  const { data: approved, error: aErr } = await db
    .from('asset_revisions')
    .select('id, storage_path, scene_id, scenes ( key )')
    .eq('in_reference_set', true)
    .not('scene_id', 'is', null)
    .not('storage_path', 'is', null);
  if (aErr) throw revisionTableError(aErr);

  const sceneRefs = (approved ?? [])
    // A scene is not its own reference — that would just ask the model to copy
    // the image being replaced, which is the opposite of acting on feedback.
    .filter((r) => r.scene_id !== excludeSceneId)
    .sort((a, b) => {
      const key = (r: typeof a) => (r.scenes as unknown as { key?: string } | null)?.key ?? '';
      return (key(b) === ANCHOR_KEY ? 1 : 0) - (key(a) === ANCHOR_KEY ? 1 : 0);
    })
    .slice(0, 4);

  for (const r of sceneRefs) {
    const img = await downloadReference(r.storage_path as string);
    if (img) {
      out.push(img);
      ids.push(r.id as string);
    }
  }

  const { data: poses, error: pErr } = await db
    .from('cast_poses')
    .select('mood, storage_path, cast_members ( key )')
    .not('storage_path', 'is', null);
  if (pErr) throw pErr;

  for (const want of REFERENCE_CAST) {
    const hit = (poses ?? []).find(
      (p) =>
        (p.cast_members as unknown as { key?: string } | null)?.key === want.member && p.mood === want.mood,
    );
    if (!hit) continue;
    const img = await downloadReference(hit.storage_path as string);
    if (img) {
      out.push(img);
      ids.push(hit.storage_path as string);
    }
  }

  return { references: out.slice(0, MAX_REFERENCES), referenceIds: ids.slice(0, MAX_REFERENCES) };
}

/**
 * Pull one reference out of the private bucket.
 *
 * Returns null rather than throwing: a reference that cannot be read degrades
 * the generation, it does not break it, and failing the whole call because one
 * of six references is missing would be the wrong trade. M7 R5.4's principle,
 * applied on the authoring side.
 */
async function downloadReference(path: string): Promise<ReferenceImage | null> {
  try {
    const db = createAdminClient();
    const { data, error } = await db.storage.from(BUCKET).download(path);
    if (error || !data) return null;
    const bytes = Buffer.from(await data.arrayBuffer());
    const sniffed = sniffImage(bytes);
    if (!sniffed) return null;
    return { mimeType: sniffed.mimeType, data: bytes.toString('base64'), label: path };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- generate

export type GenerateSceneResult = {
  revision: AssetRevision;
  warnings: string[];
  referencesUsed: number;
  remainingToday: number;
};

/**
 * Generate one scene image and land it as a NEW DRAFT REVISION.
 *
 * Nothing here is visible to a learner. `scenes.storage_path` is untouched —
 * see approveRevision().
 */
export async function generateSceneImage(opts: {
  sceneKey: string;
  subject: string;
  tier: Tier;
  seed?: string;
  parentId?: string | null;
}): Promise<GenerateSceneResult> {
  const subject = opts.subject.trim();
  if (subject.length < 40) {
    throw new Error('That subject is too short to describe a room. Write the shot, or start from the derived draft.');
  }
  if (subject.length > SUBJECT_MAX) {
    throw new Error(`Subject is ${subject.length} characters; the cap is ${SUBJECT_MAX}.`);
  }
  if (/\[DRAFT —/.test(subject)) {
    throw new Error(
      'This subject is still the auto-derived draft. Edit it — name the furniture, the palette, and ' +
        'what stays above the horizon — then delete the bracketed note.',
    );
  }

  const used = await dailyImageCount();
  if (used >= DAILY_IMAGE_LIMIT) {
    throw new Error(
      `Daily image cap reached (${used}/${DAILY_IMAGE_LIMIT}, M8 R3.3). This resets at 00:00 UTC. ` +
        'The cap exists so a loop in the CMS cannot quietly spend a month of budget in an afternoon.',
    );
  }

  const scene = await getSceneByKey(opts.sceneKey);
  if (!scene) {
    throw new Error(
      `No scene with key "${opts.sceneKey}". The index is closed — generation binds to a key that ` +
        'already exists in db/03-seed-scenes.sql and never invents one.',
    );
  }

  // Read the history BEFORE spending anything. It is needed for the revision
  // number and the parent link either way, and doing it first means a missing
  // migration fails here rather than after an image has been paid for and
  // uploaded with nowhere to record it.
  const existing = await listSceneRevisions(scene.id);

  const { references, referenceIds } = await loadReferences(scene.id);
  const prompt = assemblePrompt(subject, { withReferences: references.length > 0 });
  const model = opts.tier === 'final' ? FINAL_MODEL : DRAFT_MODEL;
  const seed = opts.seed?.trim() || String(randomInt(1, 2_147_483_647));

  const image = await generateImage({ prompt, model, references, seed });

  const sniffed = sniffImage(image.bytes);
  if (!sniffed) {
    throw new Error(
      'The provider returned bytes that are not a PNG, JPEG or WebP. Nothing was stored — ' +
        'M8 R5.2 sniffs magic bytes rather than trusting the declared content type.',
    );
  }

  const path = `scenes/${scene.key}/${randomUUID()}.${sniffed.ext}`;
  const db = createAdminClient();
  const { error: upErr } = await db.storage.from(BUCKET).upload(path, image.bytes, {
    contentType: sniffed.mimeType,
    upsert: false, // a fresh uuid every time; a collision here means something is wrong
  });
  if (upErr) {
    throw new Error(
      `Upload to the ${BUCKET} bucket failed: ${upErr.message}. The bucket is private and ` +
        'server-write-only (db/05-storage-buckets.sql) — this needs the secret key, not the publishable one.',
    );
  }

  const nextRevision = (existing[0]?.revision ?? 0) + 1;
  const parentId = opts.parentId ?? existing[0]?.id ?? null;
  const date = new Date().toISOString().slice(0, 10);

  const { data: inserted, error: insErr } = await db
    .from('asset_revisions')
    .insert({
      scene_id: scene.id,
      revision: nextRevision,
      parent_id: parentId,
      subject_prompt: subject,
      full_prompt: prompt,
      seed: image.seedDropped ? null : seed,
      model: image.model,
      reference_ids: referenceIds,
      status: 'draft',
      storage_path: path,
      attribution: `Generated | ${image.model} | seed=${image.seedDropped ? 'not-supported' : seed} | ${date}`,
    })
    .select(REVISION_COLUMNS)
    .single();
  if (insErr) throw revisionTableError(insErr);

  const revision = toRevision(inserted as unknown as Record<string, unknown>);

  const warnings: string[] = [];
  if (image.aspectRatioDropped) {
    warnings.push(
      'The provider rejected the 16:9 request, so this image may be square. A non-16:9 scene is ' +
        'cropped silently by background-size: cover — check nothing important is missing before approving.',
    );
  }
  if (image.seedDropped) {
    warnings.push('This model ignored the seed, so this exact image cannot be reproduced or nudged.');
  }
  if (!references.length) {
    warnings.push(
      'Generated with no references. Nothing is approved yet, so there is no style lock — expect ' +
        `the first few attempts to drift. Approve ${ANCHOR_KEY} first and the rest inherit from it.`,
    );
  }
  if (image.text) warnings.push(`The model also said: ${image.text.slice(0, 300)}`);

  const mirrored = await mirrorForPrototype(scene.key, sniffed.ext, image.bytes);
  if (mirrored) warnings.push(mirrored);

  return {
    revision,
    warnings,
    referencesUsed: references.length,
    remainingToday: Math.max(0, DAILY_IMAGE_LIMIT - (used + 1)),
  };
}

// ---------------------------------------------------------------- review

/**
 * Approve a revision. The ONLY place `scenes.storage_path` is written.
 *
 * Three writes, in this order, and the order is the point: supersede the old
 * approval, promote this one, then point the live scene row at it. If the last
 * write fails, the live scene keeps its previous image — a stale-but-working
 * scene rather than a scene pointing at nothing.
 */
export async function approveRevision(id: string, altText: string) {
  const db = createAdminClient();
  const revision = await getRevision(id);
  if (!revision) throw new Error(`No revision ${id}.`);
  if (!revision.sceneId) throw new Error('That revision is not a scene revision.');
  if (!revision.storagePath) throw new Error('That revision has no stored image to approve.');

  // Any revision with a stored image can be promoted, not just the newest draft.
  // That is what makes "revision 2 was better" a click rather than a
  // regeneration — and R4.2 already says full history exists precisely because
  // revision 3 is sometimes worse than revision 2.
  //
  // Alt text carries forward when this revision already has some, so promoting
  // an old image does not mean retyping it. M7 R5.3 still blocks approval when
  // there is none anywhere: a scene with no alt text is silent to a screen
  // reader, and nothing downstream adds it later.
  const alt = altText.trim() || (revision.altText ?? '').trim();
  if (alt.length < 15) {
    throw new Error(
      'Alt text is required before approval (M7 R5.3), and one word is not alt text. Describe what ' +
        'is depicted — the room and its contents — not what it means. The narration carries meaning.',
    );
  }

  // A rejected image must not propagate through the reference set (R4.3), so
  // the previous approval leaves it at the same moment this one enters.
  const { error: supErr } = await db
    .from('asset_revisions')
    .update({ status: 'superseded', in_reference_set: false })
    .eq('scene_id', revision.sceneId)
    .eq('status', 'approved')
    .neq('id', id);
  if (supErr) throw supErr;

  // `rejected` is not a dead end either — a promoted revision is un-rejected,
  // because the reviewer changing their mind is the normal case this exists for.
  const { error: apprErr } = await db
    .from('asset_revisions')
    .update({ status: 'approved', in_reference_set: true, alt_text: alt })
    .eq('id', id);
  if (apprErr) throw apprErr;

  const { error: sceneErr } = await db
    .from('scenes')
    .update({ storage_path: revision.storagePath, attribution: revision.attribution })
    .eq('id', revision.sceneId);
  if (sceneErr) throw sceneErr;
}

/**
 * Reject, with the reviewer's plain-language note.
 *
 * The note is stored on the revision it rejects, because R4.1's loop reads it as
 * "the feedback that produced the NEXT revision" — it is the input to the next
 * attempt, not an epitaph for this one. Nothing is deleted: revision 3 is
 * sometimes worse than revision 2.
 */
export async function rejectRevision(id: string, feedback: string) {
  const note = feedback.trim();
  if (note.length < 3) throw new Error('Say what is wrong with it — that note is the input to the next attempt.');

  const db = createAdminClient();
  const revision = await getRevision(id);
  if (!revision) throw new Error(`No revision ${id}.`);

  const { error } = await db
    .from('asset_revisions')
    .update({ status: 'rejected', in_reference_set: false, feedback: note })
    .eq('id', id);
  if (error) throw error;

  // If the live scene was pointing at this image, stop showing it. The frame
  // degrades to the design system's gradient, which M7 R5.4 already requires
  // and the renderer already does.
  if (revision.sceneId && revision.storagePath) {
    const { data: scene } = await db
      .from('scenes')
      .select('storage_path')
      .eq('id', revision.sceneId)
      .maybeSingle();
    if (scene?.storage_path === revision.storagePath) {
      const { error: clearErr } = await db
        .from('scenes')
        .update({ storage_path: null, attribution: null })
        .eq('id', revision.sceneId);
      if (clearErr) throw clearErr;
    }
  }
}

// ---------------------------------------------------------------- bytes

/**
 * Magic-byte sniff (M8 R5.2). The declared content type is a claim; the first
 * twelve bytes are evidence.
 *
 * NOT DONE, and worth being explicit about: R5.2 also asks for a server-side
 * re-encode. There is no image library in this project — deliberately, the PNG
 * tools in tools/ are pure stdlib — so nothing here can re-encode. The exposure
 * that step covers is a crafted file smuggled in by a user upload, and this
 * pipeline has no user upload: the bytes come from one pinned provider endpoint,
 * are sniffed, are stored with an explicit content type, and SVG (the format
 * that actually executes) is not in the allowlist. Revisit if a
 * bring-your-own-image path is ever added to the CMS.
 */
export function sniffImage(bytes: Buffer): { mimeType: string; ext: string } | null {
  if (bytes.length < 12) return null;
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mimeType: 'image/png', ext: 'png' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { mimeType: 'image/webp', ext: 'webp' };
  }
  return null;
}

/**
 * Dev-only: drop a copy at `assets/scenes/{key}.{ext}`.
 *
 * That is the exact path `prototype/lesson-renderer.html` probes, and it is the
 * whole experiment behind STATE.md's open question 1 — one generated scene, and
 * walking lesson 1 shows six real frames beside ten gradients in a single pass.
 * Without this the answer needs a manual download every time.
 *
 * Never runs in production: a deployed server has no repo to write into, and a
 * web request should not be writing to a source tree. Failure is reported, not
 * thrown — the image is already safely in Storage by this point.
 */
async function mirrorForPrototype(key: string, ext: string, bytes: Buffer): Promise<string | null> {
  if (process.env.NODE_ENV === 'production') return null;
  try {
    const { mkdir, writeFile, rm } = await import('node:fs/promises');
    const { join, resolve } = await import('node:path');
    // cwd is web/ under `next dev`; the assets tree is its sibling.
    const dir = resolve(process.cwd(), '..', 'assets', 'scenes');
    await mkdir(dir, { recursive: true });

    // Drop the same key under other extensions. The renderer probes webp, jpg,
    // jpeg then png and stops at the first hit, so a leftover file in an earlier
    // slot would keep winning — the local twin of the stale-signed-URL trap.
    for (const other of ['webp', 'jpg', 'jpeg', 'png'].filter((e) => e !== ext)) {
      await rm(join(dir, `${key}.${other}`), { force: true });
    }
    await writeFile(join(dir, `${key}.${ext}`), bytes);
    return null;
  } catch (e) {
    return `Stored in Supabase, but could not write the local copy to assets/scenes/: ${
      e instanceof Error ? e.message : String(e)
    }`;
  }
}

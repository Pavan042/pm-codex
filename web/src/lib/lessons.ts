/**
 * The learner read path. No model runs here — ARCHITECTURE.md's second flow.
 *
 * Note what is absent: any `status = 'published'` filter. The RLS policy on
 * lesson_frames already enforces it via an EXISTS check against the parent
 * lesson, so a draft returns zero rows to an ordinary session. Filtering here
 * as well would hide whether the policy actually works — and the policy is the
 * real boundary, since Supabase is queried straight from the client.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { assertFrameKind, type CastOnFrame, type Frame, type Lesson } from '@/lib/types';

const BUCKET = 'assets';
const SIGNED_URL_TTL = 3600; // M8 R5.5 caps signed URLs at one hour

type DbFrame = {
  ordinal: number;
  kind: string;
  narration: string | null;
  bubbles: unknown;
  payload: unknown;
  meter: number | null;
  scenes: { key: string; storage_path: string | null } | null;
  frame_cast: {
    mood: string;
    position: string;
    cast_members: { key: string; storage_path?: string | null } | null;
  }[];
};

/**
 * One select, used by both readers.
 *
 * The learner path and the CMS review path must render the SAME lesson — a
 * preview that reads different columns is a preview that can disagree with what
 * ships, which is the one thing a review surface must never do.
 */
const FRAME_SELECT = `
  ordinal, kind, narration, bubbles, payload, meter,
  scenes ( key, storage_path ),
  frame_cast ( mood, position, cast_members ( key ) )
`;

function toFrames(rows: unknown[]): Frame[] {
  return (rows ?? []).map((r) => {
    const row = r as DbFrame;
    return {
      ordinal: row.ordinal,
      kind: assertFrameKind(row.kind),
      scene: row.scenes?.key,
      narration: row.narration ?? undefined,
      meter: row.meter ?? undefined,
      bubbles: (row.bubbles as Frame['bubbles']) ?? [],
      payload: (row.payload as Frame['payload']) ?? {},
      cast: (row.frame_cast ?? []).map((c) => ({
        member: c.cast_members?.key ?? '',
        mood: c.mood as CastOnFrame['mood'],
        position: c.position as CastOnFrame['position'],
      })),
    };
  });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- the two clients are
   generically different types; this module only ever calls .from().select(). */
async function readLesson(db: SupabaseClient<any, any, any>, id: number): Promise<Lesson | null> {
  const { data: lesson, error: lErr } = await db
    .from('lessons')
    .select('id, number, title, arc_type, premise_situation')
    .eq('id', id)
    .maybeSingle();

  if (lErr) throw lErr;
  if (!lesson) return null;   // absent, or not published — RLS makes these identical

  const { data: rows, error: fErr } = await db
    .from('lesson_frames')
    .select(FRAME_SELECT)
    .eq('lesson_id', id)
    .order('ordinal');

  if (fErr) throw fErr;

  return {
    id: lesson.id,
    number: lesson.number,
    title: lesson.title,
    arcType: lesson.arc_type,
    premiseSituation: lesson.premise_situation,
    frames: toFrames(rows ?? []),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function getLesson(id: number): Promise<Lesson | null> {
  return readLesson(await createSupabaseServerClient(), id);
}

/**
 * The same lesson, read under the secret key.
 *
 * For the CMS preview only. It bypasses RLS deliberately, which is the entire
 * point: a reviewer has to see a `draft` lesson, and RLS correctly hides one
 * from every ordinary session. Never reachable from a learner route.
 */
export async function getLessonForReview(id: number): Promise<Lesson | null> {
  const { createAdminClient } = await import('@/lib/supabase/admin');
  return readLesson(createAdminClient(), id);
}

/**
 * Every asset one lesson needs, signed, as two lookup maps.
 *
 * Cutout paths live on `cast_poses`, keyed by character AND mood — not on
 * `cast_members` — because a cutout is one character in one mood. The frame only
 * stores the pair, so the paths are resolved here rather than joined per frame:
 * sixteen frames referencing four characters would otherwise sign the same
 * handful of files dozens of times per page view.
 */
export async function getLessonAssets(
  lesson: Lesson,
  opts: { admin?: boolean } = {},
): Promise<{ scenes: Record<string, string>; cast: Record<string, string> }> {
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const db = opts.admin ? createAdminClient() : await createSupabaseServerClient();

  // Which scenes and which character/mood pairs does this lesson actually use?
  const sceneKeys = [...new Set(lesson.frames.map((f) => f.scene).filter((k): k is string => Boolean(k)))];
  const pairs = [
    ...new Set(lesson.frames.flatMap((f) => (f.cast ?? []).map((c) => `${c.member}/${c.mood}`))),
  ];

  const [{ data: scenes }, { data: poses }] = await Promise.all([
    sceneKeys.length
      ? db.from('scenes').select('key, storage_path').in('key', sceneKeys)
      : Promise.resolve({ data: [] as { key: string; storage_path: string | null }[] }),
    db.from('cast_poses').select('mood, storage_path, cast_members ( key )'),
  ]);

  const scenePath = new Map<string, string>();
  for (const s of scenes ?? []) {
    if (s.storage_path) scenePath.set(s.key as string, s.storage_path as string);
  }

  const castPath = new Map<string, string>();
  for (const p of poses ?? []) {
    const key = (p.cast_members as unknown as { key?: string } | null)?.key;
    if (!key || !p.storage_path) continue;
    const id = `${key}/${p.mood}`;
    if (pairs.includes(id)) castPath.set(id, p.storage_path as string);
  }

  const signed = await signLessonAssets([...scenePath.values(), ...castPath.values()], opts);

  const remap = (m: Map<string, string>) =>
    Object.fromEntries(
      [...m.entries()]
        .map(([k, path]) => [k, signed[path]] as const)
        .filter((e): e is [string, string] => Boolean(e[1])),
    );

  return { scenes: remap(scenePath), cast: remap(castPath) };
}

/**
 * Resolve one batch of signed URLs for every distinct asset a lesson needs.
 *
 * Batched deliberately: sixteen frames referencing four scenes and four cast
 * members would otherwise sign the same handful of paths dozens of times, once
 * per frame, on every page view.
 */
export async function signLessonAssets(paths: string[], opts: { admin?: boolean } = {}) {
  if (paths.length === 0) return {};
  const { createAdminClient } = await import('@/lib/supabase/admin');
  // Storage is a separate authorization system from table RLS (M8 R5.5), and the
  // CMS preview needs to sign artwork for a lesson no learner may read yet.
  const db = opts.admin ? createAdminClient() : await createSupabaseServerClient();
  const unique = [...new Set(paths)];
  const { data, error } = await db.storage
    .from(BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((d) => [d.path, d.signedUrl]),
  ) as Record<string, string>;
}

export type LessonLink = { id: number; number: number | null; title: string };

/**
 * What a learner reads next, and what they just came from.
 *
 * Ordered by `lessons.number`, which is the curriculum's own sequence rather
 * than insertion order. Read through the caller's client so RLS still decides
 * what is visible — an unpublished lesson must not be advertised as "next" on the
 * end of a published one.
 */
export async function getLessonNeighbours(
  lesson: Lesson,
  opts: { admin?: boolean } = {},
): Promise<{ prev: LessonLink | null; next: LessonLink | null }> {
  const { createAdminClient } = await import('@/lib/supabase/admin');
  const db = opts.admin ? createAdminClient() : await createSupabaseServerClient();

  const { data, error } = await db
    .from('lessons')
    .select('id, number, title')
    .not('number', 'is', null)
    .order('number');
  if (error) throw error;

  const rows = (data ?? []) as LessonLink[];
  const at = rows.findIndex((r) => r.id === lesson.id);
  if (at === -1) return { prev: null, next: null };
  return { prev: rows[at - 1] ?? null, next: rows[at + 1] ?? null };
}

/** Every lesson a learner may read, for the homepage. */
export async function listPublicLessons() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from('lessons')
    .select(`
      id, number, title, arc_type, premise_situation, published_at,
      lesson_frames ( count ),
      modules ( title, volumes ( title, number ) )
    `)
    .order('number', { ascending: true, nullsFirst: false });

  // A learner-facing list must never hard-fail the page. RLS returning nothing
  // and the table being unreachable look identical from here, and neither is
  // worth a 500 on the homepage.
  if (error) return [];

  return (data ?? []).map((r) => {
    const mod = r.modules as unknown as { title: string; volumes: { title: string; number: number } | null } | null;
    return {
      id: r.id as number,
      number: (r.number as number) ?? null,
      title: r.title as string,
      arcType: (r.arc_type as string) ?? null,
      premise: (r.premise_situation as string) ?? null,
      publishedAt: (r.published_at as string) ?? null,
      frameCount: (r.lesson_frames as unknown as { count: number }[])?.[0]?.count ?? 0,
      moduleTitle: mod?.title ?? null,
      volumeTitle: mod?.volumes?.title ?? null,
      volumeNumber: mod?.volumes?.number ?? null,
    };
  });
}

/** Health probe for the setup page — cheap counts, no rows returned. */
export async function getCounts() {
  const db = await createSupabaseServerClient();
  const tables = ['volumes', 'modules', 'lessons', 'scenes', 'cast_members', 'cast_poses'];
  const out: Record<string, number | string> = {};
  await Promise.all(
    tables.map(async (t) => {
      const { count, error } = await db.from(t).select('*', { count: 'exact', head: true });
      out[t] = error ? `error: ${error.message}` : (count ?? 0);
    }),
  );
  return out;
}

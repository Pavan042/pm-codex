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
  // The module/volume embed is here rather than in a second query because the
  // Codex player needs a lesson's topic and volume on every frame (the header
  // and the opening eyebrow both set them), and a second round trip per page
  // view to fetch two strings is not worth the isolation.
  const { data: lesson, error: lErr } = await db
    .from('lessons')
    .select(`
      id, number, title, arc_type, premise_situation, difficulty,
      modules ( number, title, volumes ( number, title ) )
    `)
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

  const mod = lesson.modules as unknown as
    { number: number; title: string; volumes: { number: number; title: string } | null } | null;

  return {
    id: lesson.id,
    number: lesson.number,
    title: lesson.title,
    arcType: lesson.arc_type,
    premiseSituation: lesson.premise_situation,
    difficulty: lesson.difficulty ?? null,
    // A module title IS the Codex topic — "Seeing Reality", "Identity" and the
    // rest are module names in this curriculum and topic names in the design.
    topic: mod?.title ?? null,
    volumeNumber: mod?.volumes?.number ?? null,
    volumeTitle: mod?.volumes?.title ?? null,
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
 * Every asset one lesson needs, as two lookup maps of URL.
 *
 * Cutout paths live on `cast_poses`, keyed by character AND mood — not on
 * `cast_members` — because a cutout is one character in one mood. The frame only
 * stores the pair, so the paths are resolved here rather than joined per frame:
 * sixteen frames referencing four characters would otherwise resolve the same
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

  const signed = resolveLessonAssets([...scenePath.values(), ...castPath.values()]);

  const remap = (m: Map<string, string>) =>
    Object.fromEntries(
      [...m.entries()]
        .map(([k, path]) => [k, signed[path]] as const)
        .filter((e): e is [string, string] => Boolean(e[1])),
    );

  return { scenes: remap(scenePath), cast: remap(castPath) };
}

/**
 * Resolve a storage path to the URL a learner's browser should ask for.
 *
 * This used to mint a signed URL per asset per render. It no longer does, and
 * the reason is caching: a signed URL carries a token that changes every time
 * the page regenerates, so the same unchanged PNG arrived under a new URL — a
 * new cache key — and was re-downloaded in full. It also made the art
 * impossible to run through Vercel's image optimiser, which keys its cache on
 * the URL and would have cached an entry outliving the token inside it.
 *
 * The proxy route at `/api/art` serves the same private-bucket bytes under a
 * URL that is a pure function of the path, which M8 R5.5 permits explicitly
 * ("...or an authenticated proxy route"). The bucket stays private. Nothing is
 * reachable through the proxy that this database has not recorded as approved
 * artwork — see the route for the two gates.
 *
 * Kept as a batch function taking `paths[]` so callers are unchanged, and
 * because it is still the one place that knows how a path becomes a URL.
 */
export function resolveLessonAssets(paths: string[]): Record<string, string> {
  return Object.fromEntries([...new Set(paths)].map((p) => [p, artUrl(p)]));
}

/**
 * One storage path, as a URL.
 *
 * Segments are encoded individually so a `/` in a path stays a separator and
 * anything else stays inside its segment. Paths carry no user-controlled
 * component (M7 R1.4), so this is belt-and-braces rather than the boundary —
 * the boundary is the allowlist in the route.
 */
export function artUrl(path: string): string {
  return `/api/art/${path.split('/').map(encodeURIComponent).join('/')}`;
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

export type PublicLesson = {
  id: number;
  number: number | null;
  title: string;
  arcType: string | null;
  premise: string | null;
  publishedAt: string | null;
  frameCount: number;
  moduleTitle: string | null;
  moduleNumber: number | null;
  volumeTitle: string | null;
  volumeNumber: number | null;
  /** `L100`..`L700`, or a range. The catalogue's depth filter. */
  difficulty: string | null;
  /** Concept slugs. Not shown; they are search terms. */
  concepts: string[];
  /** Opening scene's key, for the card's fallback gradient. Always present. */
  coverSceneKey: string | null;
  /** Signed URL of the opening scene's approved image, if one has been drawn. */
  coverUrl: string | null;
};

/**
 * Every lesson a learner may read — the homepage and the catalogue both read this.
 *
 * No `status`/`visibility` filter here either, for the same reason as
 * `readLesson`: the anon policy from migration 002 already restricts this to
 * published + public, and duplicating the predicate in TypeScript would hide
 * whether the policy works. The one thing this DOES do that the reader does not
 * is refuse to throw — see below.
 */
export async function listPublicLessons(): Promise<PublicLesson[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from('lessons')
    .select(`
      id, number, title, arc_type, difficulty, concepts, premise_situation, published_at,
      lesson_frames ( count ),
      modules ( number, title, volumes ( title, number ) )
    `)
    .order('number', { ascending: true, nullsFirst: false });

  // A learner-facing list must never hard-fail the page. RLS returning nothing
  // and the table being unreachable look identical from here, and neither is
  // worth a 500 on the homepage.
  if (error) return [];

  const rows = (data ?? []).map((r) => {
    const mod = r.modules as unknown as
      { number: number; title: string; volumes: { title: string; number: number } | null } | null;
    return {
      id: r.id as number,
      number: (r.number as number) ?? null,
      title: r.title as string,
      arcType: (r.arc_type as string) ?? null,
      premise: (r.premise_situation as string) ?? null,
      publishedAt: (r.published_at as string) ?? null,
      frameCount: (r.lesson_frames as unknown as { count: number }[])?.[0]?.count ?? 0,
      moduleTitle: mod?.title ?? null,
      moduleNumber: mod?.number ?? null,
      volumeTitle: mod?.volumes?.title ?? null,
      volumeNumber: mod?.volumes?.number ?? null,
      difficulty: (r.difficulty as string) ?? null,
      concepts: Array.isArray(r.concepts) ? (r.concepts as string[]) : [],
      coverSceneKey: null as string | null,
      coverUrl: null as string | null,
    };
  });

  const covers = await readCovers(db, rows.map((r) => r.id));
  for (const r of rows) {
    const c = covers.get(r.id);
    r.coverSceneKey = c?.key ?? null;
    r.coverUrl = c?.url ?? null;
  }
  return rows;
}

/**
 * The opening frame's scene for each lesson, as card art.
 *
 * A separate query rather than an embed: PostgREST cannot both aggregate
 * (`lesson_frames(count)`) and take the first row of the same relation in one
 * select, and asking for every frame of every lesson to use one of them would
 * pull the whole curriculum's text to draw thumbnails.
 *
 * Card art is decoration, so nothing here may fail the page — an unreadable
 * cover falls through to the scene gradient, which is a first-class rendering
 * path (M7 R5.4), not an error state.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- as readLesson above. */
async function readCovers(
  db: SupabaseClient<any, any, any>,
  lessonIds: number[],
): Promise<Map<number, { key: string; url: string | null }>> {
  const out = new Map<number, { key: string; url: string | null }>();
  if (lessonIds.length === 0) return out;

  const { data, error } = await db
    .from('lesson_frames')
    .select('lesson_id, ordinal, scenes ( key, storage_path )')
    .in('lesson_id', lessonIds)
    .order('ordinal');
  if (error) return out;

  const paths = new Map<number, string>();
  for (const row of data ?? []) {
    const id = row.lesson_id as number;
    if (out.has(id)) continue;              // ordered by ordinal, so the first wins
    const scene = row.scenes as unknown as { key: string; storage_path: string | null } | null;
    if (!scene) continue;
    out.set(id, { key: scene.key, url: null });
    if (scene.storage_path) paths.set(id, scene.storage_path);
  }

  if (paths.size === 0) return out;
  const signed = resolveLessonAssets([...paths.values()]);
  for (const [id, path] of paths) {
    const entry = out.get(id);
    if (entry) entry.url = signed[path] ?? null;
  }
  return out;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export type VolumeRow = { number: number; title: string; outcome: string | null };

/**
 * The nine volumes, for the homepage's curriculum map.
 *
 * Anon-readable since migration 002 — the volume list is a table of contents,
 * not learner data. Unlike the catalogue's filter rail this shows ALL nine even
 * where none of their lessons are published yet: on the homepage that is the
 * shape of the thing being built, whereas in a filter rail it would be eight
 * controls that return nothing.
 */
export async function listVolumes(): Promise<VolumeRow[]> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from('volumes')
    .select('number, title, outcome')
    .order('number');
  if (error) return [];
  return (data ?? []).map((v) => ({
    number: v.number as number,
    title: v.title as string,
    outcome: (v.outcome as string) ?? null,
  }));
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

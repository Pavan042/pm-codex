/**
 * The learner read path. No model runs here — ARCHITECTURE.md's second flow.
 *
 * Note what is absent: any `status = 'published'` filter. The RLS policy on
 * lesson_frames already enforces it via an EXISTS check against the parent
 * lesson, so a draft returns zero rows to an ordinary session. Filtering here
 * as well would hide whether the policy actually works — and the policy is the
 * real boundary, since Supabase is queried straight from the client.
 */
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

export async function getLesson(id: number): Promise<Lesson | null> {
  const db = await createSupabaseServerClient();

  const { data: lesson, error: lErr } = await db
    .from('lessons')
    .select('id, number, title, arc_type, premise_situation')
    .eq('id', id)
    .maybeSingle();

  if (lErr) throw lErr;
  if (!lesson) return null;   // absent, or not published — RLS makes these identical

  const { data: rows, error: fErr } = await db
    .from('lesson_frames')
    .select(`
      ordinal, kind, narration, bubbles, payload, meter,
      scenes ( key, storage_path ),
      frame_cast ( mood, position, cast_members ( key ) )
    `)
    .eq('lesson_id', id)
    .order('ordinal');

  if (fErr) throw fErr;

  const frames: Frame[] = (rows ?? []).map((r) => {
    const row = r as unknown as DbFrame;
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

  return {
    id: lesson.id,
    number: lesson.number,
    title: lesson.title,
    arcType: lesson.arc_type,
    premiseSituation: lesson.premise_situation,
    frames,
  };
}

/**
 * Resolve one batch of signed URLs for every distinct asset a lesson needs.
 *
 * Batched deliberately: sixteen frames referencing four scenes and four cast
 * members would otherwise sign the same handful of paths dozens of times, once
 * per frame, on every page view.
 */
export async function signLessonAssets(paths: string[]) {
  if (paths.length === 0) return {};
  const db = await createSupabaseServerClient();
  const unique = [...new Set(paths)];
  const { data, error } = await db.storage
    .from(BUCKET)
    .createSignedUrls(unique, SIGNED_URL_TTL);
  if (error) throw error;
  return Object.fromEntries(
    (data ?? []).map((d) => [d.path, d.signedUrl]),
  ) as Record<string, string>;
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

/**
 * The CMS data layer — M9.
 *
 * Everything here runs under the SECRET key, which bypasses RLS. That is not a
 * shortcut: the CMS's whole job is to see drafts, and every base policy in the
 * schema is `to authenticated` over published rows only, so an anon or learner
 * session returns zero drafts by design. Reading them requires stepping outside
 * RLS, which is exactly why this module is server-only and why `assertCmsOpen()`
 * exists below.
 */
import 'server-only';
import { throwDbError } from '@/lib/db-error';
import { createAdminClient } from '@/lib/supabase/admin';

export const LESSON_STATUSES = ['draft', 'in_review', 'published', 'archived'] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

export const VISIBILITIES = ['members', 'public'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

export type CmsLesson = {
  id: number;
  number: number | null;
  title: string;
  status: LessonStatus;
  visibility: Visibility;
  arcType: string | null;
  premiseSituation: string | null;
  publishedAt: string | null;
  createdAt: string;
  frameCount: number;
  moduleTitle: string | null;
  volumeTitle: string | null;
  volumeNumber: number | null;
};

/**
 * THE GATE, and it is a thin one.
 *
 * There is no auth in this app yet (M3), so nothing distinguishes an admin from
 * a passer-by. Until that lands, the only honest control is to refuse to serve
 * the CMS from a production build unless someone has deliberately switched it
 * on. Locally it is always open, which is where the work happens.
 *
 * This is a stopgap and should be deleted the moment M3 lands and the real check
 * becomes `users.role = 'admin'`. Leaving it in place afterwards would be worse
 * than useless — it would look like authorization while checking nothing about
 * who is asking.
 */
export function isCmsOpen(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.CMS_ENABLED === 'true';
}

export function assertCmsOpen() {
  if (!isCmsOpen()) {
    throw new Error(
      'The CMS is disabled in production builds. It has no authentication yet, so it ' +
        'must not be reachable on a deployed site. Set CMS_ENABLED=true only once ' +
        'M3 auth and an admin role check are in place.',
    );
  }
}

type LessonRow = {
  id: number;
  number: number | null;
  title: string;
  status: string;
  visibility: string;
  arc_type: string | null;
  premise_situation: string | null;
  published_at: string | null;
  created_at: string;
  lesson_frames: { count: number }[];
  modules: { title: string; volumes: { title: string; number: number } | null } | null;
};

function toCmsLesson(r: LessonRow): CmsLesson {
  return {
    id: r.id,
    number: r.number,
    title: r.title,
    status: r.status as LessonStatus,
    visibility: r.visibility as Visibility,
    arcType: r.arc_type,
    premiseSituation: r.premise_situation,
    publishedAt: r.published_at,
    createdAt: r.created_at,
    frameCount: r.lesson_frames?.[0]?.count ?? 0,
    moduleTitle: r.modules?.title ?? null,
    volumeTitle: r.modules?.volumes?.title ?? null,
    volumeNumber: r.modules?.volumes?.number ?? null,
  };
}

const SELECT = `
  id, number, title, status, visibility, arc_type, premise_situation,
  published_at, created_at,
  lesson_frames ( count ),
  modules ( title, volumes ( title, number ) )
`;

export async function listLessons(): Promise<CmsLesson[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from('lessons')
    .select(SELECT)
    .order('number', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) throwDbError(error, 'read the lesson list');
  return (data ?? []).map((r) => toCmsLesson(r as unknown as LessonRow));
}

export async function getCmsLesson(id: number): Promise<CmsLesson | null> {
  const db = createAdminClient();
  const { data, error } = await db.from('lessons').select(SELECT).eq('id', id).maybeSingle();
  if (error) throwDbError(error, `read lesson ${id}`);
  return data ? toCmsLesson(data as unknown as LessonRow) : null;
}

/** Frames as authored, for the review surface. Admin client — drafts included. */
export async function getCmsFrames(lessonId: number) {
  const db = createAdminClient();
  const { data, error } = await db
    .from('lesson_frames')
    .select(`
      ordinal, kind, narration, bubbles, payload, meter,
      scenes ( key ),
      frame_cast ( mood, position, cast_members ( key ) )
    `)
    .eq('lesson_id', lessonId)
    .order('ordinal');
  if (error) throwDbError(error, `read the frames of lesson ${lessonId}`);
  return data ?? [];
}

/**
 * Which status moves are legal.
 *
 * Encoded as data rather than as `if` statements in a handler, so the UI can
 * render exactly the buttons that will work instead of offering moves the
 * server then rejects.
 *
 * `archived` is reachable from anywhere and goes back to `draft`, because
 * un-archiving something is a normal thing to want and a one-way door here
 * would only get worked around with SQL.
 */
export const STATUS_TRANSITIONS: Record<LessonStatus, LessonStatus[]> = {
  draft: ['in_review', 'archived'],
  in_review: ['published', 'draft', 'archived'],
  published: ['draft', 'archived'],
  archived: ['draft'],
};

export async function setLessonStatus(id: number, next: LessonStatus) {
  const db = createAdminClient();

  const { data: current, error: readErr } = await db
    .from('lessons')
    .select('status, published_at')
    .eq('id', id)
    .maybeSingle();
  if (readErr) throwDbError(readErr, `read lesson ${id} before changing its status`);
  if (!current) throw new Error(`Lesson ${id} not found`);

  const from = current.status as LessonStatus;
  if (from !== next && !STATUS_TRANSITIONS[from].includes(next)) {
    throw new Error(`Cannot move a lesson from ${from} to ${next}.`);
  }

  // A lesson cannot be published with nothing to read. Cheap to check, and the
  // failure it prevents — a published lesson that renders as a blank stage — is
  // one a learner would hit before anyone else did.
  if (next === 'published') {
    const { count, error } = await db
      .from('lesson_frames')
      .select('*', { count: 'exact', head: true })
      .eq('lesson_id', id);
    if (error) throwDbError(error, `count the frames of lesson ${id}`);
    if (!count) throw new Error('Refusing to publish a lesson with no frames.');
  }

  const patch: Record<string, unknown> = { status: next };
  // Stamp the first publish and never overwrite it. published_at is "when did
  // this go live", not "when was it last touched" — unpublishing and
  // republishing must not rewrite history.
  if (next === 'published' && !current.published_at) patch.published_at = new Date().toISOString();

  const { error } = await db.from('lessons').update(patch).eq('id', id);
  if (error) throwDbError(error, `set lesson ${id} to ${next}`);
}

export async function setLessonVisibility(id: number, next: Visibility) {
  const db = createAdminClient();
  const { error } = await db.from('lessons').update({ visibility: next }).eq('id', id);
  if (error) throwDbError(error, `set lesson ${id} visibility to ${next}`);
}

/**
 * Asset health — M7 R5.4's "logged for the CMS asset-health view".
 *
 * Answers the question that matters and is otherwise invisible: is the artwork
 * actually reachable? Three states, and they have three different fixes:
 *
 *   no path      the row was never wired to Storage. Run the seed that records
 *                paths (db/06-record-cast-paths.sql for the cast).
 *   path, no file the row points at something not in the bucket. The upload did
 *                not happen, or happened under a different name.
 *   signed       fine.
 *
 * The distinction is the whole value. A frame with a missing cutout renders
 * without the figure and never errors (R5.4), so both broken states are SILENT —
 * the reader looks like a design choice rather than a wiring fault.
 */
export async function getAssetHealth() {
  const db = createAdminClient();

  const [{ data: poses, error: pErr }, { data: scenes, error: sErr }] = await Promise.all([
    db.from('cast_poses').select('mood, storage_path, cast_members ( key )'),
    db.from('scenes').select('key, storage_path'),
  ]);
  if (pErr) throwDbError(pErr, 'read cast pose artwork paths');
  if (sErr) throwDbError(sErr, 'read scene artwork paths');

  const posePaths = (poses ?? []).filter((p) => p.storage_path).map((p) => p.storage_path as string);
  const scenePaths = (scenes ?? []).filter((s) => s.storage_path).map((s) => s.storage_path as string);
  const all = [...posePaths, ...scenePaths];

  // Signing is the existence check: createSignedUrls reports per-path failure for
  // an object that is not there, which is the only way to tell a recorded path
  // from a real file without downloading it.
  const reachable = new Set<string>();
  if (all.length) {
    const { data } = await db.storage.from('assets').createSignedUrls(all, 60);
    for (const d of data ?? []) if (d.signedUrl && d.path) reachable.add(d.path);
  }

  const count = (paths: string[]) => paths.filter((p) => reachable.has(p)).length;

  return {
    cast: {
      total: (poses ?? []).length,
      withPath: posePaths.length,
      reachable: count(posePaths),
      missingFiles: posePaths.filter((p) => !reachable.has(p)).slice(0, 5),
    },
    scenes: {
      total: (scenes ?? []).length,
      withPath: scenePaths.length,
      reachable: count(scenePaths),
      missingFiles: scenePaths.filter((p) => !reachable.has(p)).slice(0, 5),
    },
  };
}

/** Counts for the overview header. One row per status, plus the public split. */
export function summarise(lessons: CmsLesson[]) {
  const byStatus = Object.fromEntries(
    LESSON_STATUSES.map((s) => [s, lessons.filter((l) => l.status === s).length]),
  ) as Record<LessonStatus, number>;

  return {
    total: lessons.length,
    byStatus,
    // Only a published lesson is visible to anyone, so the public count is the
    // intersection — not every row marked `public`. Reporting the raw count
    // would overstate what is actually exposed.
    livePublic: lessons.filter((l) => l.status === 'published' && l.visibility === 'public').length,
    liveMembers: lessons.filter((l) => l.status === 'published' && l.visibility === 'members').length,
    noFrames: lessons.filter((l) => l.frameCount === 0).length,
  };
}

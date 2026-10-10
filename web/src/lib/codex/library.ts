/**
 * The homepage's data. Direction 3a needs three things the catalogue query does
 * not already return, so they are fetched here rather than by loading 27 full
 * lesson documents to draw 27 cards.
 *
 *   the lesson's hook      — the spoiler-free standfirst on the title frame
 *                            (v5). Before v5 the card borrowed the decision's
 *                            question, which names the story's turn and so
 *                            answered the call before the lesson was opened.
 *                            The question stays the fallback.  One query over
 *                            title and quiz frames only.
 *   the emotional swing    — how far the authored per-frame meter travels, low
 *                            to high. One query returning three small columns.
 *   shape / depth / topic  — already in the catalogue row; translated here.
 *
 * Both extra queries are indexed lookups over `lesson_frames` and run in
 * parallel with the catalogue read. Neither may fail the page: a homepage that
 * 500s because a card is missing its subtitle is a worse outcome than a card
 * without a subtitle.
 */
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { listPublicLessons, listVolumes, type ReadOpts, type VolumeRow } from '@/lib/lessons';
import { DECISION_BONUS } from './judgment';
import { depthFromDifficulty, lessonMinutes, shapeFromArc } from './taxonomy';
import type { Depth, Shape } from './types';

export type ShelfLesson = {
  id: number;
  /**
   * Position in the whole library, 1-based — NOT `lessons.number`.
   *
   * `lessons.number` is a lesson's position within its module and restarts at 1
   * for each one, so twelve modules produce twelve lessons numbered 01. The
   * shelf badge is an identifier the reader uses to tell cards apart, so it
   * counts across the library instead.
   */
  displayNumber: number;
  /** Position within the module. Kept because the frame eyebrow still uses it. */
  number: number | null;
  title: string;
  topic: string;
  shape: Shape | null;
  depth: Depth | null;
  question: string | null;
  minutes: number;
  frameCount: number;
  volumeNumber: number | null;
  coverUrl: string | null;
  coverSceneKey: string | null;
  /**
   * How far the meter travels in this lesson: its authored high minus its low.
   *
   * A better card figure than "what you can earn", which is the same +8 on every
   * lesson. The swing varies with how badly the story goes wrong before it comes
   * right, which is exactly what a reader choosing between lessons wants to know.
   */
  swing: number;
};

export const CALL_WORTH = DECISION_BONUS;

export type LibraryIndex = {
  lessons: ShelfLesson[];
  volumes: (VolumeRow & { published: number })[];
  shapes: { name: Shape; count: number }[];
  totalLessons: number;
};

/**
 * A lesson's emotional swing, from its authored per-frame meter.
 *
 * The meter is hand-written per frame and is what drives the rail in the player
 * (see lib/codex/judgment.ts). Low to high is the distance the story travels.
 */
function swingFor(meters: (number | null)[]): number {
  let running = 0;
  const values: number[] = [];
  for (const m of meters) {
    if (m != null) running = m;
    values.push(running);
  }
  if (values.length === 0) return 0;
  return Math.max(...values) - Math.min(...values);
}

export async function getLibraryIndex(opts: ReadOpts = {}): Promise<LibraryIndex> {
  /*
   * The caller may supply the client, and the homepage does.
   *
   * Reading cookies is what decides whether a route can be prerendered, and
   * this function is the homepage's only data source — so as long as it reached
   * for the request-scoped client, the homepage was rendered fresh on every
   * visit no matter what `revalidate` said. Measured on production before this
   * changed: 1.8-2.9s to first byte, `Cache-Control: no-store`, every request a
   * cache MISS, against 39ms for an already-prerendered lesson.
   *
   * Everything read here is the public catalogue. See the note on
   * `createSupabaseBuildClient` for why passing an anonymous client is faithful
   * rather than a widening of access.
   */
  const db = opts.client ?? (await createSupabaseServerClient());

  const [rows, volumes, questions, kinds] = await Promise.all([
    listPublicLessons(opts.client),
    listVolumes(opts),
    db.from('lesson_frames').select('lesson_id, kind, payload').in('kind', ['title', 'quiz']),
    db.from('lesson_frames').select('lesson_id, ordinal, meter'),
  ]);

  const questionByLesson = new Map<number, string>();
  const hookByLesson = new Map<number, string>();
  for (const r of questions.data ?? []) {
    const p = r.payload as { question?: string; standfirst?: string } | null;
    const id = r.lesson_id as number;
    if (r.kind === 'title' && p?.standfirst) hookByLesson.set(id, p.standfirst);
    if (r.kind === 'quiz' && p?.question && !questionByLesson.has(id)) questionByLesson.set(id, p.question);
  }

  const metersByLesson = new Map<number, { ordinal: number; meter: number | null }[]>();
  for (const r of kinds.data ?? []) {
    const id = r.lesson_id as number;
    const list = metersByLesson.get(id) ?? [];
    list.push({ ordinal: r.ordinal as number, meter: r.meter as number | null });
    metersByLesson.set(id, list);
  }

  // Curriculum order: volume, then module, then position within the module.
  // The catalogue query can only order by `number`, which collides across
  // modules, so the real sequence is restored here before numbering the shelf.
  const ordered = [...rows].sort(
    (a, b) =>
      (a.volumeNumber ?? 99) - (b.volumeNumber ?? 99) ||
      (a.moduleNumber ?? 99) - (b.moduleNumber ?? 99) ||
      (a.number ?? 99) - (b.number ?? 99) ||
      a.id - b.id,
  );

  const lessons: ShelfLesson[] = ordered.map((r, i) => ({
    id: r.id,
    displayNumber: i + 1,
    number: r.number,
    title: r.title,
    topic: r.moduleTitle ?? 'Value',
    shape: shapeFromArc(r.arcType),
    depth: depthFromDifficulty(r.difficulty),
    question: hookByLesson.get(r.id) ?? questionByLesson.get(r.id) ?? r.premise,
    // No lesson records its reading time; one shared estimate, see taxonomy.
    minutes: lessonMinutes(r.frameCount),
    frameCount: r.frameCount,
    volumeNumber: r.volumeNumber,
    coverUrl: r.coverUrl,
    coverSceneKey: r.coverSceneKey,
    swing: swingFor(
      (metersByLesson.get(r.id) ?? [])
        .sort((a, b) => a.ordinal - b.ordinal)
        .map((m) => m.meter),
    ),
  }));

  const publishedByVolume = new Map<number, number>();
  for (const l of lessons) {
    if (l.volumeNumber == null) continue;
    publishedByVolume.set(l.volumeNumber, (publishedByVolume.get(l.volumeNumber) ?? 0) + 1);
  }

  const shapeCounts = new Map<Shape, number>();
  for (const l of lessons) {
    if (l.shape) shapeCounts.set(l.shape, (shapeCounts.get(l.shape) ?? 0) + 1);
  }

  return {
    lessons,
    volumes: volumes.map((v) => ({ ...v, published: publishedByVolume.get(v.number) ?? 0 })),
    shapes: [...shapeCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    totalLessons: lessons.length,
  };
}

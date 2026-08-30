/**
 * The homepage's data. Direction 3a needs three things the catalogue query does
 * not already return, so they are fetched here rather than by loading 27 full
 * lesson documents to draw 27 cards.
 *
 *   the lesson's question  — the decision frame states the dilemma better than
 *                            anything else in the record, so the shelf card
 *                            borrows it. One query over quiz frames only.
 *   the judgment stake     — the ceiling, which depends only on WHICH frame
 *                            types a lesson has, never on their contents. One
 *                            query returning three small columns.
 *   shape / depth / topic  — already in the catalogue row; translated here.
 *
 * Both extra queries are indexed lookups over `lesson_frames` and run in
 * parallel with the catalogue read. Neither may fail the page: a homepage that
 * 500s because a card is missing its subtitle is a worse outcome than a card
 * without a subtitle.
 */
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { listPublicLessons, listVolumes, type VolumeRow } from '@/lib/lessons';
import { RULES } from './judgment';
import { depthFromDifficulty, shapeFromArc } from './taxonomy';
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
  /** The most judgment this lesson can award. Drives "+23 judgment" on the card. */
  stake: number;
};

export type LibraryIndex = {
  lessons: ShelfLesson[];
  volumes: (VolumeRow & { published: number })[];
  shapes: { name: Shape; count: number }[];
  totalLessons: number;
};

/** Which curriculum frame kind satisfies which Codex frame type, for the stake. */
const KIND_TO_TYPE: Record<string, string> = {
  panel: 'scene', device: 'evidence', quiz: 'decision',
  principle: 'principle', framework: 'framework',
};

/**
 * A lesson's ceiling, from its frame kinds alone.
 *
 * Replays `applyJudgment`'s rules against the kinds present rather than against
 * real frames, so it stays correct when those rules change — the rules are
 * imported, not copied. It is deliberately the ONLY place that reasons about
 * scoring without a lesson document in hand, and it must agree with
 * `judgmentCeiling` for every lesson.
 */
function stakeFor(kinds: { ordinal: number; kind: string }[]): number {
  const frames = [...kinds]
    .sort((a, b) => a.ordinal - b.ordinal)
    .map((k) => ({ ordinal: k.ordinal, type: KIND_TO_TYPE[k.kind] ?? k.kind }));

  const spent = new Set<string>();
  let best = 0;

  for (const frame of frames) {
    for (const rule of RULES) {
      if (rule.once && spent.has(rule.id)) continue;
      // `match` only reads `type`, which is all a kind row gives us.
      if (!rule.match(frame as unknown as Parameters<typeof rule.match>[0])) continue;
      spent.add(rule.id);
      if (rule.value > 0) best += rule.value;
      break;
    }
  }
  return best;
}

export async function getLibraryIndex(): Promise<LibraryIndex> {
  const db = await createSupabaseServerClient();

  const [rows, volumes, questions, kinds] = await Promise.all([
    listPublicLessons(),
    listVolumes(),
    db.from('lesson_frames').select('lesson_id, payload').eq('kind', 'quiz'),
    db.from('lesson_frames').select('lesson_id, ordinal, kind'),
  ]);

  const questionByLesson = new Map<number, string>();
  for (const r of questions.data ?? []) {
    const q = (r.payload as { question?: string } | null)?.question;
    if (q && !questionByLesson.has(r.lesson_id as number)) {
      questionByLesson.set(r.lesson_id as number, q);
    }
  }

  const kindsByLesson = new Map<number, { ordinal: number; kind: string }[]>();
  for (const r of kinds.data ?? []) {
    const id = r.lesson_id as number;
    const list = kindsByLesson.get(id) ?? [];
    list.push({ ordinal: r.ordinal as number, kind: r.kind as string });
    kindsByLesson.set(id, list);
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
    question: questionByLesson.get(r.id) ?? r.premise,
    // No lesson records its reading time, so it is estimated from length at the
    // handoff's own rate — thirteen frames is about seven minutes.
    minutes: Math.max(5, Math.round((r.frameCount / 13) * 7)),
    frameCount: r.frameCount,
    volumeNumber: r.volumeNumber,
    coverUrl: r.coverUrl,
    coverSceneKey: r.coverSceneKey,
    stake: stakeFor(kindsByLesson.get(r.id) ?? []),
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

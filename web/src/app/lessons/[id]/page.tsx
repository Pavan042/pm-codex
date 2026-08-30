import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LessonPlayer } from '@/components/player/player';
import { adaptLesson } from '@/lib/codex/adapt';
import { getLesson, getLessonAssets, getLessonNeighbours } from '@/lib/lessons';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Lesson — The Product Manager\'s Codex' };

/**
 * The learner's player. ARCHITECTURE.md's second flow: NO MODEL RUNS HERE.
 *
 * Read through the publishable key, so RLS decides what is visible — which is
 * the real access boundary, because Supabase is queried directly from clients.
 * A draft lesson and a lesson that does not exist are deliberately
 * indistinguishable from here.
 *
 * Fetch, adapt and score all happen on the server. `LessonPlayer` is the only
 * thing that reaches the browser, and it receives a finished lesson document.
 */
export default async function LessonPage({ params }: Props) {
  const { id } = await params;
  const lessonId = Number(id);
  if (!Number.isFinite(lessonId)) notFound();

  const lesson = await getLesson(lessonId);

  if (!lesson) {
    // Not a 404 page, because the most likely cause right now is not "wrong id"
    // — it is that there is no auth yet (M3) and every base policy is
    // `to authenticated`, so an anonymous session correctly reads zero rows.
    // Saying so is more useful than a dead end.
    return (
      <main className="cx-player">
        <div className="cx-shell" style={{ maxWidth: 640, paddingTop: 96 }}>
          <h1 className="cx-complete-title">Not available</h1>
          <p className="cx-closing">
            This lesson is either unpublished or not visible to you. Row Level Security makes
            those two cases identical on purpose — a draft must not be distinguishable from a
            lesson that does not exist.
          </p>
          <p className="cx-closing">
            Until sign-in lands, use the CMS preview at <code>/cms/lessons/{lessonId}</code>.
          </p>
          <p style={{ marginTop: 24 }}>
            <Link className="cx-outline" href="/lessons">← All lessons</Link>
          </p>
        </div>
      </main>
    );
  }

  const [assets, neighbours] = await Promise.all([
    getLessonAssets(lesson),
    getLessonNeighbours(lesson),
  ]);

  const codex = adaptLesson({
    lesson,
    scenes: assets.scenes,
    cast: assets.cast,
    topic: lesson.topic ?? null,
    volumeNumber: lesson.volumeNumber ?? null,
    volumeTitle: lesson.volumeTitle ?? null,
    difficulty: lesson.difficulty ?? null,
    minutes: null,
    next: neighbours.next ? { id: neighbours.next.id, title: neighbours.next.title } : null,
  });

  return (
    <LessonPlayer
      lesson={codex}
      homeHref="/lessons"
      nextHref={neighbours.next ? `/lessons/${neighbours.next.id}` : null}
    />
  );
}

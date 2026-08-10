import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LessonReader } from '@/components/reader/lesson-reader';
import { getLesson, getLessonAssets, getLessonNeighbours } from '@/lib/lessons';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Lesson — The Product Manager\'s Codex' };

/**
 * The learner's reader. ARCHITECTURE.md's second flow: NO MODEL RUNS HERE.
 *
 * Read through the publishable key, so RLS decides what is visible — which is
 * the real access boundary, because Supabase is queried directly from clients.
 * A draft lesson and a lesson that does not exist are deliberately
 * indistinguishable from here.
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
      <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6 py-16">
        <h1 className="display text-2xl">Not available</h1>
        <p className="text-sm text-dim">
          This lesson is either unpublished or not visible to you. Row Level Security makes those two
          cases identical on purpose — a draft must not be distinguishable from a lesson that does not
          exist.
        </p>
        <p className="text-sm text-dim">
          There is no sign-in yet, and every curriculum policy grants read access to authenticated
          sessions only, so an anonymous visitor sees nothing here. Until auth lands, use the CMS
          preview at <code className="text-ink">/cms/lessons/{lessonId}</code>.
        </p>
        <Link href="/lessons" className="text-sm text-accent hover:underline">
          ← All lessons
        </Link>
      </main>
    );
  }

  const [assets, neighbours] = await Promise.all([
    getLessonAssets(lesson),
    getLessonNeighbours(lesson),
  ]);

  return (
    <main className="min-h-screen bg-stage px-4 py-6">
      <LessonReader
        lesson={lesson}
        scenes={assets.scenes}
        cast={assets.cast}
        next={neighbours.next}
        homeHref="/lessons"
        homeLabel="All lessons"
      />
    </main>
  );
}

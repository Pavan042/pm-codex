import { LessonAudit } from '@/components/cms/lesson-audit';
import { listPublicLessons } from '@/lib/lessons';
import { lessonPath } from '@/lib/seo';

export const metadata = { title: 'Layout audit' };

/**
 * One button that checks every published lesson in the real player, at
 * desktop and phone sizes. See components/cms/lesson-audit.tsx for what it
 * checks. Run it after adding a lesson, a scene, or changing player code.
 */
export default async function AuditPage() {
  const lessons = await listPublicLessons();
  return (
    <main className="mx-auto max-w-4xl px-6 py-10 space-y-6">
      <div className="space-y-2">
        <h1 className="display text-3xl">Layout audit</h1>
        <p className="text-dim max-w-2xl">
          Walks every published lesson end to end in the real player, on a desktop and a phone
          screen, and checks every frame: characters the same size, no speech over a face or
          another bubble, replies in order, nothing off screen, no broken images. Takes a few
          minutes. A clean run is the bar for publishing a lesson.
        </p>
      </div>
      <LessonAudit lessons={lessons.map((l) => ({ path: lessonPath(l), title: l.title }))} />
    </main>
  );
}

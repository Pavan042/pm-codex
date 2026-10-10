import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LessonPlayer } from '@/components/player/player';
import { adaptLesson } from '@/lib/codex/adapt';
import { STATUS_TRANSITIONS, getCmsLesson } from '@/lib/cms';
import { getLessonAssets, getLessonForReview, getLessonNeighbours } from '@/lib/lessons';
import { statusAction, visibilityAction } from '../../actions';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Review' };

/**
 * M9's frame review surface — the link every row on /cms has pointed at.
 *
 * It renders the lesson through the SAME component a learner gets, deliberately.
 * A review surface that shows frames as a list of fields tells you the data is
 * present; it does not tell you the bubbles clear each other's faces, that a
 * figure lands on quiet background, or that a card fits. Those are the failures
 * worth catching, and only the real renderer shows them.
 *
 * Reads under the secret key, because a reviewer's whole job is to see a `draft`
 * that RLS correctly hides from every ordinary session.
 */
export default async function LessonReviewPage({ params }: Props) {
  const { id } = await params;
  const lessonId = Number(id);
  if (!Number.isFinite(lessonId)) notFound();

  const [lesson, meta] = await Promise.all([getLessonForReview(lessonId), getCmsLesson(lessonId)]);
  if (!lesson || !meta) notFound();

  const [assets, neighbours] = await Promise.all([
    getLessonAssets(lesson, { admin: true }),
    getLessonNeighbours(lesson, { admin: true }),
  ]);

  const missingScenes = [
    ...new Set(
      lesson.frames
        .map((f) => f.scene)
        .filter((k): k is string => Boolean(k) && !assets.scenes[k as string]),
    ),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/cms" className="text-xs text-dim transition-colors hover:text-ink">
            ← Lessons
          </Link>
          <h1 className="display mt-2 text-2xl">{meta.title}</h1>
          <p className="mt-1 text-sm text-dim">
            {meta.volumeTitle ? `${meta.volumeTitle} · ` : ''}
            {meta.moduleTitle ?? 'no module'} · {meta.frameCount} frames ·{' '}
            {meta.arcType?.replace('_', ' ') ?? 'no arc'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-edge bg-chrome/60 px-2.5 py-0.5 text-[11px] text-dim">
            {meta.status.replace('_', ' ')}
          </span>
          <span className="rounded-full border border-edge bg-chrome/60 px-2.5 py-0.5 text-[11px] text-dim">
            {meta.visibility}
          </span>
          <Link
            href={`/cms/lessons/${lessonId}/scenes`}
            className="rounded-md border border-edge px-2.5 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
          >
            Scenes →
          </Link>
        </div>
      </div>

      {missingScenes.length > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-dim">
          <strong className="text-ink">
            {missingScenes.length} scene{missingScenes.length === 1 ? '' : 's'} rendering on a gradient:
          </strong>{' '}
          <span className="font-mono text-[12px]">{missingScenes.join(', ')}</span>. That is a working
          state, not a blocker — a frame never breaks for a missing image (M7 R5.4).
        </div>
      )}

      {/* The learner's player, on the learner's paper ground, inside the CMS
          chrome. It MUST be this component and not a review-only variant — the
          whole value of this page is catching what only the real renderer shows.
          The one thing lost against the old preview is the per-frame kind/scene
          note; the missing-scenes banner above covers the case that mattered. */}
      <div className="overflow-hidden rounded-xl border border-edge">
        <LessonPlayer
          lesson={adaptLesson({
            lesson,
            scenes: assets.scenes,
            cast: assets.cast,
            topic: lesson.topic ?? meta.moduleTitle ?? null,
            volumeNumber: lesson.volumeNumber ?? null,
            volumeTitle: lesson.volumeTitle ?? meta.volumeTitle ?? null,
            difficulty: lesson.difficulty ?? null,
            minutes: null,
            next: neighbours.next
              ? { id: neighbours.next.id, title: neighbours.next.title }
              : null,
          })}
          homeHref="/cms"
          nextHref={neighbours.next ? `/cms/lessons/${neighbours.next.id}` : null}
          progressScope="codex-review"
          showAspectToggle
        />
      </div>

      {/* The publish controls sit BELOW the frames on purpose: the review gate in
          ARCHITECTURE.md is a human having looked at the lesson, so the button
          that ends that review is placed after the thing being reviewed. */}
      <div className="rounded-xl border border-edge bg-chrome/30 px-4 py-4">
        <h2 className="display text-lg">Move this lesson on</h2>
        <p className="mt-1 max-w-2xl text-sm text-dim">
          Publishing pushes content to every learner and is the highest-privilege action in the app.
          Nothing here is reversible by a learner, but all of it is reversible by you.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {STATUS_TRANSITIONS[meta.status].map((to) => (
            <form key={to} action={statusAction}>
              <input type="hidden" name="id" value={lessonId} />
              <input type="hidden" name="status" value={to} />
              <button
                type="submit"
                className={`rounded-md border px-3 py-1.5 text-xs transition-colors ${
                  to === 'published'
                    ? 'border-success/40 text-success hover:bg-success/10'
                    : 'border-edge text-dim hover:border-dim hover:text-ink'
                }`}
              >
                {to === 'in_review' ? 'To review' : to.charAt(0).toUpperCase() + to.slice(1)}
              </button>
            </form>
          ))}
          <form action={visibilityAction}>
            <input type="hidden" name="id" value={lessonId} />
            <input
              type="hidden"
              name="visibility"
              value={meta.visibility === 'public' ? 'members' : 'public'}
            />
            <button
              type="submit"
              className="rounded-md border border-edge px-3 py-1.5 text-xs text-dim transition-colors hover:border-dim hover:text-ink"
            >
              Make {meta.visibility === 'public' ? 'members-only' : 'public'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

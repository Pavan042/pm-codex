import Link from 'next/link';
import {
  LESSON_STATUSES, STATUS_TRANSITIONS, getAssetHealth, listLessons, summarise,
  type CmsLesson, type LessonStatus,
} from '@/lib/cms';
import { statusAction, visibilityAction } from './actions';

/**
 * `absolute`, because a layout's `default` is still a page title to its parent:
 * without this the CMS index inherited "Codex CMS" from the layout and the ROOT
 * template then wrapped it, so the one page named after the CMS was the one page
 * that also carried the reader-facing site name.
 */
export const metadata = { title: { absolute: 'Codex CMS' } };

const STATUS_STYLE: Record<LessonStatus, string> = {
  draft: 'bg-ink/5 text-dim border-edge',
  in_review: 'bg-warn/15 text-warn border-warn/30',
  published: 'bg-success/15 text-success border-success/30',
  archived: 'bg-ink/5 text-dim/60 border-edge line-through',
};

function StatusPill({ status }: { status: LessonStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
}

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-edge bg-chrome/40 px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className="display text-2xl mt-1 tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-dim mt-0.5">{hint}</div>}
    </div>
  );
}

/** One row's controls. Plain forms — the CMS stays usable with no client JS. */
function RowActions({ lesson }: { lesson: CmsLesson }) {
  const moves = STATUS_TRANSITIONS[lesson.status];
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {moves.map((next) => (
        <form key={next} action={statusAction}>
          <input type="hidden" name="id" value={lesson.id} />
          <input type="hidden" name="status" value={next} />
          <button
            type="submit"
            className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim hover:text-ink hover:border-dim transition-colors"
          >
            {next === 'published' ? 'Publish' : next === 'in_review' ? 'To review' : next === 'draft' ? 'To draft' : 'Archive'}
          </button>
        </form>
      ))}
      <form action={visibilityAction}>
        <input type="hidden" name="id" value={lesson.id} />
        <input type="hidden" name="visibility" value={lesson.visibility === 'public' ? 'members' : 'public'} />
        <button
          type="submit"
          title={
            lesson.visibility === 'public'
              ? 'Currently visible to anyone, including search engines. Click to restrict to signed-in members.'
              : 'Currently members-only. Click to make it world-readable.'
          }
          className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
            lesson.visibility === 'public'
              ? 'border-accent/40 text-accent hover:bg-accent/10'
              : 'border-edge text-dim hover:text-ink hover:border-dim'
          }`}
        >
          {lesson.visibility === 'public' ? 'Public' : 'Members'}
        </button>
      </form>
    </div>
  );
}

export default async function CmsIndex({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const filter = params.status ?? 'all';

  const [all, health] = await Promise.all([listLessons(), getAssetHealth()]);
  const s = summarise(all);
  const lessons = filter === 'all' ? all : all.filter((l) => l.status === filter);

  const castBroken = health.cast.reachable < health.cast.total;

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="display text-2xl">Lessons</h1>
          <p className="text-sm text-dim mt-1">
            Every lesson in the curriculum, whatever its state. Drafts are invisible on the site.
          </p>
        </div>
        <Link
          href="/cms/new"
          className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors"
        >
          New lesson
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Total" value={s.total} />
        <Stat label="Draft" value={s.byStatus.draft} />
        <Stat label="In review" value={s.byStatus.in_review} />
        <Stat label="Published" value={s.byStatus.published} />
        <Stat label="Live · public" value={s.livePublic} hint="published + public" />
        <Stat label="Live · members" value={s.liveMembers} hint="published + members" />
      </div>

      {/* Asset health. A missing cutout or scene never errors — the frame just
          renders without it (M7 R5.4) — so a wiring fault is completely silent in
          the reader and has to be reported somewhere deliberately. */}
      <div
        className={`rounded-xl border px-4 py-3 text-sm ${
          castBroken ? 'border-warn/30 bg-warn/10' : 'border-edge bg-chrome/30'
        }`}
      >
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
          <span className="eyebrow">Artwork</span>
          <span className={castBroken ? 'text-warn' : 'text-dim'}>
            Cast cutouts: <strong className="text-ink">{health.cast.reachable}</strong> of{' '}
            {health.cast.total} usable
            {health.cast.withPath < health.cast.total &&
              ` · ${health.cast.total - health.cast.withPath} have no Storage path`}
            {health.cast.withPath > health.cast.reachable &&
              ` · ${health.cast.withPath - health.cast.reachable} point at files not in the bucket`}
          </span>
          <span className="text-dim">
            Scenes: <strong className="text-ink">{health.scenes.reachable}</strong> of{' '}
            {health.scenes.total} drawn
          </span>
        </div>

        {castBroken && (
          <p className="mt-2 text-xs text-dim">
            {health.cast.withPath === 0 ? (
              <>
                No cutout is wired to Storage, so <strong className="text-ink">every figure is
                missing from every frame</strong> in the reader. Upload{' '}
                <code className="text-dim">assets/cutouts/</code> into the <code>assets</code> bucket as{' '}
                <code>cast/&#123;character&#125;/&#123;mood&#125;.png</code>, then run{' '}
                <code className="text-dim">db/06-record-cast-paths.sql</code>. The prototype renderer
                reads local files instead, which is why it looks fine there.
              </>
            ) : (
              <>
                Paths are recorded but these files are not in the bucket:{' '}
                <code className="font-mono text-[11px]">{health.cast.missingFiles.join(', ')}</code>
              </>
            )}
          </p>
        )}
      </div>

      {s.noFrames > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {s.noFrames} {s.noFrames === 1 ? 'lesson has' : 'lessons have'} no frames yet. Publishing is blocked
          until they do — a published lesson with nothing to read is a broken page, not an empty one.
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {(['all', ...LESSON_STATUSES] as const).map((k) => {
          const active = filter === k;
          const count = k === 'all' ? s.total : s.byStatus[k as LessonStatus];
          return (
            <Link
              key={k}
              href={k === 'all' ? '/cms' : `/cms?status=${k}`}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                active ? 'border-accent bg-accent/15 text-ink' : 'border-edge text-dim hover:text-ink'
              }`}
            >
              {k === 'all' ? 'All' : k.replace('_', ' ')} <span className="tabular-nums opacity-60">{count}</span>
            </Link>
          );
        })}
      </div>

      <div className="rounded-xl border border-edge overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-chrome/50 text-left">
            <tr className="border-b border-edge">
              <th className="px-4 py-2.5 font-medium text-dim w-12">#</th>
              <th className="px-4 py-2.5 font-medium text-dim">Lesson</th>
              <th className="px-4 py-2.5 font-medium text-dim hidden lg:table-cell">Module</th>
              <th className="px-4 py-2.5 font-medium text-dim w-20">Frames</th>
              <th className="px-4 py-2.5 font-medium text-dim w-28">Status</th>
              <th className="px-4 py-2.5 font-medium text-dim text-right">Move to</th>
            </tr>
          </thead>
          <tbody>
            {lessons.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-dim">
                  {all.length === 0 ? (
                    <>
                      No lessons yet. Run <code className="text-ink">db/07-insert-lesson-001.sql</code> to load
                      lesson 1, or <Link href="/cms/new" className="text-accent hover:underline">draft one</Link>.
                    </>
                  ) : (
                    <>Nothing in this state.</>
                  )}
                </td>
              </tr>
            )}
            {lessons.map((l) => (
              <tr key={l.id} className="border-b border-edge/60 last:border-0 hover:bg-ink/[0.03]">
                <td className="px-4 py-3 tabular-nums text-dim">{l.number ?? '—'}</td>
                <td className="px-4 py-3">
                  <Link href={`/cms/lessons/${l.id}`} className="text-ink hover:text-accent transition-colors">
                    {l.title}
                  </Link>
                  {l.arcType && <span className="ml-2 eyebrow">{l.arcType.replace('_', ' ')}</span>}
                  <Link
                    href={`/cms/lessons/${l.id}/scenes`}
                    className="ml-2 text-[11px] text-dim hover:text-accent transition-colors"
                  >
                    scenes →
                  </Link>
                </td>
                <td className="px-4 py-3 text-dim hidden lg:table-cell">
                  {l.volumeNumber ? `Vol ${l.volumeNumber} · ` : ''}{l.moduleTitle ?? <span className="opacity-50">Idea inbox</span>}
                </td>
                <td className={`px-4 py-3 tabular-nums ${l.frameCount === 0 ? 'text-warn' : 'text-dim'}`}>
                  {l.frameCount}
                </td>
                <td className="px-4 py-3"><StatusPill status={l.status} /></td>
                <td className="px-4 py-3"><RowActions lesson={l} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

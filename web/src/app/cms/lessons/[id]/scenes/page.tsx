import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCmsLesson } from '@/lib/cms';
import { reassignFrameScene } from '@/app/cms/scenes/actions';
import {
  DAILY_IMAGE_LIMIT,
  dailyImageCount,
  listApprovedScenes,
  listLessonFrameScenes,
  listLessonSceneNeeds,
  revisionsTableReady,
  signPreviews,
} from '@/lib/images/scenes';
import { SD15_DEFAULT_SPEED_LORA, localSdHealth } from '@/lib/images/localsd';
import { BatchGenerate } from './batch-generate';

type Props = { params: Promise<{ id: string }> };

export const metadata = { title: 'Lesson scenes — Codex CMS' };

/**
 * Kinds that composite artwork over a scene (M7 R5.1).
 *
 * A card kind — principle, framework, quiz — is NOT in this set, but may still
 * carry a scene, because R5.1 dims one behind the card. So the picker is offered
 * for anything in this set OR anything that already has a scene, and only a
 * frame with neither is genuinely sceneless.
 */
const COMPOSITES_SCENE = new Set(['title', 'panel', 'device']);

export default async function LessonScenesPage({ params }: Props) {
  const { id } = await params;
  const lessonId = Number(id);
  if (!Number.isFinite(lessonId)) notFound();

  const lesson = await getCmsLesson(lessonId);
  if (!lesson) notFound();

  const [frames, approved, needsAll, used, ready, localHealth] = await Promise.all([
    listLessonFrameScenes(lessonId),
    listApprovedScenes(),
    listLessonSceneNeeds(),
    dailyImageCount(),
    revisionsTableReady(),
    localSdHealth(),
  ]);

  const needs = needsAll.find((n) => n.lessonId === lessonId);
  const keys = needs?.keys ?? [];
  const missing = keys.filter((k) => !k.hasImage);
  const notReady = missing.filter((k) => !k.ready);
  const urls = await signPreviews(approved.map((s) => s.storagePath));

  return (
    <div className="space-y-8">
      <div>
        <Link href="/cms" className="text-xs text-dim hover:text-ink transition-colors">
          ← Lessons
        </Link>
        <h1 className="display text-2xl mt-2">{lesson.title}</h1>
        <p className="mt-1 text-sm text-dim">
          Artwork for this lesson. {keys.length} scene key{keys.length === 1 ? '' : 's'} across{' '}
          {frames.filter((f) => f.sceneKey).length} frames · {used}/{DAILY_IMAGE_LIMIT} generations today
        </p>
      </div>

      <div className="rounded-xl border border-edge bg-chrome/30 px-4 py-4 space-y-3">
        <div>
          <h2 className="display text-lg">Generate what is missing</h2>
          <p className="mt-1 max-w-3xl text-sm text-dim">
            An image is drawn <strong className="text-ink">once per scene key, ever</strong> — not once per
            lesson. Every lesson that sets a frame in an approved key reuses the same image, so this list
            shrinks as the library fills in and is usually empty by the time a curriculum matures.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {keys.map((k) => (
            <Link
              key={k.key}
              href={`/cms/scenes/${k.key}`}
              className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                k.hasImage
                  ? 'border-success/30 bg-success/10 text-success'
                  : k.ready
                    ? 'border-warn/30 bg-warn/10 text-warn'
                    : 'border-edge text-dim hover:text-ink'
              }`}
            >
              {k.key} <span className="tabular-nums opacity-60">×{k.frames}</span>
              {!k.hasImage && !k.ready && ' · no subject yet'}
            </Link>
          ))}
        </div>

        <BatchNote notReady={notReady.map((k) => k.key)} />

        <BatchGenerate
          lessonId={lessonId}
          loras={localHealth.up ? localHealth.loras : []}
          recipes={localHealth.up ? localHealth.recipes : []}
          defaultSpeedLora={SD15_DEFAULT_SPEED_LORA}
          missingCount={missing.filter((k) => k.ready).length}
          blocked={
            !ready
              ? 'Run db/migrations/004-asset-revisions.sql in the Supabase SQL Editor first.'
              : used >= DAILY_IMAGE_LIMIT
                ? 'Daily cap reached.'
                : null
          }
        />
      </div>

      <section className="space-y-3">
        <div>
          <h2 className="display text-lg">Frames</h2>
          <p className="mt-1 max-w-3xl text-sm text-dim">
            Don&apos;t like a frame&apos;s room? Move it to one that is already drawn — no generation, no
            cost, effective immediately. Only keys with an approved image are offered, because switching to
            an undrawn key just trades a picture for a gradient.
          </p>
        </div>

        <div className="rounded-xl border border-edge overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-chrome/50 text-left">
              <tr className="border-b border-edge">
                <th className="px-4 py-2.5 font-medium text-dim w-12">#</th>
                <th className="px-4 py-2.5 font-medium text-dim w-24">Kind</th>
                <th className="px-4 py-2.5 font-medium text-dim">Scene</th>
                <th className="px-4 py-2.5 font-medium text-dim">Move to an approved scene</th>
              </tr>
            </thead>
            <tbody>
              {frames.map((f) => {
                const editable = Boolean(f.sceneKey) || COMPOSITES_SCENE.has(f.kind);
                return (
                <tr key={f.id} className="border-b border-edge/60 last:border-0">
                  <td className="px-4 py-3 tabular-nums text-dim">{f.ordinal}</td>
                  <td className="px-4 py-3">
                    <span className="eyebrow">{f.kind}</span>
                  </td>
                  <td className="px-4 py-3">
                    {f.sceneKey ? (
                      <Link href={`/cms/scenes/${f.sceneKey}`} className="font-mono text-[12px] text-ink hover:text-accent">
                        {f.sceneKey}
                      </Link>
                    ) : (
                      <span className="text-dim/60 text-xs">
                        {COMPOSITES_SCENE.has(f.kind) ? 'none' : 'no scene'}
                      </span>
                    )}
                    {f.sceneKey && !f.sceneHasImage && (
                      <span className="ml-2 text-[11px] text-warn">gradient</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {editable ? (
                      <form action={reassignFrameScene} className="flex items-center gap-2">
                        <input type="hidden" name="frame_id" value={f.id} />
                        <input type="hidden" name="lesson_id" value={lessonId} />
                        <select
                          name="scene_key"
                          defaultValue={f.sceneKey ?? ''}
                          disabled={approved.length === 0}
                          className="rounded-md border border-edge bg-stage/60 px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none disabled:opacity-50"
                        >
                          {approved.length === 0 && <option value="">nothing approved yet</option>}
                          {approved.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.key} — {s.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={approved.length === 0}
                          className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim hover:text-ink hover:border-dim transition-colors disabled:opacity-50"
                        >
                          Use
                        </button>
                      </form>
                    ) : (
                      <span className="text-[11px] text-dim/50">—</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {approved.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="display text-lg">The approved library</h2>
            <p className="mt-1 text-sm text-dim">
              {approved.length} scene{approved.length === 1 ? '' : 's'} available to any lesson, by name.
            </p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {approved.map((s) => (
              <Link
                key={s.key}
                href={`/cms/scenes/${s.key}`}
                className="rounded-xl border border-edge overflow-hidden hover:border-dim transition-colors"
              >
                {s.storagePath && urls[s.storagePath] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[s.storagePath]} alt={s.title} className="block w-full aspect-video object-cover" />
                ) : (
                  <div className="aspect-video bg-chrome/40" />
                )}
                <div className="px-3 py-2">
                  <div className="font-mono text-[11px] text-ink">{s.key}</div>
                  <div className="text-[11px] text-dim truncate">{s.title}</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function BatchNote({ notReady }: { notReady: string[] }) {
  if (!notReady.length) return null;
  return (
    <p className="text-xs text-warn">
      {notReady.join(', ')} {notReady.length === 1 ? 'has' : 'have'} no authored subject block yet, only an
      auto-derived draft — the batch skips {notReady.length === 1 ? 'it' : 'them'} rather than sending a
      placeholder. Open the key and write the shot.
    </p>
  );
}

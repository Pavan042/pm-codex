import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SCENE_CONSTRAINTS, SCENE_STYLE_PREFIX, subjectFor } from '@/lib/images/prompt';
import { SD15_STYLE_PREFIX, assembleSd15Negative, sd15SubjectFor } from '@/lib/images/prompt-sd15';
import {
  ANCHOR_KEY,
  DAILY_IMAGE_LIMIT,
  MigrationRequired,
  dailyImageCount,
  getSceneByKey,
  listSceneRevisions,
  signPreviews,
} from '@/lib/images/scenes';
import { SD15_DEFAULT_SPEED_LORA, localSdHealth } from '@/lib/images/localsd';
import type { AssetRevision, RevisionStatus } from '@/lib/images/types';
import { approveAction, rejectAction } from '../actions';
import { GenerateForm } from './generate-form';

// PageProps<'/cms/scenes/[key]'> only knows routes Next has already built, so a
// new route fails to typecheck against it. Explicit props, and params is a
// Promise — both Next 16 traps, both already paid for once in this project.
type Props = { params: Promise<{ key: string }> };

const STATUS_STYLE: Record<RevisionStatus, string> = {
  draft: 'border-warn/30 bg-warn/15 text-warn',
  approved: 'border-success/30 bg-success/15 text-success',
  rejected: 'border-edge bg-white/5 text-dim line-through',
  superseded: 'border-edge bg-white/5 text-dim/60',
};

function Pill({ status }: { status: RevisionStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] ${STATUS_STYLE[status]}`}>
      {status}
    </span>
  );
}

/** One revision: the image, how it was made, and the two verdicts. */
function RevisionCard({
  rev,
  sceneKey,
  url,
  isLive,
}: {
  rev: AssetRevision;
  sceneKey: string;
  url: string | undefined;
  isLive: boolean;
}) {
  // Any stored image can be promoted, not only the newest draft — "revision 2
  // was better" should cost a click, not another generation. Rejecting is only
  // offered on a draft, because rejecting the image that is already live is what
  // the reject handler's clear-the-scene branch is for and it belongs on one row.
  const canPromote = Boolean(rev.storagePath) && !isLive;
  const canReject = rev.status === 'draft';

  return (
    <div className="rounded-xl border border-edge overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-edge bg-chrome/40 px-4 py-2.5">
        <span className="display text-sm">Revision {rev.revision}</span>
        <Pill status={rev.status} />
        {isLive && <span className="eyebrow text-success">live</span>}
        {rev.inReferenceSet && <span className="eyebrow text-accent">in reference set</span>}
        <span className="ml-auto font-mono text-[11px] text-dim/70">
          {rev.model ?? 'unknown model'} · seed {rev.seed ?? 'not recorded'}
        </span>
      </div>

      {url ? (
        // A one-hour signed URL from a private bucket: next/image would need it
        // in remotePatterns and could cache it past its own expiry.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={rev.altText ?? `Revision ${rev.revision} of the ${sceneKey} scene, awaiting review`}
          className="block w-full bg-stage"
        />
      ) : (
        <div className="px-4 py-8 text-center text-sm text-dim">
          No preview — the stored file could not be signed.
        </div>
      )}

      {rev.feedback && (
        <div className="border-t border-edge px-4 py-3 text-sm">
          <div className="eyebrow">Reviewer note</div>
          <p className="mt-1 text-dim">{rev.feedback}</p>
        </div>
      )}

      {rev.altText && !canPromote && (
        <div className="border-t border-edge px-4 py-3 text-sm">
          <div className="eyebrow">Alt text</div>
          <p className="mt-1 text-dim">{rev.altText}</p>
        </div>
      )}

      {(canPromote || canReject) && (
        <div className="border-t border-edge divide-y divide-edge/60">
          {canPromote && (
            <form action={approveAction} className="px-4 py-3 space-y-2">
              <input type="hidden" name="revision_id" value={rev.id} />
              <input type="hidden" name="scene_key" value={sceneKey} />
              <label htmlFor={`alt-${rev.id}`} className="eyebrow block">
                Alt text — required, blocks approval
              </label>
              <textarea
                id={`alt-${rev.id}`}
                name="alt_text"
                rows={2}
                defaultValue={rev.altText ?? ''}
                placeholder="What is depicted — the room and its contents. Not what it means."
                className="w-full rounded-md border border-edge bg-stage/60 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md border border-success/40 px-3 py-1.5 text-xs text-success hover:bg-success/10 transition-colors"
              >
                {rev.status === 'draft' ? 'Approve — make this the live scene' : 'Use this one instead'}
              </button>
            </form>
          )}

          {canReject && (
            <form action={rejectAction} className="px-4 py-3 space-y-2">
              <input type="hidden" name="revision_id" value={rev.id} />
              <input type="hidden" name="scene_key" value={sceneKey} />
              <label htmlFor={`fb-${rev.id}`} className="eyebrow block">
                Reject with a note
              </label>
              <input
                id={`fb-${rev.id}`}
                name="feedback"
                placeholder="too dark · the floor is cluttered · the camera is looking down"
                className="w-full rounded-md border border-edge bg-stage/60 px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-md border border-edge px-3 py-1.5 text-xs text-dim hover:text-ink hover:border-dim transition-colors"
              >
                Reject
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

export default async function ScenePage({ params }: Props) {
  const { key } = await params;
  const scene = await getSceneByKey(key);
  if (!scene) notFound();

  // The history table is created by a hand-run migration, so its absence is a
  // banner rather than an error screen — the scene, its prompt and the locked
  // blocks are all still worth reading while that is outstanding.
  let revisions: AssetRevision[] = [];
  let migration: string | null = null;
  try {
    revisions = await listSceneRevisions(scene.id);
  } catch (e) {
    if (!(e instanceof MigrationRequired)) throw e;
    migration = e.message;
  }

  const [used, localHealth] = await Promise.all([dailyImageCount(), localSdHealth()]);
  const urls = await signPreviews([scene.storagePath, ...revisions.map((r) => r.storagePath)]);

  const latest = revisions[0] ?? null;
  const derived = subjectFor(scene);
  const sd15 = sd15SubjectFor(scene);

  // Carry the last subject forward, so iterating means editing what was actually
  // sent rather than starting from the authored block again.
  //
  // NOTE ON R4.1: the spec's loop has a small text call rewrite the subject from
  // the reviewer's plain-language note. This does not do that yet — the note is
  // shown beside an editable subject and a person applies it. Same guarantee
  // where it matters (only the subject can change; the prefix is untouchable),
  // one fewer model in the loop. The rewrite call is worth adding once there is
  // enough feedback history to know what it should do.
  const initialSubject = latest?.subjectPrompt ?? derived.subject;

  return (
    <div className="space-y-8">
      <div>
        <Link href="/cms/scenes" className="text-xs text-dim hover:text-ink transition-colors">
          ← Scenes
        </Link>
        <div className="mt-2 flex flex-wrap items-baseline gap-3">
          <h1 className="display text-2xl">{scene.title}</h1>
          <code className="font-mono text-sm text-dim">{scene.key}</code>
          {scene.key === ANCHOR_KEY && <span className="eyebrow text-accent">style anchor</span>}
        </div>
        <p className="mt-2 max-w-3xl text-sm text-dim">{scene.description}</p>
        <p className="mt-2 text-[11px] text-dim/70">
          {scene.tags.join(' · ')} · {used}/{DAILY_IMAGE_LIMIT} generations today
        </p>
      </div>

      {scene.key === ANCHOR_KEY && !scene.storagePath && (
        <div className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-dim">
          <strong className="text-ink">This is the one to get right.</strong> It carries more of lesson 1
          than any other key, and every scene generated afterwards references it. Regenerate until it is
          right rather than approving something workable — a weak anchor propagates into the whole library.
        </div>
      )}

      {scene.storagePath && (
        <div className="rounded-xl border border-success/30 overflow-hidden">
          <div className="flex flex-wrap items-center gap-3 border-b border-success/30 bg-success/10 px-4 py-2.5">
            <span className="display text-sm text-ink">Live</span>
            <span className="text-xs text-dim">what the renderer draws behind every frame using this key</span>
            <code className="ml-auto font-mono text-[11px] text-dim/70">{scene.storagePath}</code>
          </div>
          {urls[scene.storagePath] ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL, see above
            <img src={urls[scene.storagePath]} alt={`The approved ${scene.key} scene`} className="block w-full" />
          ) : (
            <div className="px-4 py-8 text-center text-sm text-warn">
              scenes.storage_path is set but the file could not be signed — the row points at something that
              is not in the bucket.
            </div>
          )}
        </div>
      )}

      <section className="space-y-4">
        <div>
          <h2 className="display text-lg">Generate</h2>
          <p className="mt-1 max-w-3xl text-sm text-dim">
            Lands as a new draft revision. The live scene above does not change until you approve one, so
            a bad generation costs an image and nothing else.
          </p>
        </div>

        {migration && (
          <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
            <strong className="text-ink">Blocked until one migration runs.</strong> {migration}
          </div>
        )}

        {latest?.feedback && latest.status === 'rejected' && (
          <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm">
            <div className="eyebrow">Last note, to apply below</div>
            <p className="mt-1 text-warn">{latest.feedback}</p>
          </div>
        )}

        <GenerateForm
          sceneKey={scene.key}
          initialSubject={initialSubject}
          authored={latest ? false : derived.authored}
          initialSubjectSd15={sd15.subject}
          authoredSd15={sd15.authored}
          sd15Prefix={SD15_STYLE_PREFIX}
          sd15Negative={assembleSd15Negative(scene.key)}
          loras={localHealth.up ? localHealth.loras : []}
          recipes={localHealth.up ? localHealth.recipes : []}
          defaultSpeedLora={SD15_DEFAULT_SPEED_LORA}
          parentId={latest?.id ?? null}
          stylePrefix={SCENE_STYLE_PREFIX}
          constraints={SCENE_CONSTRAINTS}
          disabledReason={
            migration
              ? 'Run the migration first.'
              : used >= DAILY_IMAGE_LIMIT
                ? 'Daily cap reached.'
                : null
          }
        />
      </section>

      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="display text-lg">History</h2>
          <span className="text-xs text-dim">
            {revisions.length} revision{revisions.length === 1 ? '' : 's'} · nothing is ever overwritten
          </span>
        </div>

        {revisions.length === 0 ? (
          <p className="rounded-xl border border-edge px-4 py-10 text-center text-sm text-dim">
            No attempts yet. Frames using this key render on a CSS gradient until one is approved — which
            is a working state, not a broken one.
          </p>
        ) : (
          <div className="space-y-6">
            {revisions.map((rev) => (
              <RevisionCard
                key={rev.id}
                rev={rev}
                sceneKey={scene.key}
                url={rev.storagePath ? urls[rev.storagePath] : undefined}
                isLive={Boolean(scene.storagePath) && rev.storagePath === scene.storagePath}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

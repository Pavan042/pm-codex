import Link from 'next/link';
import {
  ANCHOR_KEY,
  DAILY_IMAGE_LIMIT,
  dailyImageCount,
  listLessonSceneNeeds,
  listSceneAssets,
} from '@/lib/images/scenes';
import { LocalSdStatus } from './local-status';

export const metadata = { title: 'Scenes — Codex CMS' };

function StateCell({ live, drafts }: { live: boolean; drafts: number }) {
  if (live) {
    return (
      <span className="inline-flex items-center rounded-full border border-success/30 bg-success/15 px-2.5 py-0.5 text-[11px] text-success">
        approved
      </span>
    );
  }
  if (drafts > 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-warn/30 bg-warn/15 px-2.5 py-0.5 text-[11px] text-warn">
        {drafts} awaiting review
      </span>
    );
  }
  return <span className="text-[11px] text-dim/60">gradient</span>;
}

export default async function ScenesIndex() {
  const [{ rows, migration }, used, lessons] = await Promise.all([
    listSceneAssets(),
    dailyImageCount(),
    listLessonSceneNeeds(),
  ]);

  const live = rows.filter((r) => r.scene.storagePath).length;
  const awaiting = rows.reduce((n, r) => n + r.drafts, 0);
  const anchor = rows.find((r) => r.scene.key === ANCHOR_KEY);
  const anchorApproved = Boolean(anchor?.scene.storagePath);

  // Work order, not seed order: the keys authored lessons are actually waiting
  // on come first. Generation is lazy and key-bound — most of this list is
  // meant to stay empty, possibly forever, and that is the design.
  const ordered = [...rows].sort(
    (a, b) => b.framesUsing - a.framesUsing || b.drafts - a.drafts || a.scene.id - b.scene.id,
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="display text-2xl">Scenes</h1>
          <p className="text-sm text-dim mt-1">
            The closed index of {rows.length} backgrounds a lesson may be set in. Images are generated
            one key at a time, only when an authored lesson needs one — a scene with no image renders
            on a gradient and never breaks a frame.
          </p>
        </div>
        <div className="text-right text-xs text-dim">
          <div className="tabular-nums">
            {used} / {DAILY_IMAGE_LIMIT} generations today
          </div>
          <div className="opacity-70">resets 00:00 UTC</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Keys', value: rows.length },
          { label: 'With an image', value: live },
          { label: 'Awaiting review', value: awaiting },
          { label: 'Needed by a lesson', value: rows.filter((r) => r.framesUsing > 0 && !r.scene.storagePath).length },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-edge bg-chrome/40 px-4 py-3">
            <div className="eyebrow">{s.label}</div>
            <div className="display text-2xl mt-1 tabular-nums">{s.value}</div>
          </div>
        ))}
      </div>

      {migration && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          <strong className="text-ink">One migration to run first.</strong> {migration} Generation refuses
          until it exists — it is where the prompt, seed and review state of every image live, and an image
          with no record of how it was made cannot be reproduced or nudged.
        </div>
      )}

      {!anchorApproved && (
        <div className="rounded-lg border border-accent/30 bg-accent/10 px-4 py-3 text-sm">
          <strong className="text-ink">Generate the anchor first.</strong>{' '}
          <Link href={`/cms/scenes/${ANCHOR_KEY}`} className="text-accent hover:underline">
            {ANCHOR_KEY}
          </Link>{' '}
          <span className="text-dim">
            is the style reference every later scene is generated against, so it is worth ten attempts on
            its own. Until one scene is approved there is no style lock and every generation drifts
            independently.
          </span>
        </div>
      )}

      {lessons.length > 0 && (
        <div className="rounded-xl border border-edge overflow-hidden">
          <div className="border-b border-edge bg-chrome/40 px-4 py-2.5">
            <span className="display text-sm">By lesson</span>{' '}
            <span className="text-xs text-dim">
              — where the work actually gets started. An image is drawn once per key, ever, and every later
              lesson set in that key reuses it.
            </span>
          </div>
          <ul className="divide-y divide-edge/60">
            {lessons.map((l) => {
              const missing = l.keys.filter((k) => !k.hasImage).length;
              return (
                <li key={l.lessonId} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Link href={`/cms/lessons/${l.lessonId}/scenes`} className="text-sm text-ink hover:text-accent">
                    {l.number ? `${l.number}. ` : ''}
                    {l.title}
                  </Link>
                  <span className="eyebrow">{l.status.replace('_', ' ')}</span>
                  <span className="ml-auto text-xs tabular-nums">
                    {missing === 0 ? (
                      <span className="text-success">all {l.keys.length} scenes drawn</span>
                    ) : (
                      <span className="text-warn">
                        {missing} of {l.keys.length} still to draw
                      </span>
                    )}
                  </span>
                  <Link
                    href={`/cms/lessons/${l.lessonId}/scenes`}
                    className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim hover:text-ink hover:border-dim transition-colors"
                  >
                    Open
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <LocalSdStatus />

      {/* The Gemini model-check panel was removed with the provider dropdown it
          served — there is no longer any way to generate on Gemini, so a button
          that lists its models could only ever produce a reassuring answer about
          a provider that then fails at 429 `limit: 0`. That gap between "lists
          fine" and "cannot be called" is exactly what made the panel misleading.
          `model-check.tsx` and `checkModels()` are both still here for whenever
          billing exists. */}

      <div className="rounded-xl border border-edge overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-chrome/50 text-left">
            <tr className="border-b border-edge">
              <th className="px-4 py-2.5 font-medium text-dim">Key</th>
              <th className="px-4 py-2.5 font-medium text-dim hidden lg:table-cell">Title</th>
              <th className="px-4 py-2.5 font-medium text-dim hidden sm:table-cell w-56">Tags</th>
              <th className="px-4 py-2.5 font-medium text-dim w-20 text-right">Frames</th>
              <th className="px-4 py-2.5 font-medium text-dim w-16 text-right">Revs</th>
              <th className="px-4 py-2.5 font-medium text-dim w-40">State</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map(({ scene, framesUsing, drafts, total }) => (
              <tr key={scene.id} className="border-b border-edge/60 last:border-0 hover:bg-white/[0.02]">
                <td className="px-4 py-3">
                  <Link href={`/cms/scenes/${scene.key}`} className="font-mono text-[13px] text-ink hover:text-accent transition-colors">
                    {scene.key}
                  </Link>
                  {scene.key === ANCHOR_KEY && <span className="ml-2 eyebrow text-accent">anchor</span>}
                </td>
                <td className="px-4 py-3 text-dim hidden lg:table-cell">{scene.title}</td>
                <td className="px-4 py-3 hidden sm:table-cell">
                  <span className="text-[11px] text-dim/80">{scene.tags.join(' · ')}</span>
                </td>
                <td className={`px-4 py-3 text-right tabular-nums ${framesUsing > 0 ? 'text-ink' : 'text-dim/50'}`}>
                  {framesUsing || '—'}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-dim">{total || '—'}</td>
                <td className="px-4 py-3">
                  <StateCell live={Boolean(scene.storagePath)} drafts={drafts} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-dim/70 max-w-2xl">
        Frames counts come from authored lessons, so they only move when a lesson is inserted. A key with
        zero frames and no image is not a gap.
      </p>
    </div>
  );
}

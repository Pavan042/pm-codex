'use client';

/**
 * "Draw everything this lesson is still missing." One button.
 *
 * Client-side for the same reason the single generate form is: this runs several
 * provider calls back to back and can take minutes, and a plain form with no
 * pending state is indistinguishable from a hung one.
 */
import { useActionState } from 'react';
import { generateMissing, type SceneActionState } from '@/app/cms/scenes/actions';

const EMPTY: SceneActionState = { ok: true, message: '' };

export function BatchGenerate({
  lessonId,
  missingCount,
  blocked,
}: {
  lessonId: number;
  missingCount: number;
  blocked: string | null;
}) {
  const [state, action, pending] = useActionState(generateMissing, EMPTY);

  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="lesson_id" value={lessonId} />
        <div>
          <label htmlFor="batch-tier" className="eyebrow">
            Model tier
          </label>
          <select
            id="batch-tier"
            name="tier"
            defaultValue="draft"
            className="mt-1.5 block rounded-md border border-edge bg-stage/60 px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option value="draft">Draft — cheap, for iterating</option>
            <option value="final">Final — for images that get approved</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={pending || missingCount === 0 || Boolean(blocked)}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-50"
        >
          {pending
            ? 'Generating — several images, this takes minutes…'
            : missingCount === 0
              ? 'Nothing missing'
              : `Generate the ${missingCount} missing scene${missingCount === 1 ? '' : 's'}`}
        </button>
        {blocked && <span className="text-xs text-warn">{blocked}</span>}
      </form>

      {state.message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warn/30 bg-warn/10 text-warn'
          }`}
        >
          <p>{state.message}</p>
          {state.warnings?.length ? (
            <ul className="mt-2 space-y-1 font-mono text-[11px] text-dim">
              {state.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </div>
  );
}

'use client';

/**
 * The generate form. A client component for one reason: this call takes tens of
 * seconds, and a plain form that sits there with no pending state for a minute
 * and a half is indistinguishable from a broken one. Everything else in the CMS
 * stays as plain forms.
 *
 * The subject textarea is the whole point of R3.1's split — the reviewer edits
 * the subject, and only the subject. The locked prefix and constraints are shown
 * below it read-only, because knowing what is actually being sent is the
 * difference between editing a prompt and guessing at one.
 */
import { useActionState } from 'react';
import { generateScene, type SceneActionState } from '../actions';

const EMPTY: SceneActionState = { ok: true, message: '' };

export function GenerateForm({
  sceneKey,
  initialSubject,
  authored,
  parentId,
  stylePrefix,
  constraints,
  disabledReason,
}: {
  sceneKey: string;
  initialSubject: string;
  authored: boolean;
  parentId: string | null;
  stylePrefix: string;
  constraints: string;
  /** Non-null greys out the button and says why. Daily cap, or a missing migration. */
  disabledReason: string | null;
}) {
  const [state, action, pending] = useActionState(generateScene, EMPTY);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="scene_key" value={sceneKey} />
      <input type="hidden" name="parent_id" value={parentId ?? ''} />

      <div>
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="subject" className="eyebrow">
            Subject — the only part that varies
          </label>
          <span className="text-[11px] text-dim/70">
            {authored ? 'authored for this key' : 'derived from the seed row — edit before generating'}
          </span>
        </div>
        <textarea
          id="subject"
          name="subject"
          defaultValue={initialSubject}
          rows={16}
          spellCheck
          className="mt-2 w-full rounded-lg border border-edge bg-stage/60 px-3 py-2 font-mono text-[12px] leading-relaxed text-ink focus:border-accent focus:outline-none"
        />
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="tier" className="eyebrow">
            Model tier
          </label>
          <select
            id="tier"
            name="tier"
            defaultValue="draft"
            className="mt-1.5 block rounded-md border border-edge bg-stage/60 px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option value="draft">Draft — cheap, for iterating</option>
            <option value="final">Final — for the image that gets approved</option>
          </select>
        </div>
        <div>
          <label htmlFor="seed" className="eyebrow">
            Seed (optional)
          </label>
          <input
            id="seed"
            name="seed"
            inputMode="numeric"
            placeholder="random"
            className="mt-1.5 block w-32 rounded-md border border-edge bg-stage/60 px-3 py-1.5 font-mono text-sm text-ink focus:border-accent focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={pending || Boolean(disabledReason)}
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-50"
        >
          {pending ? 'Generating — this takes a while…' : 'Generate'}
        </button>
        {disabledReason && <span className="text-xs text-warn">{disabledReason}</span>}
      </div>

      {pending && (
        <p className="text-xs text-dim">
          Image generation runs tens of seconds. Leaving this page cancels nothing — the revision still
          lands — but you will not see the result until you come back.
        </p>
      )}

      {state.message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warn/30 bg-warn/10 text-warn'
          }`}
        >
          <p>{state.message}</p>
          {state.warnings?.length ? (
            <ul className="mt-2 space-y-1 text-xs text-dim">
              {state.warnings.map((w) => (
                <li key={w}>— {w}</li>
              ))}
            </ul>
          ) : null}
          {state.ok && <p className="mt-2 text-xs text-dim">Reload to see it below.</p>}
        </div>
      )}

      <details className="rounded-lg border border-edge bg-chrome/20 px-4 py-3">
        <summary className="cursor-pointer text-xs text-dim">
          What gets sent around this — locked, not editable
        </summary>
        <div className="mt-3 space-y-3">
          <div>
            <div className="eyebrow">Style prefix — sent before the subject</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {stylePrefix}
            </pre>
          </div>
          <div>
            <div className="eyebrow">Constraints — sent after the subject</div>
            <pre className="mt-1 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-dim/80">
              {constraints}
            </pre>
          </div>
          <p className="text-[11px] text-dim/70">
            These two are code constants (M7 R3.1). They are what makes thirty rooms look like one world,
            so nothing — not a reviewer, not a model — rewrites them per scene.
          </p>
        </div>
      </details>
    </form>
  );
}

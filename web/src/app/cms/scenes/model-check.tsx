'use client';

/**
 * "Which image models can this key actually reach?"
 *
 * A wrong model id is a 404 in the middle of a generation, and the ids behind
 * the two tiers in M7 R7.1 move as previews graduate. This asks the provider
 * instead of trusting a default, and is deliberately a button rather than
 * something the page does on every load — it is one API call, needed rarely.
 */
import { useActionState } from 'react';
import { checkModels, type SceneActionState } from './actions';

const EMPTY: SceneActionState = { ok: true, message: '' };

export function ModelCheck() {
  const [state, action, pending] = useActionState(async () => checkModels(), EMPTY);

  return (
    <div className="rounded-xl border border-edge bg-chrome/30 px-4 py-3">
      <form action={action} className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-edge px-3 py-1.5 text-xs text-dim hover:text-ink hover:border-dim transition-colors disabled:opacity-50"
        >
          {pending ? 'Asking Google…' : 'Check available image models'}
        </button>
        <span className="text-xs text-dim/70">
          Reads <code className="text-dim">GEMINI_API_KEY</code>. Set{' '}
          <code className="text-dim">GEMINI_IMAGE_MODEL_DRAFT</code> /{' '}
          <code className="text-dim">GEMINI_IMAGE_MODEL_FINAL</code> in <code className="text-dim">.env.local</code>{' '}
          to any id it lists, then restart the dev server.
        </span>
      </form>

      {state.message && (
        <pre
          className={`mt-3 whitespace-pre-wrap font-mono text-[11px] leading-relaxed ${
            state.ok ? 'text-dim' : 'text-warn'
          }`}
        >
          {state.message}
        </pre>
      )}
    </div>
  );
}

'use client';

/**
 * The photo panel on the edit page.
 *
 * Separate from the text form rather than folded into it, because attaching a
 * picture is the one operation here that can take ten seconds and fail for
 * reasons that have nothing to do with what was typed. Keeping it apart means a
 * failed LinkedIn fetch never puts an edited quote at risk, and the message it
 * returns — which of the three paths worked, or why none did — is not competing
 * with "Saved."
 */
import { useActionState } from 'react';
import { attachPhoto, type TestimonialActionState } from '../actions';
import { PhotoFields } from '../testimonial-form';

const EMPTY: TestimonialActionState = { ok: true, message: '' };

export function PhotoPanel({ id }: { id: string }) {
  const [state, action, pending] = useActionState(attachPhoto, EMPTY);

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <PhotoFields compact />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="cms-primary rounded-lg bg-accent px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-accent-deep disabled:opacity-60"
        >
          {pending ? 'Fetching…' : 'Attach photo'}
        </button>
        {pending && <span className="text-xs text-dim">Downloading — up to ten seconds.</span>}
      </div>
      {state.message && (
        <p
          className={`rounded-lg border px-3 py-2.5 text-sm ${
            state.ok
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-error/30 bg-error/10 text-error'
          }`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

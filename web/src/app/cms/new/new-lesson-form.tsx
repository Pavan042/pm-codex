'use client';

/**
 * The brief-to-draft form (M2, `/cms/new`).
 *
 * A client component for the same reason as the scene generate form: a lesson
 * generation takes tens of seconds and a plain form that sits there with no
 * pending state is indistinguishable from a broken one. Everything else in the
 * CMS stays as plain forms.
 *
 * On success the form shows the result and offers the review page. It does not
 * auto-redirect, so the draft's frame count and token usage survive a reload.
 */
import { useActionState } from 'react';
import { draftLesson, type ActionState } from '../actions';

type ModuleOption = { id: number; label: string };

const EMPTY: ActionState = { ok: true, message: '' };

// Kept in step with EFFORT_FRAMES in lib/generate.ts. These numbers are the
// only thing the setting changes, so the labels say the numbers — a label that
// promises "fewer frames" without saying how many is a label nobody can check.
const EFFORTS = [
  { value: 'low', label: 'Short — around 12 frames' },
  { value: 'medium', label: 'Standard — around 14 frames' },
  { value: 'high', label: 'Full length — around 16 frames' },
] as const;

export function NewLessonForm({ modules }: { modules: ModuleOption[] }) {
  const [state, action, pending] = useActionState(draftLesson, EMPTY);

  return (
    <form action={action} className="max-w-2xl space-y-5">
      <div>
        <label htmlFor="brief" className="eyebrow">
          The premise
        </label>
        <textarea
          id="brief"
          name="brief"
          rows={6}
          required
          minLength={20}
          autoFocus
          placeholder="e.g. Sam ships a feature to the users who came back, and never notices the ones who left — until a churn review shows a population nobody asked."
          className="mt-2 w-full rounded-lg border border-edge bg-stage/60 px-3 py-2 text-sm leading-relaxed text-ink focus:border-accent focus:outline-none"
        />
        <p className="mt-1.5 text-[11px] text-dim/70">
          A sentence or two about what happens to the protagonist. The model drafts the whole lesson
          from this — protagonist, arc type, frames, cards. Cast and scenes are constrained to what
          actually exists in the database.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="effort" className="eyebrow">
            Effort
          </label>
          <select
            id="effort"
            name="effort"
            defaultValue="high"
            className="mt-1.5 block rounded-md border border-edge bg-stage/60 px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
          >
            {EFFORTS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="module_id" className="eyebrow">
            Module <span className="normal-case tracking-normal opacity-60">(optional)</span>
          </label>
          <select
            id="module_id"
            name="module_id"
            defaultValue=""
            className="mt-1.5 block rounded-md border border-edge bg-stage/60 px-3 py-1.5 text-sm text-ink focus:border-accent focus:outline-none"
          >
            <option value="">Idea inbox — outside any module</option>
            {modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          disabled={pending}
          className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-50"
        >
          {pending ? 'Drafting — this takes a while…' : 'Draft lesson'}
        </button>
      </div>

      {pending && (
        <p className="text-xs text-dim">
          Generation calls the model and can take a minute. Leaving this page cancels nothing — the
          draft still lands — but the result is best seen here.
        </p>
      )}

      {state.message && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            state.ok ? 'border-success/30 bg-success/10 text-success' : 'border-warn/30 bg-warn/10 text-warn'
          }`}
        >
          <p>{state.message}</p>
          {state.ok && state.lessonId && (
            <a
              href={`/cms/lessons/${state.lessonId}`}
              className="mt-2 inline-block text-xs font-medium underline decoration-success/40 underline-offset-2"
            >
              Review the frames →
            </a>
          )}
        </div>
      )}
    </form>
  );
}

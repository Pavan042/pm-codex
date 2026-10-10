'use client';

/**
 * The one form that both adds and edits a testimonial.
 *
 * A client component rather than a plain form, for the same reason as
 * `new-lesson-form.tsx`: a submission here can spend ten seconds on the far end
 * of an image download, and a form that sits there with no pending state is
 * indistinguishable from a broken one. It also has something worth saying
 * afterwards — which of the three photo paths actually worked — and a form that
 * navigates away loses it.
 *
 * ONE COMPONENT FOR BOTH MODES, because the alternative is two forms that drift
 * apart, and the second one always ends up missing the field added last.
 */
import { useActionState, useState } from 'react';
import { addTestimonial, editTestimonial, type TestimonialActionState } from './actions';
import { SENTIMENTS, TESTIMONIAL_STATUSES, type Testimonial } from '@/lib/testimonials';
import { HERO_LIMIT } from '@/components/home/testimonials';

const EMPTY: TestimonialActionState = { ok: true, message: '' };

const FIELD =
  'mt-1.5 w-full rounded-lg border border-edge bg-stage/60 px-3 py-2 text-sm text-ink ' +
  'focus:border-accent focus:outline-none';

const SENTIMENT_HELP: Record<string, string> = {
  praise: 'Renders as an ordinary card.',
  critique:
    'Renders with a marked edge and a "fair criticism" label, on the wall and in the hero ' +
    'band alike — publishing one is a deliberate act of confidence, not something to hide.',
};

export function TestimonialForm({
  testimonial,
  /** Where to send the reader after a successful add. Edit stays put. */
  onSavedHref,
}: {
  testimonial?: Testimonial;
  onSavedHref?: string;
}) {
  const editing = Boolean(testimonial);
  const [state, action, pending] = useActionState(
    editing ? editTestimonial : addTestimonial,
    EMPTY,
  );

  // Local, so the help text under the radio changes as it is chosen rather than
  // after a round trip.
  const [sentiment, setSentiment] = useState(testimonial?.sentiment ?? 'praise');

  return (
    <form action={action} className="space-y-5">
      {editing && <input type="hidden" name="id" value={testimonial!.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="name" className="eyebrow">Their name</label>
          <input
            id="name"
            name="name"
            required
            minLength={2}
            defaultValue={testimonial?.name ?? ''}
            placeholder="Priya Raman"
            className={FIELD}
          />
        </div>
        <div>
          <label htmlFor="headline" className="eyebrow">
            Headline <span className="normal-case tracking-normal opacity-60">(optional)</span>
          </label>
          <input
            id="headline"
            name="headline"
            defaultValue={testimonial?.headline ?? ''}
            placeholder="Senior Product Manager at Acme"
            className={FIELD}
          />
          <p className="mt-1 text-[11px] text-dim/70">
            As they write it on LinkedIn. It is what makes the quote weigh something.
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="quote" className="eyebrow">What they said</label>
        <textarea
          id="quote"
          name="quote"
          rows={5}
          required
          minLength={10}
          maxLength={1200}
          defaultValue={testimonial?.quote ?? ''}
          placeholder="Paste their comment. Trim it if it rambles — but do not reword it."
          className={`${FIELD} leading-relaxed`}
        />
        <p className="mt-1 text-[11px] text-dim/70">
          Their words, not a paraphrase. Cutting is fine; rewriting is putting sentences in
          somebody&rsquo;s mouth. Quote marks are drawn by the card, so leave them out.
        </p>
      </div>

      <fieldset>
        <legend className="eyebrow">Kind</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {SENTIMENTS.map((s) => (
            <label
              key={s}
              className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs transition-colors ${
                sentiment === s
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-edge text-dim hover:text-ink'
              }`}
            >
              <input
                type="radio"
                name="sentiment"
                value={s}
                checked={sentiment === s}
                onChange={() => setSentiment(s)}
                className="sr-only"
              />
              {s === 'praise' ? 'Praise' : 'Fair criticism'}
            </label>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] text-dim/70">{SENTIMENT_HELP[sentiment]}</p>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="linkedin_url" className="eyebrow">Their LinkedIn profile</label>
          <input
            id="linkedin_url"
            name="linkedin_url"
            type="url"
            defaultValue={testimonial?.linkedinUrl ?? ''}
            placeholder="https://www.linkedin.com/in/their-handle"
            className={FIELD}
          />
          <p className="mt-1 text-[11px] text-dim/70">
            The card links to it, which is most of what makes a testimonial checkable.
          </p>
        </div>
        <div>
          <label htmlFor="source_url" className="eyebrow">
            Link to the post <span className="normal-case tracking-normal opacity-60">(optional)</span>
          </label>
          <input
            id="source_url"
            name="source_url"
            type="url"
            defaultValue={testimonial?.sourceUrl ?? ''}
            placeholder="https://www.linkedin.com/feed/update/..."
            className={FIELD}
          />
          <p className="mt-1 text-[11px] text-dim/70">
            Not shown on the card. Kept so the original is findable if anyone asks.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="posted_at" className="eyebrow">Date they posted</label>
          <input
            id="posted_at"
            name="posted_at"
            type="date"
            defaultValue={testimonial?.postedAt ?? ''}
            className={FIELD}
          />
          <p className="mt-1 text-[11px] text-dim/70">Orders both sections. &ldquo;Recent&rdquo; means this.</p>
        </div>
        <div>
          <label htmlFor="status" className="eyebrow">Status</label>
          <select
            id="status"
            name="status"
            defaultValue={testimonial?.status ?? 'draft'}
            className={FIELD}
          >
            {TESTIMONIAL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'draft'
                  ? 'Draft — nowhere on the site'
                  : s === 'published'
                    ? 'Published — live'
                    : 'Archived — taken down'}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sort_order" className="eyebrow">Hero position</label>
          <input
            id="sort_order"
            name="sort_order"
            type="number"
            step={1}
            defaultValue={testimonial?.sortOrder ?? 0}
            className={FIELD}
          />
          <p className="mt-1 text-[11px] text-dim/70">
            Lower is earlier. Usually left alone — the arrows on the list do this.
          </p>
        </div>
      </div>

      <label className="flex items-start gap-2.5 rounded-lg border border-edge bg-chrome/40 px-3 py-2.5">
        <input
          type="checkbox"
          name="featured"
          defaultChecked={testimonial?.featured ?? false}
          className="mt-0.5"
        />
        <span className="text-sm text-ink">
          Put them in the hero band
          <span className="block text-[11px] text-dim">
            The dark panel high on the homepage. It draws the first {HERO_LIMIT} featured people
            and no more — it is the section that says &ldquo;these are recent&rdquo;, and twelve of
            them says nothing. Everyone else is still on the wall below it. Only takes effect once
            the quote is published.
          </span>
        </span>
      </label>

      {/* ---------------------------------------------------------- photo */}
      {!editing && <PhotoFields />}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={pending}
          className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep transition-colors disabled:opacity-60"
        >
          {pending ? 'Saving…' : editing ? 'Save changes' : 'Add testimonial'}
        </button>
        {pending && (
          <span className="text-xs text-dim">
            If a photo is attached this waits on the download — up to ten seconds.
          </span>
        )}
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
          {state.ok && state.id && onSavedHref && (
            <>
              {' '}
              <a href={`${onSavedHref}/${state.id}`} className="underline">
                Open it
              </a>
              .
            </>
          )}
        </p>
      )}
    </form>
  );
}

/**
 * The three ways to get a face, in descending order of how well they work.
 *
 * Exported so the edit page can show the same block inside its own photo form.
 * The copy is deliberately blunt about the last one — see lib/linkedin-photo.ts.
 * A button that quietly usually fails teaches people the tool is flaky; one that
 * says up front that it usually fails, and what to do instead, does not.
 */
export function PhotoFields({ compact = false }: { compact?: boolean }) {
  return (
    <div className="rounded-xl border border-edge bg-chrome/40 p-4 space-y-3">
      {!compact && <div className="eyebrow">Their photo</div>}

      <div>
        <label htmlFor="photo" className="text-sm text-ink">Upload a file</label>
        <input
          id="photo"
          name="photo"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="mt-1.5 block w-full text-sm text-dim file:mr-3 file:rounded-md file:border file:border-edge file:bg-stage file:px-3 file:py-1.5 file:text-xs file:text-ink"
        />
        <p className="mt-1 text-[11px] text-dim/70">
          PNG, JPEG or WebP, up to 4 MB. The reliable one.
        </p>
      </div>

      <div>
        <label htmlFor="photo_url" className="text-sm text-ink">…or paste the image address</label>
        <input
          id="photo_url"
          name="photo_url"
          type="url"
          placeholder="https://media.licdn.com/dms/image/..."
          className={FIELD}
        />
        <p className="mt-1 text-[11px] text-dim/70">
          Right-click their photo on LinkedIn → Copy image address. We download it into our own
          bucket rather than linking to it, because those URLs are signed and expire.
        </p>
      </div>

      <label className="flex items-start gap-2.5 border-t border-edge pt-3">
        <input type="checkbox" name="fetch_from_linkedin" className="mt-0.5" />
        <span className="text-sm text-ink">
          …or try fetching it from the profile URL
          <span className="block text-[11px] text-dim">
            Best effort, and it usually fails: LinkedIn serves an auth wall to logged-out
            requests and has no public API for a profile photo. It makes one plain request and
            gives up. If it fails it says so and nothing is stored — use one of the two above.
          </span>
        </span>
      </label>
    </div>
  );
}

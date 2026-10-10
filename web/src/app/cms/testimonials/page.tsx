import Link from 'next/link';
import { readTestimonialsForCms, summariseTestimonials } from '@/lib/cms-testimonials';
import {
  avatarSrc,
  initials,
  linkedinHandle,
  shortDate,
  type Testimonial,
  type TestimonialStatus,
} from '@/lib/testimonials';
import { HERO_LIMIT } from '@/components/home/testimonials';
import { featureAction, moveAction, statusAction } from './actions';
import { DeleteButton } from './delete-button';
import { TestimonialForm } from './testimonial-form';

export const metadata = { title: 'Testimonials' };

const STATUS_STYLE: Record<TestimonialStatus, string> = {
  draft: 'bg-ink/5 text-dim border-edge',
  published: 'bg-success/15 text-success border-success/30',
  archived: 'bg-ink/5 text-dim/60 border-edge line-through',
};

function Stat({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div className="rounded-xl border border-edge bg-chrome/40 px-4 py-3">
      <div className="eyebrow">{label}</div>
      <div className="display text-2xl mt-1 tabular-nums">{value}</div>
      {hint && <div className="text-[11px] text-dim mt-0.5">{hint}</div>}
    </div>
  );
}

/**
 * The face, or the monogram.
 *
 * A plain `<img>` on purpose — see `avatarSrc` in lib/testimonials.ts. The CMS
 * shows the same picture the site will, at the same URL, so a photo that is
 * broken here is broken there and the editor finds out now.
 */
function Face({ t, size = 36 }: { t: Testimonial; size?: number }) {
  if (t.avatarPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- see avatarSrc()
      <img
        src={avatarSrc(t.avatarPath)}
        alt=""
        width={size}
        height={size}
        className="rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid place-items-center rounded-full bg-ink/10 font-medium text-dim"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {initials(t.name)}
    </span>
  );
}

function StatusPill({ status }: { status: TestimonialStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status]}`}
    >
      {status}
    </span>
  );
}

/** One row's controls. Plain forms — the CMS stays usable with no client JS. */
function RowActions({ t }: { t: Testimonial }) {
  const nextStatus: TestimonialStatus = t.status === 'published' ? 'draft' : 'published';
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <form action={statusAction}>
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="status" value={nextStatus} />
        <button
          type="submit"
          className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
        >
          {t.status === 'published' ? 'Unpublish' : 'Publish'}
        </button>
      </form>

      {t.status !== 'archived' && (
        <form action={statusAction}>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="status" value="archived" />
          <button
            type="submit"
            title="Off the site, but kept. The reversible way to take something down."
            className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
          >
            Archive
          </button>
        </form>
      )}

      <form action={featureAction}>
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="featured" value={t.featured ? 'false' : 'true'} />
        <button
          type="submit"
          title={
            t.featured
              ? 'In the hero band. Click to take them out — the quote stays on the wall.'
              : 'On the wall only. Click to put them in the hero band as well.'
          }
          className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
            t.featured
              ? 'border-accent/40 text-accent hover:bg-accent/10'
              : 'border-edge text-dim hover:border-dim hover:text-ink'
          }`}
        >
          {t.featured ? '★ Featured' : '☆ Feature'}
        </button>
      </form>

      <Link
        href={`/cms/testimonials/${t.id}`}
        className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
      >
        Edit
      </Link>

      <DeleteButton id={t.id} name={t.name} />
    </div>
  );
}

export default async function TestimonialsIndex() {
  const { rows: all, migration } = await readTestimonialsForCms();
  const s = summariseTestimonials(all);

  // The strip as the homepage will order it: sort_order, then newest. Only the
  // published ones are actually on the page, but the unpublished featured rows
  // are shown here greyed — a row flagged featured and never published is the
  // easiest thing in this tool to lose track of.
  const featured = all.filter((t) => t.featured);
  // Featured AND published, past the point the hero stops drawing. An
  // unpublished row is already reported by the banner above and would otherwise
  // be counted twice.
  const overCap = featured.filter((t) => t.status === 'published').length - HERO_LIMIT;

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="display text-2xl">Testimonials</h1>
          <p className="mt-1 text-sm text-dim">
            What readers said on LinkedIn, republished here. Two homepage sections come out of
            this one list: the <strong className="text-ink">hero band</strong> near the top, which
            carries four or five people, and the <strong className="text-ink">wall</strong>{' '}
            further down, which carries everybody. Nothing appears anywhere until it is published.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/cms/testimonials/preview"
            className="rounded-lg border border-edge px-3 py-2 text-sm text-dim transition-colors hover:border-dim hover:text-ink"
          >
            Preview
          </Link>
          <a
            href="#add"
            className="cms-primary rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
          >
            Add one
          </a>
        </div>
      </div>

      {migration && (
        <div className="rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          <strong className="text-ink">One migration to run first.</strong>{' '}
          {migration}
          <p className="mt-2 text-xs text-dim">
            Nothing below works until it is applied, and nothing on the site changes when it is —
            both homepage sections render nothing while the table is empty.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Total" value={s.total} />
        <Stat label="Published" value={s.published} hint="on the wall" />
        <Stat label="Draft" value={s.draft} />
        <Stat label="Featured · live" value={s.featuredLive} hint="in the hero band" />
        <Stat label="No photo" value={s.noPhoto} hint="shown as initials" />
      </div>

      {s.featuredHidden > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {s.featuredHidden} featured {s.featuredHidden === 1 ? 'testimonial is' : 'testimonials are'}{' '}
          not published, so {s.featuredHidden === 1 ? 'it is' : 'they are'} in no section at all.
          Featuring is emphasis; publishing is what puts something on the page.
        </div>
      )}

      {overCap > 0 && (
        <div className="rounded-lg border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn">
          {overCap} featured {overCap === 1 ? 'person is' : 'people are'} past position{' '}
          {HERO_LIMIT}, so the hero band does not draw {overCap === 1 ? 'them' : 'them'}. They are
          still on the wall — nothing is lost by being below the cut — but if you meant one of them
          to be seen up there, move them up with the arrows.
        </div>
      )}

      {/* ------------------------------------------------------- hero band */}
      <section className="space-y-3">
        <div className="flex items-baseline gap-3">
          <h2 className="display text-lg">The hero band</h2>
          <span className="text-xs text-dim">
            In this order, left to right. The homepage draws the first{' '}
            <strong className="text-ink">{HERO_LIMIT}</strong> and no more.
          </span>
        </div>

        {featured.length === 0 ? (
          <p className="rounded-xl border border-dashed border-edge px-4 py-8 text-center text-sm text-dim">
            Nobody is featured, so the homepage renders no hero band at all. Press ☆ on a row
            below.
          </p>
        ) : (
          <ol className="grid gap-2">
            {featured.map((t, i) => (
              <li
                key={t.id}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                  i >= HERO_LIMIT ? 'border-dashed border-warn/40 bg-warn/5' : 'border-edge bg-chrome/40'
                } ${t.status === 'published' ? '' : 'opacity-55'}`}
              >
                <span className="w-5 text-center text-xs tabular-nums text-dim">{i + 1}</span>
                <Face t={t} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-ink">{t.name}</div>
                  <div className="truncate text-[11px] text-dim">
                    {t.headline ?? 'no headline'}
                    {t.postedAt ? ` · ${shortDate(t.postedAt)}` : ''}
                  </div>
                </div>
                {i >= HERO_LIMIT && (
                  <span className="rounded-full border border-warn/30 bg-warn/10 px-2.5 py-0.5 text-[11px] text-warn">
                    below the cut
                  </span>
                )}
                {t.status !== 'published' && <StatusPill status={t.status} />}
                <div className="flex items-center gap-1">
                  <form action={moveAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="direction" value="up" />
                    <button
                      type="submit"
                      disabled={i === 0}
                      aria-label={`Move ${t.name} earlier`}
                      className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink disabled:opacity-30"
                    >
                      ↑
                    </button>
                  </form>
                  <form action={moveAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="direction" value="down" />
                    <button
                      type="submit"
                      disabled={i === featured.length - 1}
                      aria-label={`Move ${t.name} later`}
                      className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink disabled:opacity-30"
                    >
                      ↓
                    </button>
                  </form>
                  <form action={featureAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <input type="hidden" name="featured" value="false" />
                    <button
                      type="submit"
                      className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
                    >
                      Remove
                    </button>
                  </form>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ------------------------------------------------------------ list */}
      <section className="space-y-3">
        <h2 className="display text-lg">Everything</h2>
        <div className="overflow-x-auto rounded-xl border border-edge">
          <table className="w-full text-sm">
            <thead className="bg-chrome/50 text-left">
              <tr className="border-b border-edge">
                <th className="px-4 py-2.5 font-medium text-dim">Person</th>
                <th className="px-4 py-2.5 font-medium text-dim">Quote</th>
                <th className="hidden px-4 py-2.5 font-medium text-dim lg:table-cell w-28">Posted</th>
                <th className="px-4 py-2.5 font-medium text-dim w-24">Status</th>
                <th className="px-4 py-2.5 text-right font-medium text-dim">Actions</th>
              </tr>
            </thead>
            <tbody>
              {all.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-dim">
                    Nothing here yet. Add the first one below — until then both homepage sections
                    render nothing at all, which is the correct empty state.
                  </td>
                </tr>
              )}
              {all.map((t) => (
                <tr key={t.id} className="border-b border-edge/60 last:border-0 hover:bg-ink/[0.03]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Face t={t} size={32} />
                      <div className="min-w-0">
                        <Link
                          href={`/cms/testimonials/${t.id}`}
                          className="text-ink transition-colors hover:text-accent"
                        >
                          {t.name}
                        </Link>
                        <div className="truncate text-[11px] text-dim">
                          {t.linkedinUrl ? linkedinHandle(t.linkedinUrl) ?? 'linked' : 'no profile link'}
                          {t.sentiment === 'critique' && (
                            <span className="ml-1.5 text-warn">· criticism</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="max-w-md px-4 py-3 text-dim">
                    <span className="line-clamp-2">{t.quote}</span>
                  </td>
                  <td className="hidden px-4 py-3 text-dim lg:table-cell">
                    {shortDate(t.postedAt) ?? '—'}
                  </td>
                  <td className="px-4 py-3"><StatusPill status={t.status} /></td>
                  <td className="px-4 py-3"><RowActions t={t} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ------------------------------------------------------------- add */}
      <section id="add" className="space-y-3 scroll-mt-20">
        <div>
          <h2 className="display text-lg">Add a testimonial</h2>
          <p className="mt-1 text-sm text-dim">
            Paste what they wrote, credit them properly, and decide whether it goes live now.
            Photos are covered in the panel at the bottom of the form.
          </p>
        </div>
        <div className="rounded-xl border border-edge bg-chrome/30 p-5">
          <TestimonialForm onSavedHref="/cms/testimonials" />
        </div>
      </section>

      {/* One place, said once: the legal-ish bit that is easy to skip. */}
      <p className="border-t border-edge pt-4 text-[11px] leading-relaxed text-dim">
        A LinkedIn comment is public, but republishing someone&rsquo;s words and photograph on a
        marketing page is a different act from them leaving a comment. Ask first. It takes one
        message, it is the difference between a testimonial and an appropriation, and the person
        who says yes usually shares the page afterwards.
      </p>
    </div>
  );
}

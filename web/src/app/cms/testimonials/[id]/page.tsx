import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getTestimonial } from '@/lib/cms-testimonials';
import { avatarSrc, initials, shortDate } from '@/lib/testimonials';
import { removePhotoAction } from '../actions';
import { DeleteButton } from '../delete-button';
import { TestimonialForm } from '../testimonial-form';
import { PhotoPanel } from './photo-panel';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = await getTestimonial((await params).id);
  return { title: t ? t.name : 'Testimonial' };
}

export default async function EditTestimonial({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await getTestimonial((await params).id);
  if (!t) notFound();

  return (
    <div className="space-y-8">
      <div>
        <Link href="/cms/testimonials" className="text-sm text-dim transition-colors hover:text-ink">
          ← All testimonials
        </Link>
        <h1 className="display mt-2 text-2xl">{t.name}</h1>
        <p className="mt-1 text-sm text-dim">
          {t.headline ?? 'No headline'}
          {t.postedAt ? ` · posted ${shortDate(t.postedAt)}` : ''}
          {' · '}
          {t.status === 'published' ? 'live on the site' : `${t.status}, so nowhere on the site`}
          {t.featured ? ' · in the hero band' : ''}
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px] lg:items-start">
        <section className="rounded-xl border border-edge bg-chrome/30 p-5">
          <TestimonialForm testimonial={t} />
        </section>

        <aside className="space-y-4">
          <div className="rounded-xl border border-edge bg-chrome/40 p-4">
            <div className="eyebrow">Their photo</div>
            <div className="mt-3 flex items-center gap-4">
              {t.avatarPath ? (
                // eslint-disable-next-line @next/next/no-img-element -- see avatarSrc()
                <img
                  src={avatarSrc(t.avatarPath)}
                  alt=""
                  width={72}
                  height={72}
                  className="h-[72px] w-[72px] rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden
                  className="grid h-[72px] w-[72px] place-items-center rounded-full bg-ink/10 text-xl font-medium text-dim"
                >
                  {initials(t.name)}
                </span>
              )}
              <div className="text-[11px] leading-relaxed text-dim">
                {t.avatarPath ? (
                  <>
                    Stored in our own bucket, served through <code>/api/art</code>. Attaching a
                    new one replaces it.
                  </>
                ) : (
                  <>
                    No photo, so the card shows these initials. That is a perfectly good card —
                    a wrong face is much worse than none.
                  </>
                )}
              </div>
            </div>

            {t.avatarPath && (
              <form action={removePhotoAction} className="mt-3">
                <input type="hidden" name="id" value={t.id} />
                <button
                  type="submit"
                  className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-dim hover:text-ink"
                >
                  Remove photo
                </button>
              </form>
            )}

            <div className="mt-4 border-t border-edge pt-4">
              <PhotoPanel id={t.id} />
            </div>
          </div>

          <div className="rounded-xl border border-edge bg-chrome/40 p-4 space-y-2 text-[11px] text-dim">
            <div className="eyebrow">Links</div>
            {t.linkedinUrl ? (
              <a
                href={t.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate text-accent hover:underline"
              >
                {t.linkedinUrl}
              </a>
            ) : (
              <p>No profile link. The card will show their name without one.</p>
            )}
            {t.sourceUrl && (
              <a
                href={t.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block truncate text-accent hover:underline"
              >
                the original post
              </a>
            )}
          </div>

          <div className="rounded-xl border border-error/25 bg-error/5 p-4">
            <div className="eyebrow">Removing it</div>
            <p className="mt-2 text-[11px] leading-relaxed text-dim">
              Archiving takes it off the site and keeps the row — that is what to do if someone
              asks you to take their words down, because it is instant and reversible. Deleting
              also removes their photo from our bucket, which is what to do if they ask you to
              hold nothing at all.
            </p>
            <div className="mt-3">
              <DeleteButton id={t.id} name={t.name} label="Delete permanently" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

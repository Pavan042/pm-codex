import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/site/site-chrome';
import { LessonBrowser } from '@/components/site/lesson-browser';
import { volumeColour } from '@/components/site/volume-palette';
import { listPublicLessons, listVolumes, type PublicLesson } from '@/lib/lessons';

export const metadata = {
  title: "The Product Manager's Codex",
  description:
    'Product judgment, one short illustrated story at a time. Every lesson is a comic with a real decision in it.',
};

/**
 * The homepage — a featured lesson over the whole library.
 *
 * The library is HERE, not one click away behind a "browse" button. A reader
 * who lands on a hero and a teaser row has to guess whether there is anything
 * for them; a reader who lands on the grid can see the range and dive at
 * whatever depth or topic they want. `/lessons` still exists and is the
 * volume-ordered view — that is the sub-menu, not the front door.
 *
 * Reads through the publishable key like every learner surface, so RLS decides
 * what appears: published AND public, and nothing else.
 */
export default async function Home() {
  const [lessons, volumes] = await Promise.all([listPublicLessons(), listVolumes()]);
  const featured: PublicLesson | undefined = lessons[0];

  const perVolume = new Map<number, number>();
  for (const l of lessons) {
    if (l.volumeNumber) perVolume.set(l.volumeNumber, (perVolume.get(l.volumeNumber) ?? 0) + 1);
  }

  return (
    <>
      <SiteHeader />

      <main className="flex-1">
        {/* ---------- featured ---------- */}
        <section className="relative overflow-hidden border-b border-edge/60">
          <FeaturedBackdrop lesson={featured} />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-6 py-16 md:grid-cols-[1.15fr_1fr] md:py-20">
            <div>
              <p className="eyebrow mb-4">
                {featured ? 'Featured lesson' : 'A curriculum in nine volumes'}
              </p>
              <h1 className="display max-w-2xl text-4xl leading-[1.08] md:text-[44px]">
                {featured
                  ? featured.title
                  : 'Product judgment is learned from decisions, not definitions.'}
              </h1>
              <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-dim">
                {featured?.premise ??
                  'Every lesson here is a short illustrated story. A PM has a call to make, makes it, and lives with it — and you make the same call before you see how it lands.'}
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {featured ? (
                  <Link
                    href={`/lessons/${featured.id}`}
                    className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
                  >
                    Read it now — free
                  </Link>
                ) : (
                  <Link
                    href="/setup"
                    className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
                  >
                    Setup check
                  </Link>
                )}
                <a
                  href="#library"
                  className="rounded-lg border border-edge px-5 py-2.5 text-sm text-dim transition-colors hover:border-dim hover:text-ink"
                >
                  Browse the library
                </a>
              </div>
            </div>

            <p className="max-w-sm text-sm leading-relaxed text-dim md:justify-self-end">
              <span className="text-ink">The Product Manager&apos;s Codex</span> is a curriculum in
              nine volumes. Each lesson is a short illustrated story with a real decision in it —
              you make the call before you see how it lands. No lecture, no glossary.
            </p>
          </div>
        </section>

        {/* ---------- the whole library ---------- */}
        <section id="library" className="mx-auto max-w-6xl scroll-mt-20 px-6 py-12">
          <LessonBrowser lessons={lessons} heading="The library" />
        </section>

        {lessons.length === 0 && (
          <section className="mx-auto max-w-6xl px-6 pb-12">
            <div className="rounded-2xl border border-warn/30 bg-warn/[0.07] px-6 py-8">
              <p className="display text-lg">No lessons are public yet</p>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-dim">
                A lesson shows up here only when it is both <strong className="text-ink">published</strong>{' '}
                and <strong className="text-ink">public</strong>. Those are separate switches on
                purpose — publishing does not expose. Flip both in the CMS, or run{' '}
                <Link href="/setup" className="text-accent hover:underline">
                  the setup check
                </Link>{' '}
                if you suspect the database connection instead.
              </p>
            </div>
          </section>
        )}

        {/* ---------- the curriculum map ---------- */}
        {volumes.length > 0 && (
          <section className="mx-auto max-w-6xl px-6 pb-16">
            <div className="mb-5">
              <h2 className="display text-xl">The nine volumes</h2>
              <p className="mt-1.5 max-w-xl text-sm text-dim">
                They run in order: humans before products, products before metrics, metrics before
                strategy. A volume with no count yet is planned, not written.
              </p>
            </div>
            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {volumes.map((v) => {
                const c = volumeColour(v.number);
                const n = perVolume.get(v.number) ?? 0;
                const inner = (
                  <>
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ backgroundColor: c.from }}
                    />
                    <span className="font-mono text-xs tabular-nums text-dim">
                      {String(v.number).padStart(2, '0')}
                    </span>
                    <span className={`flex-1 text-sm ${n > 0 ? 'text-ink' : 'text-dim'}`}>
                      {v.title}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-dim">
                      {n > 0 ? n : '—'}
                    </span>
                  </>
                );
                return (
                  <li key={v.number}>
                    {n > 0 ? (
                      <Link
                        href={`/lessons?volume=${v.number}`}
                        className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-edge bg-chrome/40 py-3 pl-5 pr-4 transition-colors hover:border-dim/50"
                      >
                        {inner}
                      </Link>
                    ) : (
                      <div className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-edge/60 bg-chrome/20 py-3 pl-5 pr-4 opacity-70">
                        {inner}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        )}
      </main>

      <SiteFooter />
    </>
  );
}

/**
 * The featured lesson's artwork, blown up and pushed well back.
 *
 * Heavily blurred and dimmed on purpose: this sits behind live text, and the
 * scene images are 768x432, so at hero width an unblurred one would be visibly
 * soft anyway. Blurring turns that limitation into the intended effect and buys
 * the contrast the headline needs.
 */
function FeaturedBackdrop({ lesson }: { lesson: PublicLesson | undefined }) {
  const c = volumeColour(lesson?.volumeNumber ?? null);
  return (
    <div aria-hidden className="absolute inset-0">
      {lesson?.coverUrl && (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url("${lesson.coverUrl}")`,
            filter: 'saturate(40%) brightness(45%) blur(28px)',
            transform: 'scale(1.1)',
          }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(120% 90% at 22% 40%, ${c.from}3D 0%, transparent 62%), linear-gradient(to bottom, rgba(12,15,20,0.72) 0%, var(--stage) 92%)`,
        }}
      />
    </div>
  );
}

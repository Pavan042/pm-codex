import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/site/site-chrome';
import { LessonCard, LessonHero } from '@/components/site/lesson-card';
import { volumeColour } from '@/components/site/volume-palette';
import { listPublicLessons, listVolumes } from '@/lib/lessons';

export const metadata = {
  title: "The Product Manager's Codex",
  description:
    'Product judgment, one short illustrated story at a time. Each lesson is a comic with a real decision in it.',
};

/**
 * The homepage.
 *
 * Reads through the publishable key like every learner surface, so RLS decides
 * what appears — the "published + public" pair from migration 002 and nothing
 * else. The setup/health page that used to live at this route moved to `/setup`;
 * it is linked from the footer, because it is still the only page that proves the
 * database connection works rather than inferring it from an empty list.
 */
export default async function Home() {
  const [lessons, volumes] = await Promise.all([listPublicLessons(), listVolumes()]);

  const [featured, ...rest] = lessons;
  const perVolume = new Map<number, number>();
  for (const l of lessons) {
    if (l.volumeNumber) perVolume.set(l.volumeNumber, (perVolume.get(l.volumeNumber) ?? 0) + 1);
  }

  return (
    <>
      <SiteHeader />

      <main className="flex-1">
        {/* ---------- hero copy ---------- */}
        <section className="mx-auto max-w-6xl px-6 pb-10 pt-14 md:pt-20">
          <p className="eyebrow mb-4">A curriculum in nine volumes</p>
          <h1 className="display max-w-3xl text-4xl leading-[1.1] md:text-5xl">
            Product judgment is learned from{' '}
            <span className="text-accent">decisions</span>, not definitions.
          </h1>
          <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-dim">
            Every lesson here is a short illustrated story. A PM has a call to make, makes it,
            and lives with it — and you make the same call before you see how it lands. No
            lecture, no glossary.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {featured ? (
              <Link
                href={`/lessons/${featured.id}`}
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
              >
                Start lesson {featured.number ?? 1}
              </Link>
            ) : (
              <Link
                href="/setup"
                className="rounded-lg bg-accent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-accent-deep"
              >
                Setup check
              </Link>
            )}
            <Link
              href="/lessons"
              className="rounded-lg border border-edge px-5 py-2.5 text-sm text-dim transition-colors hover:border-dim hover:text-ink"
            >
              Browse all lessons
            </Link>
          </div>
        </section>

        {/* ---------- the featured lesson ---------- */}
        {featured && (
          <section className="mx-auto max-w-6xl px-6 py-6">
            <LessonHero lesson={featured} />
          </section>
        )}

        {/* ---------- the rest ---------- */}
        {rest.length > 0 && (
          <section className="mx-auto max-w-6xl px-6 py-10">
            <div className="mb-5 flex items-end justify-between gap-4">
              <h2 className="display text-xl">More lessons</h2>
              <Link href="/lessons" className="text-sm text-dim transition-colors hover:text-ink">
                All {lessons.length} →
              </Link>
            </div>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rest.slice(0, 6).map((l) => (
                <LessonCard key={l.id} lesson={l} />
              ))}
            </div>
          </section>
        )}

        {/* Nothing published. Says which of the two switches is likely missing,
            because on this project "published but still members-only" is the
            far commoner cause than "no lesson exists". */}
        {lessons.length === 0 && (
          <section className="mx-auto max-w-6xl px-6 py-6">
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
          <section className="mx-auto max-w-6xl px-6 py-10">
            <div className="mb-5">
              <h2 className="display text-xl">The nine volumes</h2>
              <p className="mt-1.5 max-w-xl text-sm text-dim">
                They run in order: humans before products, products before metrics, metrics before
                strategy. A volume with no count yet is written but not drawn.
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

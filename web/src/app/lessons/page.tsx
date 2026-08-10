import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/site/site-chrome';
import { LessonCard, arcLabel } from '@/components/site/lesson-card';
import { volumeColour } from '@/components/site/volume-palette';
import { listPublicLessons, type PublicLesson } from '@/lib/lessons';

// Props are written out rather than using `PageProps<'/lessons'>`: that helper
// only knows routes Next has already built, so it does not typecheck on a route
// the first time it exists. Both fields are Promises in Next 16.
type Props = { searchParams: Promise<{ volume?: string; arc?: string }> };

export const metadata = {
  title: 'Lessons — The Product Manager\'s Codex',
  description: 'Every published lesson, by volume.',
};

/** A pill in the filter rail. Plain links, so filtering works with no client JS. */
function FilterPill({
  href, label, count, active, dot,
}: {
  href: string; label: string; count: number; active: boolean; dot?: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
        active ? 'bg-white/[0.07] text-ink' : 'text-dim hover:bg-white/[0.04] hover:text-ink'
      }`}
    >
      {dot && (
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: dot }}
        />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="font-mono text-[11px] tabular-nums text-dim">{count}</span>
    </Link>
  );
}

/**
 * The catalogue.
 *
 * The filter rail is built from the lessons that are actually here, not from the
 * nine seeded volumes: a rail offering eight filters that all return "nothing
 * here" describes the seed data rather than the curriculum a reader can read.
 */
export default async function LessonsPage({ searchParams }: Props) {
  const { volume, arc } = await searchParams;
  const all = await listPublicLessons();

  const volumeFilter = volume ? Number(volume) : null;
  const arcFilter = arc ?? null;

  // Facet counts come from `all`, so a filter always shows how many it would
  // return — including zero, which only happens via a hand-edited URL.
  const byVolume = new Map<number, { title: string; count: number }>();
  const byArc = new Map<string, number>();
  for (const l of all) {
    if (l.volumeNumber) {
      const e = byVolume.get(l.volumeNumber) ?? { title: l.volumeTitle ?? `Volume ${l.volumeNumber}`, count: 0 };
      e.count += 1;
      byVolume.set(l.volumeNumber, e);
    }
    if (l.arcType) byArc.set(l.arcType, (byArc.get(l.arcType) ?? 0) + 1);
  }

  const lessons = all.filter(
    (l) =>
      (volumeFilter == null || l.volumeNumber === volumeFilter) &&
      (arcFilter == null || l.arcType === arcFilter),
  );

  const activeVolume = volumeFilter != null ? byVolume.get(volumeFilter) : null;
  const qs = (next: { volume?: number | null; arc?: string | null }) => {
    const p = new URLSearchParams();
    const v = next.volume === undefined ? volumeFilter : next.volume;
    const a = next.arc === undefined ? arcFilter : next.arc;
    if (v != null) p.set('volume', String(v));
    if (a) p.set('arc', a);
    const s = p.toString();
    return s ? `/lessons?${s}` : '/lessons';
  };

  return (
    <>
      <SiteHeader active="lessons" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
        <div className="mb-8">
          <p className="eyebrow mb-2">Catalogue</p>
          {/* A volume with no published lessons has no title to show, because the
              rail is built from lessons rather than from the volumes table. Name
              it by number instead of falling back to "Every lesson", which would
              contradict the empty grid underneath it. */}
          <h1 className="display text-3xl">
            {activeVolume?.title ?? (volumeFilter != null ? `Volume ${volumeFilter}` : 'Every lesson')}
          </h1>
          {/* Counts the FILTERED set, not the total. Under a volume heading,
              "1 published lesson" meaning the whole site reads as that volume's
              count and is wrong by exactly the amount that matters. */}
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-dim">
            {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
            {volumeFilter == null && arcFilter == null ? ' published' : ' here'}. Each one is a
            short illustrated story with a decision in it — read start to finish in a sitting.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav className="space-y-6">
              <div>
                <p className="eyebrow mb-2 px-3">Volume</p>
                <div className="space-y-0.5">
                  <FilterPill
                    href={qs({ volume: null })}
                    label="All volumes"
                    count={arcFilter ? all.filter((l) => l.arcType === arcFilter).length : all.length}
                    active={volumeFilter == null}
                  />
                  {[...byVolume.entries()]
                    .sort((a, b) => a[0] - b[0])
                    .map(([n, v]) => (
                      <FilterPill
                        key={n}
                        href={qs({ volume: n })}
                        label={`${n}. ${v.title}`}
                        count={v.count}
                        active={volumeFilter === n}
                        dot={volumeColour(n).from}
                      />
                    ))}
                </div>
              </div>

              {byArc.size > 0 && (
                <div>
                  <p className="eyebrow mb-2 px-3">Story shape</p>
                  <div className="space-y-0.5">
                    <FilterPill
                      href={qs({ arc: null })}
                      label="Any shape"
                      count={volumeFilter != null ? (byVolume.get(volumeFilter)?.count ?? 0) : all.length}
                      active={arcFilter == null}
                    />
                    {[...byArc.entries()].map(([k, n]) => (
                      <FilterPill
                        key={k}
                        href={qs({ arc: k })}
                        label={arcLabel(k) ?? k}
                        count={n}
                        active={arcFilter === k}
                      />
                    ))}
                  </div>
                </div>
              )}
            </nav>
          </aside>

          <div>
            {lessons.length === 0 ? (
              <EmptyState filtered={all.length > 0} />
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {lessons.map((l: PublicLesson) => (
                  <LessonCard key={l.id} lesson={l} />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}

/**
 * Nothing to show — and the two reasons are worth telling apart.
 *
 * "No lesson matches this filter" is a dead end the reader can back out of. "No
 * lesson is published" is an operator problem, and on a site with one lesson it
 * is by far the likelier of the two, so it says what to check rather than
 * pretending the shelf is bare on purpose.
 */
function EmptyState({ filtered }: { filtered: boolean }) {
  return (
    <div className="rounded-2xl border border-edge bg-chrome/30 px-6 py-14 text-center">
      {filtered ? (
        <>
          <p className="display text-lg">Nothing here yet</p>
          <p className="mx-auto mt-2 max-w-sm text-sm text-dim">
            No published lesson matches that combination.
          </p>
          <Link href="/lessons" className="mt-4 inline-block text-sm text-accent hover:underline">
            Clear the filters
          </Link>
        </>
      ) : (
        <>
          <p className="display text-lg">No lessons are published</p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-dim">
            A lesson appears here once it is both <strong className="text-ink">published</strong> and{' '}
            <strong className="text-ink">public</strong> — two separate switches, so a published
            lesson stays members-only until someone deliberately exposes it. If you expected
            something, check both on the lesson in the CMS.
          </p>
          <p className="mt-4 text-xs text-dim">
            <Link href="/setup" className="text-accent hover:underline">
              Setup check
            </Link>{' '}
            confirms the database connection itself.
          </p>
        </>
      )}
    </div>
  );
}

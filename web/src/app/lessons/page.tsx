import Link from 'next/link';
import { Shelf } from '@/components/home/shelf';
import { getLibraryIndex } from '@/lib/codex/library';
import { shapeFromArc } from '@/lib/codex/taxonomy';
import '@/components/home/home.css';

// Written out rather than using `PageProps<'/lessons'>`: that helper only knows
// routes Next has already built. Both fields are Promises in Next 16.
type Props = { searchParams: Promise<{ volume?: string; arc?: string }> };

export const metadata = {
  title: 'All lessons — The Product Manager\'s Codex',
  description: 'Every published lesson, filterable by volume and by the shape of the story.',
};

/**
 * The catalogue.
 *
 * Deliberately the same shelf component the homepage uses, rather than a second
 * browse UI with its own filters — running two browse surfaces means every
 * future change to a card has to be made twice. What the catalogue adds on top
 * is the volume row and the query string, both of which the previous catalogue
 * had and the first cut of this page dropped.
 *
 * The filters are read HERE rather than in the shelf, so a link to
 * `/lessons?volume=1&arc=investigation` renders already filtered instead of
 * rendering everything and then narrowing it once JavaScript arrives.
 *
 * Reading `searchParams` makes this route dynamic, which is why there is no
 * `revalidate` any more. That is the same trade the old catalogue made: a
 * filtered view you can send someone is worth more here than a cached one, and
 * the underlying queries are two indexed reads.
 */
export default async function LessonsPage({ searchParams }: Props) {
  const { volume, arc } = await searchParams;
  const index = await getLibraryIndex();

  // Both are validated against what actually exists. A hand-edited `?arc=xyz`
  // should show the whole shelf, not an empty one under a filter nothing can clear.
  const initialShape = shapeFromArc(arc);
  const volumeNumber = Number(volume);
  /**
   * Volumes worth offering — the ones with published lessons, and only when
   * there is more than one of them.
   *
   * Today all 26 published lessons sit in Volume I, so the row would be a
   * single pill that filters nothing away next to an "All" pill with the same
   * count. That is the same failure the old catalogue named about its own rail:
   * a control that describes the seed data rather than the curriculum. It
   * appears on its own the day Volume II publishes.
   */
  const withLessons = index.volumes.filter((v) => v.published > 0);
  const offerVolumes = withLessons.length > 1;
  const initialVolume =
    Number.isFinite(volumeNumber) && withLessons.some((v) => v.number === volumeNumber)
      ? volumeNumber
      : null;

  return (
    <main className="hm">
      <div className="hm-shell">
        <nav className="hm-nav hm-pad">
          <div className="hm-brand">
            <span className="hm-mark" aria-hidden>PC</span>
            <Link href="/" className="hm-wordmark">The PM Codex</Link>
          </div>
          <div className="hm-navlinks">
            <Link href="/">Home</Link>
            <Link href="/#volumes">Volumes</Link>
            <Link href="/#how">How scoring works</Link>
          </div>
        </nav>

        <div className="hm-head hm-pad">
          <div>
            <span className="hm-chip">{index.totalLessons} published</span>
            <h1 className="hm-h1">Every lesson.</h1>
          </div>
          <div>
            <p className="hm-standfirst">
              Each one is a single real product decision, told in frames. Filter by
              {offerVolumes ? ' volume, or by ' : ' '}the shape of the story — an investigation
              reads differently from a dilemma.
            </p>
          </div>
        </div>

        <Shelf
          lessons={index.lessons}
          shapes={index.shapes}
          volumes={
            offerVolumes
              ? withLessons.map((v) => ({
                  number: v.number,
                  title: v.title,
                  published: v.published,
                }))
              : undefined
          }
          syncUrl
          initialShape={initialShape}
          initialVolume={initialVolume}
        />

        <footer className="hm-footer hm-pad">
          <div>
            <p>The PM Codex — product judgment, one illustrated story at a time.</p>
            <p className="hm-byline">
              Written and built by{' '}
              <a
                className="hm-byline-link"
                href="https://www.linkedin.com/in/pavan-chaudhari-441498185/"
                target="_blank"
                /* noopener because the new tab would otherwise get a handle on
                   this window through `opener`; noreferrer keeps the reader's
                   path off the outbound request. */
                rel="noopener noreferrer"
              >
                Pavan Chaudhari
              </a>
              .
            </p>
          </div>
          <Link href="/setup">Setup check</Link>
        </footer>
      </div>
    </main>
  );
}

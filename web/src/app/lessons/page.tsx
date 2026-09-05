import type { Metadata } from 'next';
import Link from 'next/link';
import { Shelf } from '@/components/home/shelf';
import { OutboundLink } from '@/components/home/outbound-link';
import { getLibraryIndex } from '@/lib/codex/library';
import { shapeFromArc } from '@/lib/codex/taxonomy';
import {
  alternatesFor,
  authorEntity,
  breadcrumbs,
  courseRef,
  graph,
  jsonLdScript,
  lessonUrl,
} from '@/lib/seo';
import '@/components/home/home.css';

// Written out rather than using `PageProps<'/lessons'>`: that helper only knows
// routes Next has already built. Both fields are Promises in Next 16.
type Props = { searchParams: Promise<{ volume?: string; arc?: string }> };

export const metadata: Metadata = {
  title: 'All lessons',
  description:
    'Every published lesson in The Product Manager’s Codex — each one a real ' +
    'product decision told as a short illustrated story. Filter by volume or by the ' +
    'shape of the story.',
  /*
   * ONE CANONICAL FOR EVERY FILTERED VIEW.
   *
   * This route reads `?volume=` and `?arc=`, so `/lessons`,
   * `/lessons?arc=dilemma` and `/lessons?volume=1&arc=dilemma` are all distinct
   * URLs rendering subsets of the same cards under the same headings. Left
   * alone that is a set of near-duplicates competing with each other, and the
   * one a search engine picks is arbitrary. Naming the bare path canonical from
   * every one of them settles it — the filters stay linkable and shareable,
   * which is the whole reason they are in the URL, but only `/lessons` is
   * indexed. `robots.ts` additionally keeps crawlers from spending the crawl
   * budget fetching the permutations at all.
   *
   * Static rather than computed because the answer never varies: it is the same
   * canonical whatever the query string says.
   */
  alternates: alternatesFor('/lessons'),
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

  /*
   * The catalogue's structured data.
   *
   * `ItemList` is the point of it: this page's job is to enumerate the library,
   * and an ItemList is how that is said in a way a machine can use — the
   * position of each lesson, its name, and its canonical URL. It is also what
   * makes the page a credible route INTO the lessons rather than a wall of
   * cards, which matters because the lesson pages are what should rank.
   *
   * Built from `index.lessons` in curriculum order rather than from the
   * filtered view: the list describes the catalogue, not whichever subset the
   * reader's query string happens to select. A filtered request renders
   * different cards but the same list, which is consistent with the page
   * naming `/lessons` as its canonical either way.
   */
  const schema = graph(
    authorEntity(),
    courseRef(),
    {
      '@type': 'ItemList',
      name: 'All lessons',
      numberOfItems: index.lessons.length,
      itemListOrder: 'https://schema.org/ItemListOrderAscending',
      itemListElement: index.lessons.map((l, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: l.title,
        url: lessonUrl(l),
      })),
    },
    breadcrumbs([
      { name: 'Home', path: '/' },
      { name: 'Lessons', path: '/lessons' },
    ]),
  );

  return (
    <main className="hm">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(schema) }}
      />
      <div className="hm-shell">
        <nav className="hm-nav hm-pad">
          <div className="hm-brand">
            <span className="hm-mark" aria-hidden>PC</span>
            <Link href="/" className="hm-wordmark">The PM Codex</Link>
          </div>
          <div className="hm-navlinks">
            <Link href="/">Home</Link>
            <Link href="/#volumes">Volumes</Link>
            <Link href="/#how">How a lesson runs</Link>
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
          surface="catalogue"
          syncUrl
          initialShape={initialShape}
          initialVolume={initialVolume}
        />

        <footer className="hm-footer hm-pad">
          <div>
            <p>The PM Codex — product judgment, one illustrated story at a time.</p>
            <p className="hm-byline">
              Written and built by{' '}
              <OutboundLink
                className="hm-byline-link"
                href="https://www.linkedin.com/in/pavan-chaudhari-441498185/"
                location="footer-byline"
              >
                Pavan Chaudhari
              </OutboundLink>
              .
            </p>
          </div>
          <div className="hm-footer-links">
            {/*
              The feed, given a link a person can find. `rel="alternate"` with
              the RSS type is what a browser extension and a feed reader's
              "find the feed" button look for in the body as well as the head.
            */}
            <a href="/feed.xml" type="application/rss+xml" rel="alternate">
              RSS
            </a>
            {/*
              `nofollow` on the diagnostic. It is linked from the footer of
              every reader page — the most-repeated link on the site — and it
              is `noindex`, so every crawl of it is budget spent on a page that
              will never be a result. The link stays because it is genuinely
              useful to whoever is running the site.
            */}
            <Link href="/setup" rel="nofollow">
              Setup check
            </Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

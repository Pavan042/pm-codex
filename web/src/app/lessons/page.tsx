import type { Metadata } from 'next';
import { Library } from '@/components/home/library';
import { SiteHeader } from '@/components/site/site-header';
import { SiteFooter } from '@/components/site/site-footer';
import { getLibraryIndex } from '@/lib/codex/library';
import { shapeFromArc } from '@/lib/codex/taxonomy';
import { DEPTHS, type Depth } from '@/lib/codex/types';
import {
  alternatesFor, authorEntity, breadcrumbs, courseRef, graph, jsonLdScript, lessonPath, lessonUrl,
} from '@/lib/seo';

// Written out: `PageProps<'/lessons'>` only knows routes Next has built. Promises in Next 16.
type Props = { searchParams: Promise<{ volume?: string; arc?: string; depth?: string; q?: string }> };

export const metadata: Metadata = {
  title: 'All lessons',
  description:
    'Every published lesson in The Product Manager’s Codex, each one a real product decision ' +
    'told as a short illustrated story. Search, or filter by the shape of the story, depth or volume.',
  /*
   * ONE CANONICAL FOR EVERY FILTERED VIEW. `?volume=`, `?arc=`, `?depth=` and
   * `?q=` are distinct URLs rendering subsets of the same cards; naming the bare
   * path canonical keeps them linkable without competing in search.
   */
  alternates: alternatesFor('/lessons'),
};

/**
 * The catalogue: the same library component as the homepage, so a card change
 * is made once, plus the volume rail and the query string. Filters are read
 * HERE so a shared link renders already filtered rather than narrowing after
 * JavaScript arrives. Reading searchParams makes the route dynamic; a filtered
 * view you can send someone is worth more than a cached one.
 */
export default async function LessonsPage({ searchParams }: Props) {
  const { volume, arc, depth, q } = await searchParams;
  const index = await getLibraryIndex();

  // Validated against what exists: a hand-edited `?arc=xyz` shows everything,
  // not an empty grid under a filter nothing can clear.
  const initialShape = shapeFromArc(arc);
  const withLessons = index.volumes.filter((v) => v.published > 0);
  const offerVolumes = withLessons.length > 1;
  const volumeNumber = Number(volume);
  const initialVolume =
    Number.isFinite(volumeNumber) && withLessons.some((v) => v.number === volumeNumber) ? volumeNumber : null;
  const initialDepth = (DEPTHS.find((d) => d.toLowerCase() === (depth ?? '').toLowerCase()) ?? null) as Depth | null;

  /*
   * ItemList over the whole library in curriculum order (not the filtered view):
   * the list describes the catalogue, consistent with the one canonical.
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
        '@type': 'ListItem', position: i + 1, name: l.title, url: lessonUrl(l),
      })),
    },
    breadcrumbs([{ name: 'Home', path: '/' }, { name: 'Lessons', path: '/lessons' }]),
  );

  const first = index.lessons[0];

  return (
    <div className="site">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(schema) }} />
      <SiteHeader
        current="lessons"
        start={first ? { href: lessonPath(first), label: `Start lesson ${String(first.displayNumber).padStart(2, '0')}` } : null}
      />
      <main id="main" className="s-wrap">
        <div className="s-cat-hero">
          <h1>Every lesson.</h1>
          <p>
            Each one is a single real product decision, told as an illustrated story. Search, or filter by
            the shape of the story: an investigation reads differently from a dilemma.
          </p>
        </div>
        <Library
          lessons={index.lessons}
          shapes={index.shapes}
          heading="All lessons"
          volumes={offerVolumes ? withLessons.map((v) => ({ number: v.number, title: v.title, published: v.published })) : undefined}
          surface="catalogue"
          syncUrl
          initialShape={initialShape}
          initialVolume={initialVolume}
          initialDepth={initialDepth}
          initialQuery={q ?? ''}
        />
      </main>
      <SiteFooter />
    </div>
  );
}

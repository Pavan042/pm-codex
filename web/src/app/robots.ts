import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * `robots.txt`, generated rather than kept as a static file.
 *
 * The disallows are the point. `/cms` is the authoring surface and `/setup` is a
 * diagnostic; neither is secret — RLS is what actually protects the data, and a
 * robots rule protects nothing — but both would be indexed as if they were part
 * of the reading, and a search result landing someone on a CMS table is a worse
 * first impression than no result at all.
 *
 * `/api` is excluded because a crawler following a JSON endpoint gets a machine
 * response indexed under a human query.
 *
 * WHAT A DISALLOW DOES NOT DO, since this file used to be the site's only
 * defence: it stops a page being CRAWLED, not being INDEXED. A URL that is
 * linked from anywhere can still appear as a bare result with no description,
 * and — because the rule forbids fetching it — Google never reads the page to
 * discover it was told to stay away. The two surfaces named here now also send
 * `noindex` in their own metadata, which is the header that actually removes a
 * page. Keeping both is not redundancy: the robots rule saves the crawl budget,
 * the header settles the indexing.
 *
 * The last two entries are the catalogue's filter parameters.
 * `/lessons?volume=1&arc=dilemma` renders a subset of the same cards under the
 * same headings, and every combination is its own URL — six shapes times the
 * volumes, each a near-duplicate of `/lessons` itself. The page already names
 * `/lessons` as its canonical, which decides which one is indexed; these stop
 * the rest being fetched at all, so the crawl budget goes on lessons rather
 * than on permutations. `?` is a literal character in a robots pattern, not a
 * wildcard, so `/lessons` itself is untouched — only a query-bearing URL
 * matches.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/cms', '/cms/', '/api/', '/setup', '/lessons?', '/lessons/*?'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

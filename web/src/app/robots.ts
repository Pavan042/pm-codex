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
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/cms', '/cms/', '/api/', '/setup'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}

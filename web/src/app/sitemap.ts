import type { MetadataRoute } from 'next';
import { listPublicLessons } from '@/lib/lessons';
import { SITE_URL } from '@/lib/site';

/**
 * The sitemap, built from the lessons that are actually published.
 *
 * BUILT FROM THE SAME QUERY THE CATALOGUE USES, deliberately. A hand-kept list
 * would drift the first time a lesson is published or unpublished, and it would
 * drift silently — nothing renders a sitemap, so nobody would notice. Reading
 * `listPublicLessons` means the sitemap cannot list a lesson the catalogue does
 * not, because they are the same rows filtered by the same RLS policy.
 *
 * Note the ids run 1–4 and 13–34 rather than 1–26; that is why this enumerates
 * rather than counts.
 *
 * `revalidate` is hourly rather than per-request: a crawler is not worth a
 * database read on every hit, and an hour is far below the rate at which a
 * curriculum of this size changes.
 */
export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  const fixed: MetadataRoute.Sitemap = [
    { url: SITE_URL, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/lessons`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
  ];

  try {
    const lessons = await listPublicLessons();
    return [
      ...fixed,
      ...lessons.map((l) => ({
        url: `${SITE_URL}/lessons/${l.id}`,
        lastModified: now,
        changeFrequency: 'monthly' as const,
        priority: 0.8,
      })),
    ];
  } catch {
    // A database that is briefly unreachable should cost the lesson URLs, not
    // the whole sitemap — an empty 500 tells a crawler the site is broken,
    // while two valid entries tell it to come back.
    return fixed;
  }
}

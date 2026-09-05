import type { MetadataRoute } from 'next';
import { listPublicLessons } from '@/lib/lessons';
import { SITE_URL } from '@/lib/site';
import { lessonPath } from '@/lib/seo';

/**
 * The sitemap, built from the lessons that are actually published.
 *
 * BUILT FROM THE SAME QUERY THE CATALOGUE USES, deliberately. A hand-kept list
 * would drift the first time a lesson is published or unpublished, and it would
 * drift silently — nothing renders a sitemap, so nobody would notice. Reading
 * `listPublicLessons` means the sitemap cannot list a lesson the catalogue does
 * not, because they are the same rows filtered by the same RLS policy.
 *
 * The URLs come from `lessonPath`, which is also what the pages set as their
 * canonical. That is the rule worth stating plainly: a sitemap that lists a URL
 * whose page names a DIFFERENT canonical is a contradiction, and a crawler
 * resolves it by trusting neither. One function builds both.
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
        url: `${SITE_URL}${lessonPath(l)}`,
        /*
         * THE DAY THE LESSON WAS PUBLISHED, NOT TODAY.
         *
         * This used to send `new Date()` for every row, which quietly undid the
         * point of the field: a sitemap claiming all twenty-six lessons changed
         * this morning, every morning, is a sitemap whose dates carry no
         * information, and Google's documented response to a `lastmod` it finds
         * unreliable is to ignore the site's `lastmod` altogether. A real date
         * that rarely moves is what makes the field worth reading — and what
         * gets a genuinely updated lesson recrawled promptly.
         *
         * Falling back to the build time only when a row has no date at all.
         */
        lastModified: l.publishedAt ? new Date(l.publishedAt) : now,
        // Lessons are authored once and then largely fixed. Saying `monthly`
        // where the truth is "almost never" is already generous.
        changeFrequency: 'monthly' as const,
        priority: 0.8,
        /*
         * No `images` here, though the field exists and an image sitemap would
         * otherwise be worth having. Neither URL this site could offer is
         * stable enough to publish: the cover art is a SIGNED Supabase URL that
         * expires within the hour, and the generated share card is served at a
         * path Next fingerprints per build. A sitemap full of URLs that 404 by
         * the time a crawler follows them is worse than no image sitemap. The
         * cards are still discovered — every lesson page declares its own
         * through `og:image`.
         */
      })),
    ];
  } catch {
    // A database that is briefly unreachable should cost the lesson URLs, not
    // the whole sitemap — an empty 500 tells a crawler the site is broken,
    // while two valid entries tell it to come back.
    return fixed;
  }
}
